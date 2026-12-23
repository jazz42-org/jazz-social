// JazzSocial: API sotto /api, link brevi sotto /l/, il resto sono i file dell'interfaccia. Smistamento come in JazzAsso.
import { Errore, json, rotte } from './http.js';
import * as auth from './auth.js';
import { MAX_FILE } from '../logica/testo.js';
import './rotte/accesso.js';
import './rotte/base.js';
import './rotte/file.js';
import './rotte/connettori.js';
import './rotte/brain.js';
import './rotte/ente.js';
import { giroEsiti } from './rotte/piano.js';
import { giroListe, paginaModulo } from './rotte/contatti.js';
import { apriLink } from './rotte/risultati.js';

// Il corpo si legge contando i byte: oltre il massimo ci si ferma, anche senza content-length (invio a pezzi).
const MAX_JSON = 2 * 1024 * 1024, MAX_PUBBLICO = 64 * 1024; // 2 MB bastano per il testo più lungo di un PDF (300 000 caratteri, anche accentati); senza accesso si mandano solo moduli brevi
async function leggiCorpo(req, max) {
  if (!req.body) return new Uint8Array();
  const pezzi = []; let n = 0;
  // Oltre il massimo si smette di leggere senza chiudere a forza la connessione: la chiude node.mjs dopo la risposta.
  const r = req.body.getReader();
  for (let x = await r.read(); !x.done; x = await r.read()) { n += x.value.length; if (n > max) { r.releaseLock(); return null; } pezzi.push(x.value); }
  const tutto = new Uint8Array(n); let i = 0; for (const p of pezzi) { tutto.set(p, i); i += p.length; }
  return tutto;
}

const host = u => { try { return new URL(u).host; } catch { return null; } };
const stessoSito = (origine, url, env) => { const h = host(origine); return !!h && (h === url.host || h === host(env.PUBBLICO)); };

// --- Smistamento ---
async function api(req, env) {
  const url = new URL(req.url), db = env.DB;
  const r = rotte.find(x => x.metodo === req.method && x.re.test(url.pathname));
  if (!r) return json({ errore: 'Pagina non trovata.' }, 404);
  const p = url.pathname.match(r.re).groups || {};
  const ctx = { req, env, db, url, p, corpo: {} };
  // Chi cambia dati da un browser deve venire da questo stesso sito, anche con SameSite=Lax e JSON.
  // Si confronta il nome del sito (non http/https): l'Host della richiesta o l'indirizzo PUBBLICO del .env, per i proxy che non passano l'Host.
  const origine = req.headers.get('origin');
  if (req.method !== 'GET' && req.method !== 'HEAD' && origine && !stessoSito(origine, url, env)) return json({ errore: 'Richiesta da un altro sito: rifiutata.' }, 403);
  if (r.livello === 'app') {
    const t = (req.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const k = t && await db.prepare('SELECT id, org_id, ambiti FROM chiavi_app WHERE hash = ?').bind(await auth.sha(t)).first();
    if (!k) return json({ errore: 'Chiave mancante o non valida.' }, 401);
    if (!JSON.parse(k.ambiti).includes(r.ambito)) return json({ errore: 'Questa chiave non vale per questo uso: creane una apposta in Impostazioni.' }, 403);
    ctx.org = await db.prepare('SELECT * FROM organizzazioni WHERE id = ?').bind(k.org_id).first();
    await db.prepare("UPDATE chiavi_app SET ultimo_uso = datetime('now') WHERE id = ?").bind(k.id).run();
  } else {
    ctx.utente = await auth.utenteDaRichiesta(db, req);
    if (r.livello !== 'pubblico') {
      if (!ctx.utente) return json({ errore: 'Devi entrare con il tuo account.' }, 401);
      const admin = ctx.utente.ruolo === 'admin';
      if (p.slug) {
        ctx.org = await db.prepare(admin ? 'SELECT * FROM organizzazioni WHERE slug = ?'
          : 'SELECT o.* FROM organizzazioni o JOIN utenti_org uo ON uo.org_id = o.id AND uo.utente_id = ?2 WHERE o.slug = ?1').bind(p.slug, ...(admin ? [] : [ctx.utente.id])).first();
        if (!ctx.org) return json({ errore: 'Organizzazione non trovata.' }, 404);
      }
      if (r.livello === 'admin' && !admin) return json({ errore: "Solo l'amministratore può farlo." }, 403);
      if (r.livello === 'scrive' && ctx.utente.ruolo === 'lettore') return json({ errore: 'Hai accesso in sola lettura.' }, 403);
    }
  }
  // Il corpo si legge solo dopo aver controllato chi scrive: chi non può entrare non occupa memoria. Senza accesso il massimo è più basso.
  // Chi scrive manda JSON: un modulo di un altro sito non può farlo senza permesso (difesa CSRF insieme a SameSite=Lax).
  if (r.file) {
    // I file arrivano grezzi, con il nome in un'intestazione che un modulo di un altro sito non può aggiungere (difesa CSRF).
    const nome = req.headers.get('x-jazz-file');
    if (!nome) return json({ errore: 'Richiesta non valida.' }, 415);
    if (Number(req.headers.get('content-length')) > MAX_FILE) return json({ errore: 'Il file supera i 20 MB.' }, 413);
    const byte = await leggiCorpo(req, MAX_FILE);
    if (!byte) return json({ errore: 'Il file supera i 20 MB.' }, 413);
    if (!byte.length) return json({ errore: 'Il file è vuoto.' }, 400);
    if (byte.length > MAX_FILE) return json({ errore: 'Il file supera i 20 MB.' }, 413);
    ctx.file = { byte, nome: decodeURIComponent(nome).replace(/[\\/\u0000-\u001f]/g, '_').slice(0, 200), mime: req.headers.get('content-type') || 'application/octet-stream' };
  } else if (req.method === 'POST' || req.method === 'PUT') { // DELETE da un altro sito richiede comunque il permesso CORS
    if (!(req.headers.get('content-type') || '').startsWith('application/json')) return json({ errore: 'Richiesta non valida.' }, 415);
    const byte = await leggiCorpo(req, r.livello === 'pubblico' ? MAX_PUBBLICO : MAX_JSON);
    if (!byte) return json({ errore: 'Dati troppo grandi.' }, 413);
    try { ctx.corpo = JSON.parse(new TextDecoder().decode(byte)); } catch { ctx.corpo = null; }
    if (!ctx.corpo || typeof ctx.corpo !== 'object') return json({ errore: 'Dati non validi.' }, 400);
  }
  const esito = await r.f(ctx);
  return esito instanceof Response ? esito : json(esito);
}

export default {
  // Ogni 5 minuti (server/node.mjs): esiti dei post da Postiz e listmonk, liste da rileggere (rubrica, Google Sheets).
  async scheduled(evento, env, ctx) { ctx.waitUntil(Promise.allSettled([giroEsiti(env), giroListe(env)])); },
  async fetch(req, env) {
    const url = new URL(req.url);
    try {
      if (url.pathname.startsWith('/l/')) return await apriLink(env, url);
      if (req.method === 'GET' && /^\/iscriviti\/\d+$/.test(url.pathname)) return await paginaModulo(env, url);
      if (!url.pathname.startsWith('/api/')) return env.ASSETS.fetch(req);
      return await api(req, env);
    }
    catch (e) {
      if (e instanceof Errore || Number.isInteger(e.stato)) return json({ errore: e.message }, e.stato); // anche ai.js e segreti.js
      if (e instanceof URIError) return json({ errore: 'Indirizzo non valido.' }, 400);
      const m = String(e?.message || e);
      if (/UNIQUE/.test(m)) return json({ errore: 'Esiste già: riprova.' }, 409);
      console.error(e);
      return json({ errore: 'Errore del server.' }, 500);
    }
  },
};
