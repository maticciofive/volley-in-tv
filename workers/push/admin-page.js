const app = 'https://maticciofive.github.io/volley-in-tv/';

const style = `
*{box-sizing:border-box}body{margin:0;background:#f1f5f9;color:#0f172a;font:16px/1.5 system-ui,sans-serif}[hidden]{display:none!important}
header{background:linear-gradient(90deg,#1e3a8a,#581c87);color:#fff;padding:18px 16px}header div,main{max-width:560px;margin:auto}
header div{display:flex;align-items:center;gap:12px}header img{width:46px;border-radius:11px}h1{font-size:21px;margin:0;flex:1}
main{padding:16px}section{background:#fff;border:1px solid #e2e8f0;border-radius:18px;padding:16px;margin-bottom:14px}
h2{font-size:17px;margin:0 0 10px;color:#1e3a8a}label{display:block;font-weight:600;font-size:14px;margin:12px 0 4px}
input,textarea,select{width:100%;font:inherit;padding:11px 12px;border:1px solid #cbd5e1;border-radius:12px;background:#fff;color:inherit}
textarea{min-height:88px;resize:vertical}.conta{float:right;font-weight:400;color:#64748b}.troppo{color:#b91c1c}
button{font:inherit;font-weight:700;border-radius:12px;padding:12px 14px;border:1px solid #cbd5e1;background:#fff;color:#1e3a8a;cursor:pointer}
button.primo{background:#1d4ed8;border-color:#1d4ed8;color:#fff}button:disabled{opacity:.45;cursor:default}
.righe{display:grid;grid-template-columns:1fr 1fr;gap:10px;margin-top:14px}.link{border:0;background:none;padding:4px;font-weight:500;font-size:14px;text-decoration:underline}
header .link{color:#dbeafe}.tel{background:linear-gradient(160deg,#1e293b,#475569);border-radius:18px;padding:16px}
.avviso{display:flex;gap:10px;background:#ffffffe8;border-radius:16px;padding:11px}.avviso img{width:38px;height:38px;border-radius:9px}
.avviso b,.avviso span{display:block;overflow-wrap:anywhere}.avviso b{font-size:14px}.avviso span{font-size:14px;color:#334155}
.esito{border-radius:12px;padding:11px 13px;margin:12px 0 0}.ok{background:#dcfce7;color:#14532d}.no{background:#fee2e2;color:#7f1d1d}
.pochi{background:#eff6ff;border-radius:12px;padding:10px 12px;margin-top:12px}li{margin-bottom:10px}ul{padding:0;list-style:none;margin:0}small{color:#64748b;display:block}h3{font-size:14px;margin:16px 0 6px}h3 small{display:inline;font-weight:400}.numeri{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;text-align:center}.numeri div{background:#eff6ff;border-radius:12px;padding:10px 6px}.numeri b{font-size:26px;color:#1e3a8a}.numeri small{line-height:1.25}.barre{display:grid;grid-template-columns:repeat(14,1fr);gap:3px;align-items:end;text-align:center}.barre i{display:block;background:#2563eb;border-radius:4px 4px 0 0;min-height:1px}.barre small{font-size:11px}ol{padding-left:22px;margin:0}.codice{font-size:32px;font-weight:800;letter-spacing:3px;text-align:center;background:#eff6ff;color:#1e3a8a;border-radius:12px;padding:12px 4px;margin:0 0 14px;-webkit-user-select:all;user-select:all}.bottone{display:inline-block;background:#1d4ed8;color:#fff;font-weight:700;border-radius:12px;padding:12px 18px;text-decoration:none;margin-bottom:4px}
`;

const script = `
const app = ${JSON.stringify(app)};
const $ = id => document.getElementById(id);
const labels = {superlega:'SuperLega',a1f:'A1 femminile',a2m:'A2 maschile',a2f:'A2 femminile',a3m:'A3 maschile',a3f:'A3 femminile',bm:'B maschile',b1f:'B1 femminile',b2f:'B2 femminile'};
let teams = new Map(), games = new Map(), loading, recipients = 0, counting = 0;
async function call(action, value = {}) {
  const response = await fetch('/admin/' + action, {method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(value)});
  const result = await response.json().catch(() => ({}));
  if (response.status === 401) { show(false); if (action === 'state') return undefined; }
  if (!response.ok) throw new Error(result.error || 'Servizio non disponibile, riprova');
  return result;
}
function tell(id, text, ok) { const box = $(id); box.textContent = text; box.className = 'esito ' + (ok ? 'ok' : 'no'); box.hidden = !text; }
function show(open) { $('entra').hidden = open; $('scrivi').hidden = !open; $('esci').hidden = !open; }
function loadCalendar() {
  return loading ??= fetch(app + 'calendar.json').then(r => { if (!r.ok) throw new Error('Calendario non disponibile'); return r.json(); }).then(feed => {
    for (const table of feed.standings) for (const team of table.teams) {
      teams.set(team.name + ' · ' + labels[table.competition], {id: table.competition + ':' + team.id, name: team.name});
    }
    const today = new Date().toLocaleDateString('en-CA'), last = new Date(Date.now() + 21 * 864e5).toLocaleDateString('en-CA');
    for (const game of feed.matches) if (!game.restingTeam && game.date >= today && game.date <= last) {
      games.set(game.date.split('-').reverse().slice(0, 2).join('/') + ' ' + game.time + ' · ' + game.home + ' - ' + game.away, game.id);
    }
    fill('squadre', teams.keys()); fill('gare', games.keys());
  }).catch(error => { loading = undefined; tell('esito', error.message, false); });
}
function fill(id, names) { $(id).replaceChildren(...[...names].map(name => { const option = document.createElement('option'); option.value = name; return option; })); }
function audience() {
  const kind = $('chi').value;
  if (kind === 'campionato') return {competition: $('campionato').value, audience: labels[$('campionato').value]};
  if (kind === 'squadra') { const team = teams.get($('squadra').value); return team ? {team: team.id, audience: team.name} : undefined; }
  return {audience: 'Tutti'};
}
function link() {
  const kind = $('apre').value;
  if (kind === 'link') return $('link').value.trim();
  if (kind === 'gara') { const id = games.get($('gara').value); return id && app + '?gara=' + encodeURIComponent(id); }
  return '';
}
function problem() {
  if (!$('titolo').value.trim()) return 'Scrivi il titolo.';
  if (!$('testo').value.trim()) return 'Scrivi il testo.';
  if ($('apre').value === 'link' && !/^https:\\/\\/\\S+$/.test($('link').value.trim())) return 'Il link deve iniziare con https://';
  if ($('apre').value === 'gara' && !link()) return 'Scegli la gara dall\\'elenco.';
  return '';
}
function draw() {
  for (const [id, max] of [['titolo', 60], ['testo', 180]]) {
    const size = $(id).value.trim().length; $('n-' + id).textContent = size + '/' + max; $('n-' + id).classList.toggle('troppo', size > max);
  }
  $('p-titolo').textContent = $('titolo').value.trim() || 'Titolo'; $('p-testo').textContent = $('testo').value.trim() || 'Il testo del messaggio';
  $('r-campionato').hidden = $('chi').value !== 'campionato'; $('r-squadra').hidden = $('chi').value !== 'squadra';
  $('r-link').hidden = $('apre').value !== 'link'; $('r-gara').hidden = $('apre').value !== 'gara';
  if ($('chi').value === 'squadra' || $('apre').value === 'gara') loadCalendar();
}
async function count() {
  const turn = ++counting, value = audience(); $('invia').disabled = true;
  if (!value) { $('quanti').textContent = 'Scegli la squadra dall\\'elenco.'; return; }
  try {
    const result = await call('count', value); if (turn !== counting) return;
    recipients = result.recipients;
    $('quanti').textContent = recipients === 0 ? 'Nessuno ha ancora scelto queste notizie.' : recipients === 1 ? 'Lo riceverà 1 dispositivo.' : 'Lo riceveranno ' + recipients + ' dispositivi.';
    $('invia').textContent = recipients ? 'Invia a ' + recipients : 'Invia'; $('invia').disabled = recipients === 0;
  } catch (error) { if (turn === counting) $('quanti').textContent = error.message; }
}
function drawVisits(visits) {
  const [now, before] = visits.weeks, people = count => count + (count === 1 ? ' persona' : ' persone');
  $('v-sett').textContent = now.people; $('v-torna').textContent = now.returning; $('v-app').textContent = now.installed;
  $('v-prima').textContent = 'Settimana scorsa: ' + people(before.people) + ', di cui ' + before.returning + ' già venute prima.';
  const top = Math.max(1, ...visits.days.map(item => item.people));
  $('v-giorni').replaceChildren(...visits.days.map(item => {
    const column = document.createElement('div'), value = document.createElement('small'), bar = document.createElement('i'), day = document.createElement('small');
    value.textContent = item.people || ''; bar.style.height = Math.round(item.people / top * 70) + 'px'; day.textContent = item.day.slice(8);
    column.title = item.day.split('-').reverse().join('/') + ': ' + people(item.people); column.append(value, bar, day); return column;
  }));
  $('v-nessuna').hidden = visits.teams.length > 0;
  const list = () => $('v-squadre').replaceChildren(...visits.teams.map(item => {
    const row = document.createElement('li'), id = item.team.replace('-', ':'), team = [...teams.values()].find(entry => entry.id === id);
    row.textContent = (team ? team.name : item.team) + ': ' + item.opened; return row;
  }));
  list(); if (visits.teams.length) void loadCalendar().then(list);
}
async function refresh() {
  const state = await call('state'); if (!state) return; show(true);
  $('iscritti').textContent = state.devices + (state.devices === 1 ? ' dispositivo ha' : ' dispositivi hanno') + ' gli avvisi attivi, ' + state.news + ' con le notizie.';
  drawVisits(state.visits);
  $('storico').replaceChildren(...state.history.map(item => {
    const row = document.createElement('li'), title = document.createElement('b'), body = document.createElement('span'), info = document.createElement('small');
    title.textContent = item.title; body.textContent = ' ' + item.body;
    info.textContent = new Date(item.created).toLocaleString('it-IT', {dateStyle:'medium', timeStyle:'short'}) + ' · ' + item.audience + ' · ' + item.recipients + (item.recipients === 1 ? ' dispositivo' : ' dispositivi');
    row.append(title, body, info); return row;
  }));
  $('vuoto').hidden = state.history.length > 0; await count();
}
async function run(button, work) { button.disabled = true; try { await work(); } catch (error) { tell('esito', error.message, false); } finally { button.disabled = false; } }
const message = () => ({title: $('titolo').value, body: $('testo').value, url: link()});
$('scrivi').addEventListener('input', event => { draw(); if (['chi', 'campionato', 'squadra'].includes(event.target.id)) void count(); });
$('prova').addEventListener('click', () => run($('prova'), async () => {
  const error = problem(); if (error) throw new Error(error);
  try { await call('test', message()); } catch (reason) {
    if (!/Nessun telefono/.test(reason.message)) throw reason;
    const device = prompt('Su quale telefono? Scrivi il suo codice di 10 caratteri: lo trovi in Volley 25 aprendo «Avvisi». Te lo chiedo solo la prima volta.');
    if (!device) return; await call('test', {...message(), device: device.trim().toUpperCase()});
  }
  tell('esito', 'Prova inviata al tuo telefono: controlla come si legge.', true);
}));
$('invia').addEventListener('click', () => run($('invia'), async () => {
  const error = problem(), to = audience(); if (error || !to) throw new Error(error || 'Scegli i destinatari.');
  if (!confirm('Inviare «' + $('titolo').value.trim() + '» a ' + recipients + (recipients === 1 ? ' dispositivo' : ' dispositivi') + '? Non si può ritirare.')) return;
  const result = await call('send', {...message(), ...to});
  tell('esito', 'Avviso inviato a ' + result.recipients + (result.recipients === 1 ? ' dispositivo.' : ' dispositivi.'), true);
  $('titolo').value = ''; $('testo').value = ''; draw(); await refresh();
}).then(() => { if (!recipients) $('invia').disabled = true; }));
$('esci').addEventListener('click', () => call('logout').then(() => { show(false); return connect(); }).catch(error => tell('esito', error.message, false)));
let checking = false, offline = false;
async function connect() {
  if (checking || document.visibilityState !== 'visible' || !$('scrivi').hidden) return;
  checking = true;
  try {
    const result = await call('start');
    if (result.open) { tell('e-entra', ''); await refresh(); } else {
      $('codice').textContent = result.code.slice(0, 4) + '-' + result.code.slice(4); $('entra').hidden = false;
    }
    if (offline) { offline = false; tell('e-entra', ''); }
  } catch (error) { offline = true; $('entra').hidden = false; tell('e-entra', error.message, false); } finally { checking = false; }
}
$('copia').addEventListener('click', () => navigator.clipboard.writeText($('codice').textContent)
  .then(() => tell('e-entra', 'Codice copiato: ora apri GitHub.', true), () => tell('e-entra', 'Tieni premuto sul codice per copiarlo.', false)));
document.addEventListener('visibilitychange', connect); setInterval(connect, 4000);
draw(); void connect();
`;

const options = [['superlega', 'SuperLega'], ['a1f', 'A1 femminile'], ['a2m', 'A2 maschile'], ['a2f', 'A2 femminile'], ['a3m', 'A3 maschile'],
  ['a3f', 'A3 femminile'], ['bm', 'B maschile'], ['b1f', 'B1 femminile'], ['b2f', 'B2 femminile']]
  .map(([value, label]) => `<option value="${value}">${label}</option>`).join('');

export function adminPage() {
  const nonce = crypto.randomUUID();
  return new Response(`<!doctype html><html lang="it"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex"><title>Invia avviso · VolleyCloud²⁵</title><link rel="icon" href="${app}icons/set25-192.png">
<link rel="apple-touch-icon" href="${app}icons/set25-apple-180.png"><meta name="apple-mobile-web-app-title" content="Avvisi 25"><style nonce="${nonce}">${style}</style></head><body>
<header><div><img src="${app}icons/set25-192.png" alt=""><h1>Invia avviso</h1><button id="esci" class="link" hidden>Esci</button></div></header><main>
<section id="entra" hidden><h2>Collega questo dispositivo</h2><p>Si fa una volta sola: poi resta collegato per 180 giorni.</p>
<p class="codice" id="codice" aria-label="Codice da copiare">········</p>
<ol><li><button type="button" id="copia">Copia codice</button></li>
<li><a class="bottone" href="https://github.com/maticciofive/volley-in-tv/actions/workflows/accesso.yml" target="_blank" rel="noopener">Apri GitHub</a><small>Tocca «Run workflow», incolla il codice e conferma con il pulsante verde.</small></li>
<li>Torna qui: la pagina si apre da sola entro un minuto.</li></ol><p id="e-entra" role="status" hidden></p></section>
<div id="scrivi" hidden><section><h2>1. Scrivi</h2>
<label for="titolo">Titolo <span class="conta" id="n-titolo"></span></label><input id="titolo" autocomplete="off" placeholder="Torna la Serie B maschile">
<label for="testo">Testo <span class="conta" id="n-testo"></span></label><textarea id="testo" placeholder="Sabato si riparte: guarda orari e gare del tuo girone."></textarea>
<label for="apre">Al tocco apre</label><select id="apre"><option value="app">L'app</option><option value="gara">Una gara</option><option value="link">Un link</option></select>
<div id="r-gara" hidden><label for="gara">Gara (prossime 3 settimane)</label><input id="gara" list="gare" placeholder="Scrivi il nome di una squadra"><datalist id="gare"></datalist></div>
<div id="r-link" hidden><label for="link">Link</label><input id="link" type="url" placeholder="https://www.volleycloud.it/..."></div></section>
<section><h2>2. Scegli chi lo riceve</h2><select id="chi" aria-label="Destinatari"><option value="tutti">Tutti quelli che vogliono le notizie</option><option value="campionato">Chi segue un campionato</option><option value="squadra">Chi segue una squadra</option></select>
<div id="r-campionato" hidden><label for="campionato">Campionato</label><select id="campionato">${options}</select></div>
<div id="r-squadra" hidden><label for="squadra">Squadra</label><input id="squadra" list="squadre" placeholder="Scrivi il nome"><datalist id="squadre"></datalist></div>
<p class="pochi" id="quanti">Conto i destinatari…</p></section>
<section><h2>3. Controlla e invia</h2><div class="tel"><div class="avviso"><img src="${app}icons/set25-192.png" alt=""><div><b id="p-titolo"></b><span id="p-testo"></span></div></div></div>
<div class="righe"><button id="prova">Prova sul mio telefono</button><button id="invia" class="primo" disabled>Invia</button></div><p id="esito" role="status" hidden></p></section>
<section><h2>Visite</h2><div class="numeri"><div><b id="v-sett"></b><small>persone questa settimana</small></div><div><b id="v-torna"></b><small>erano già venute prima</small></div><div><b id="v-app"></b><small>dall'app salvata in Home</small></div></div>
<p id="v-prima"></p><h3>Ultimi 14 giorni</h3><div class="barre" id="v-giorni"></div><h3>Pagine squadra aperte da un link <small>ultimi 30 giorni</small></h3><p id="v-nessuna">Ancora nessuna.</p><ol id="v-squadre"></ol>
<small>Stima anonima: chi usa due dispositivi conta due volte.</small></section>
<section><h2>Ultimi avvisi inviati</h2><p id="vuoto">Ancora nessuno.</p><ul id="storico"></ul><small id="iscritti"></small></section></div>
</main><script nonce="${nonce}">${script}</script></body></html>`, { headers: {
    'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer',
    'Content-Security-Policy': `default-src 'none'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; img-src https://maticciofive.github.io; connect-src 'self' https://maticciofive.github.io; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  } });
}
