import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createDecipheriv, createECDH, hkdfSync } from 'node:crypto';
import { PushHub } from '../workers/push/worker.js';

export function receiver() {
  const ecdh = createECDH('prime256v1');
  ecdh.generateKeys();
  const auth = Buffer.alloc(16, 7);
  const open = body => {
    const data = Buffer.from(body);
    const [salt, sender, content] = [data.subarray(0, 16), data.subarray(21, 86), data.subarray(86)];
    const info = Buffer.concat([Buffer.from('WebPush: info\0'), ecdh.getPublicKey(), sender]);
    const secret = Buffer.from(hkdfSync('sha256', ecdh.computeSecret(sender), auth, info, 32));
    const key = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: aes128gcm\0', 16));
    const nonce = Buffer.from(hkdfSync('sha256', secret, salt, 'Content-Encoding: nonce\0', 12));
    const decipher = createDecipheriv('aes-128-gcm', key, nonce);
    decipher.setAuthTag(content.subarray(-16));
    const plain = Buffer.concat([decipher.update(content.subarray(0, -16)), decipher.final()]);
    assert.equal(plain.at(-1), 2);
    return plain.subarray(0, -1).toString();
  };
  return { keys: { p256dh: ecdh.getPublicKey('base64url'), auth: auth.toString('base64url') }, open };
}

export function createHub() {
  const database = new DatabaseSync(':memory:');
  let alarm = null;
  return new PushHub({ storage: {
    sql: { exec: (query, ...values) => {
      const statement = database.prepare(query);
      if (/^\s*SELECT/i.test(query)) return { toArray: () => statement.all(...values) };
      statement.run(...values);
      return { toArray: () => [] };
    } },
    getAlarm: async () => alarm,
    setAlarm: async time => { alarm = time; },
  } });
}

export const subscriptionRequest = (phone, endpoint, extra = {}) => ({ subscription: { endpoint, keys: phone.keys },
  teams: ['superlega:1'], matches: [], events: ['start', 'result', 'highlights'], ...extra });
