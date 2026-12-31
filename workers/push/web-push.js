// Web Push senza librerie: cifratura RFC 8291 (aes128gcm) e firma VAPID RFC 8292.
const encoder = new TextEncoder();
const curve = { name: 'ECDH', namedCurve: 'P-256' };
const signature = { name: 'ECDSA', namedCurve: 'P-256' };

export function toBase64Url(bytes) {
  return btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromBase64Url(text) {
  return Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), char => char.charCodeAt(0));
}

function join(...parts) {
  const result = new Uint8Array(parts.reduce((size, part) => size + part.length, 0));
  let offset = 0;
  for (const part of parts) {
    result.set(part, offset);
    offset += part.length;
  }
  return result;
}

async function hkdf(secret, salt, info, length) {
  const key = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveBits']);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8));
}

export async function encryptPayload(text, { p256dh, auth }, {
  salt = crypto.getRandomValues(new Uint8Array(16)), keys,
} = {}) {
  const pair = keys ?? await crypto.subtle.generateKey(curve, true, ['deriveBits']);
  const receiver = fromBase64Url(p256dh);
  const sender = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const receiverKey = await crypto.subtle.importKey('raw', receiver, curve, false, []);
  const shared = new Uint8Array(await crypto.subtle.deriveBits({ name: 'ECDH', public: receiverKey }, pair.privateKey, 256));
  const secret = await hkdf(shared, fromBase64Url(auth), join(encoder.encode('WebPush: info\0'), receiver, sender), 32);
  const contentKey = await hkdf(secret, salt, encoder.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(secret, salt, encoder.encode('Content-Encoding: nonce\0'), 12);
  const key = await crypto.subtle.importKey('raw', contentKey, 'AES-GCM', false, ['encrypt']);
  const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, key,
    join(encoder.encode(text), Uint8Array.of(2))));
  return join(salt, Uint8Array.of(0, 0, 16, 0, sender.length), sender, encrypted);
}

export async function createVapidKeys() {
  const pair = await crypto.subtle.generateKey(signature, true, ['sign', 'verify']);
  return {
    publicKey: toBase64Url(await crypto.subtle.exportKey('raw', pair.publicKey)),
    privateKey: await crypto.subtle.exportKey('jwk', pair.privateKey),
  };
}

export async function vapidHeader(endpoint, vapid, contact, now = Date.now()) {
  const encode = value => toBase64Url(encoder.encode(JSON.stringify(value)));
  const content = `${encode({ typ: 'JWT', alg: 'ES256' })}.${encode({
    aud: new URL(endpoint).origin, exp: Math.floor(now / 1000) + 12 * 3600, sub: contact,
  })}`;
  const key = await crypto.subtle.importKey('jwk', vapid.privateKey, signature, false, ['sign']);
  const signed = await crypto.subtle.sign({ name: 'ECDSA', hash: 'SHA-256' }, key, encoder.encode(content));
  return `vapid t=${content}.${toBase64Url(signed)}, k=${vapid.publicKey}`;
}
