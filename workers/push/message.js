export const APP = 'https://maticciofive.github.io/volley-in-tv/';

/**
 * Formato «Declarative Web Push» (iOS 18.4 e successivi): al tocco è il telefono ad aprire `navigate`.
 * Prima passava dal service worker, che su iPhone spesso apre solo la pagina iniziale dell'app.
 * I campi esterni a `notification` servono agli altri browser, tramite public/sw.js.
 */
export function pushMessage({ title, body, tag, url = '' }) {
  const target = new URL(url, APP).href;
  // I siti esterni si aprono dal riquadro dell'app, che ne mostra il nome.
  const navigate = target.startsWith(APP) ? target : `${APP}?link=${encodeURIComponent(target)}`;
  return { web_push: 8030, notification: { title, body, tag, lang: 'it', navigate }, title, body, tag, url };
}
