// I due servizi accanto a JazzSocial, solo attraverso le loro API (sono AGPL: il loro codice non entra qui).
// Postiz pubblica sui social; listmonk manda le newsletter. Gli indirizzi stanno nel file .env.
import { Errore } from '../logica/errore.js';

async function chiama(nome, url, opz) {
  let r;
  try { r = await fetch(url, { ...opz, redirect: 'manual', signal: AbortSignal.timeout(20_000) }); }
  catch { throw new Errore(`${nome} non risponde: controlla che sia acceso (docker compose ps).`, 502); }
  const t = await r.text(), j = t ? (() => { try { return JSON.parse(t); } catch { return null; } })() : null;
  if (r.status === 401 || r.status === 403) throw new Errore(`${nome} rifiuta la chiave: controllala in Impostazioni, Collegamenti.`, 409);
  // codice: lo stato vero, per chi deve distinguere (409 = esiste già).
  if (!r.ok) throw Object.assign(new Errore(`${nome} ha risposto con un errore (${r.status})${j?.message ? `: ${[].concat(j.message).join(', ')}` : ''}.`, 502), { codice: r.status });
  return j ?? t;
}

// Postiz: Public API con la chiave dell'organizzazione Postiz dell'ente.
export function postiz(env, chiave, metodo, percorso, corpo) {
  if (!env.POSTIZ_URL) throw new Errore('Postiz non è configurato: manca POSTIZ_URL nel file .env.', 503);
  const file = corpo instanceof FormData;
  return chiama('Postiz', `${env.POSTIZ_URL.replace(/\/+$/, '')}/api/public/v1${percorso}`, { method: metodo,
    headers: { authorization: chiave, ...(corpo && !file && { 'content-type': 'application/json' }) }, ...(corpo && { body: file ? corpo : JSON.stringify(corpo) }) });
}

// listmonk: un utente API per tutta l'installazione; ogni ente ha le sue liste.
// shortcut: gli enti di un'installazione condividono listmonk (liste separate per nome); per enti che non si fidano tra loro, un'installazione a testa.
export function listmonk(env, metodo, percorso, corpo) {
  if (!env.LISTMONK_URL || !env.LISTMONK_TOKEN) throw new Errore('listmonk non è configurato: mancano LISTMONK_URL e LISTMONK_TOKEN nel file .env.', 503);
  return chiama('listmonk', `${env.LISTMONK_URL.replace(/\/+$/, '')}/api${percorso}`, { method: metodo,
    headers: { authorization: `token ${env.LISTMONK_UTENTE || 'jazzsocial'}:${env.LISTMONK_TOKEN}`, ...(corpo && { 'content-type': 'application/json' }) }, ...(corpo && { body: JSON.stringify(corpo) }) });
}
