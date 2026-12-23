// JazzSocial su Node: le rotte (scritte come in JazzAsso, per Cloudflare) girano qui con due adattatori:
// SQLite integrato al posto di D1 e una cartella al posto di R2. Un processo solo, avviato da Docker o da `npm start`.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { Readable } from 'node:stream';
import { createHash } from 'node:crypto';
import app from './index.js';

const RADICE = path.resolve(import.meta.dirname, '..');
// .env senza dipendenze: le variabili già impostate (Docker) vincono.
const envFile = path.join(RADICE, '.env');
if (fs.existsSync(envFile)) for (const riga of fs.readFileSync(envFile, 'utf8').split(/\r?\n/)) {
  const m = riga.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/);
  if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
}
const DATI = path.resolve(process.env.DATI || path.join(RADICE, 'dati'));
fs.mkdirSync(path.join(DATI, 'file'), { recursive: true });

// --- D1 su SQLite: prepare().bind().first()/all()/run() e batch(), asincroni come in Cloudflare ---
export function apriDb(file) {
  const sqlite = new DatabaseSync(file);
  sqlite.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000;');
  const stmt = (sql, p = []) => ({
    bind: (...v) => stmt(sql, v.map(x => (typeof x === 'boolean' ? Number(x) : x === undefined ? null : x))),
    _esegui: () => { const s = sqlite.prepare(sql); return /^\s*(SELECT|WITH|PRAGMA)\b/i.test(sql) || /\bRETURNING\b/i.test(sql) ? { results: s.all(...p) } : { results: [], meta: s.run(...p) }; },
    async first() { return sqlite.prepare(sql).get(...p) ?? null; },
    async all() { return { results: sqlite.prepare(sql).all(...p) }; },
    async run() { const s = sqlite.prepare(sql); if (/\bRETURNING\b/i.test(sql)) return { results: s.all(...p) }; const m = s.run(...p); return { meta: { changes: m.changes, last_row_id: Number(m.lastInsertRowid) } }; },
  });
  return {
    sqlite,
    prepare: sql => stmt(sql),
    async batch(lista) { sqlite.exec('BEGIN'); try { const r = lista.map(s => s._esegui()); sqlite.exec('COMMIT'); return r; } catch (e) { sqlite.exec('ROLLBACK'); throw e; } },
    async exec(sql) { sqlite.exec(sql); },
  };
}

// Migrazioni: ogni file di migrations/ una volta sola, in ordine.
export function migra(db) {
  db.sqlite.exec('CREATE TABLE IF NOT EXISTS _migrazioni (nome TEXT PRIMARY KEY, quando TEXT NOT NULL DEFAULT (datetime(\'now\')))');
  const fatte = new Set(db.sqlite.prepare('SELECT nome FROM _migrazioni').all().map(r => r.nome));
  for (const f of fs.readdirSync(path.join(RADICE, 'migrations')).filter(f => f.endsWith('.sql')).sort()) {
    if (fatte.has(f)) continue;
    db.sqlite.exec('BEGIN');
    try { db.sqlite.exec(fs.readFileSync(path.join(RADICE, 'migrations', f), 'utf8')); db.sqlite.prepare('INSERT INTO _migrazioni (nome) VALUES (?)').run(f); db.sqlite.exec('COMMIT'); }
    catch (e) { db.sqlite.exec('ROLLBACK'); throw new Error(`Migrazione ${f}: ${e.message}`); }
  }
}

// --- R2 su cartella: put/get/delete con il tipo del file accanto ---
export function apriFile(cartella) {
  const dove = chiave => { const p = path.resolve(cartella, chiave); if (!p.startsWith(cartella + path.sep)) throw new Error('Chiave non valida'); return p; };
  return {
    async put(chiave, byte, opz = {}) {
      const p = dove(chiave); fs.mkdirSync(path.dirname(p), { recursive: true });
      fs.writeFileSync(p, byte); fs.writeFileSync(p + '.tipo', opz.httpMetadata?.contentType || 'application/octet-stream');
    },
    async get(chiave) {
      const p = dove(chiave); if (!fs.existsSync(p)) return null;
      const tipo = fs.existsSync(p + '.tipo') ? fs.readFileSync(p + '.tipo', 'utf8') : 'application/octet-stream';
      return { body: fs.readFileSync(p), httpMetadata: { contentType: tipo }, arrayBuffer: async () => fs.readFileSync(p) };
    },
    async delete(chiave) { const p = dove(chiave); fs.rmSync(p, { force: true }); fs.rmSync(p + '.tipo', { force: true }); },
  };
}

// --- File dell'interfaccia (app/dist), con l'index.html per ogni pagina dell'app ---
const DIST = path.join(RADICE, 'app/dist');
const TIPI = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8' };
const ASSETS = {
  async fetch(req) {
    const u = new URL(req.url), p = path.join(DIST, decodeURIComponent(u.pathname));
    const file = p.startsWith(DIST + path.sep) && fs.existsSync(p) && fs.statSync(p).isFile() ? p : path.join(DIST, 'index.html');
    if (!fs.existsSync(file)) return new Response('Interfaccia non costruita: esegui npm run build.', { status: 503 });
    const lunga = file.includes(`${path.sep}assets${path.sep}`);
    // Gli script dentro la pagina (il tema scelto prima di disegnare) passano solo con la loro impronta: nessun altro script in linea.
    const impronte = file.endsWith('.html') ? [...fs.readFileSync(file, 'utf8').matchAll(/<script>([^<]*)<\/script>/g)].map(m => ` 'sha256-${createHash('sha256').update(m[1]).digest('base64')}'`).join('') : '';
    const csp = file.endsWith('.html') ? { 'content-security-policy': `default-src 'self'; script-src 'self'${impronte}; img-src 'self' data: blob: https:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; worker-src 'self' blob:; frame-ancestors 'none'; base-uri 'self'; form-action 'self'` } : {};
    return new Response(fs.readFileSync(file), { headers: { 'content-type': TIPI[path.extname(file)] || 'application/octet-stream', 'cache-control': lunga ? 'public, max-age=31536000, immutable' : 'no-cache', ...csp } });
  },
};

export function creaEnv(extra = {}) {
  const db = apriDb(process.env.DB_FILE || path.join(DATI, 'jazzsocial.db'));
  migra(db);
  return { ...process.env, DB: db, FILE: apriFile(path.join(DATI, 'file')), ASSETS, ...extra };
}

// Node http → Request del web → app.fetch → Response. Il corpo massimo lo controllano le rotte (file fino a 20 MB).
export function servi(env) {
  return http.createServer(async (req, res) => {
    try {
      const base = process.env.URL_PUBBLICO ? new URL(process.env.URL_PUBBLICO) : null;
      const host = req.headers.host || 'localhost';
      const proto = base?.protocol.replace(':', '') || (req.headers['x-forwarded-proto'] === 'https' ? 'https' : 'http');
      const metodo = req.method || 'GET';
      // L'IP e "questo computer" li decide il server, mai il client: si tolgono le intestazioni interne che arrivano da fuori.
      // L'IP è l'ultimo di X-Forwarded-For, quello scritto dal proxy (Traefik, Caddy). shortcut: con due proxy in fila è l'IP del primo proxy; allora leggere un'intestazione dedicata.
      const sock = req.socket.remoteAddress || '', xff = req.headers['x-forwarded-for'];
      delete req.headers['x-jazz-ip']; delete req.headers['x-jazz-locale'];
      // X-Forwarded-For vale solo se c'è davvero un proxy davanti (PROXY=1): senza, chiunque potrebbe inventarlo.
      req.headers['x-jazz-ip'] = xff && process.env.PROXY === '1' ? String(xff).split(',').pop().trim() : sock;
      if (!xff && /^(127\.|::1$|::ffff:127\.)/.test(sock)) req.headers['x-jazz-locale'] = '1';
      const r = new Request(`${proto}://${host}${req.url}`, { method: metodo, headers: req.headers, ...(metodo !== 'GET' && metodo !== 'HEAD' && { body: Readable.toWeb(req), duplex: 'half' }) });
      const risposta = await app.fetch(r, env, { waitUntil: p => p.catch(e => console.error(e)) });
      const intestazioni = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'same-origin', 'x-frame-options': 'DENY',
        'cross-origin-opener-policy': 'same-origin', 'permissions-policy': 'camera=(), microphone=(), geolocation=(), payment=(), usb=()' };
      // In https il browser ricorda per un anno di non usare mai http (niente includeSubDomains: l'ente può avere altri siti sul suo dominio).
      if (proto === 'https') intestazioni['strict-transport-security'] = 'max-age=31536000';
      risposta.headers.forEach((v, k) => { if (k !== 'set-cookie') intestazioni[k] = v; });
      const cookie = risposta.headers.getSetCookie?.() || [];
      if (cookie.length) intestazioni['set-cookie'] = cookie;
      // Corpo rifiutato a metà (troppo grande): il resto si scarta senza tenerlo in memoria, così il client legge la risposta e la connessione resta sana. Il limite di tempo lo dà requestTimeout di Node.
      // Si stacca prima il flusso web: quando nessuno lo legge rimette in pausa la richiesta, e la connessione resterebbe ferma a metà.
      if (!req.complete) req.removeAllListeners('data').resume();
      res.writeHead(risposta.status, intestazioni);
      if (risposta.body && metodo !== 'HEAD') Readable.fromWeb(risposta.body).pipe(res); else res.end();
    } catch (e) {
      console.error(e);
      if (!res.headersSent) res.writeHead(400, { 'content-type': 'application/json' });
      res.end('{"errore":"Richiesta non valida."}');
    }
  });
}

if (import.meta.main ?? process.argv[1] === import.meta.filename) {
  const env = creaEnv();
  const porta = Number(process.env.PORT || 5200);
  servi(env).listen(porta, process.env.ASCOLTA || '127.0.0.1', () => console.log(`JazzSocial su http://localhost:${porta}`));
  // Ogni 5 minuti: esiti dei post, liste dai collegamenti, statistiche (come il cron di Cloudflare in JazzAsso).
  const giro = () => app.scheduled?.({}, env, { waitUntil: p => p.catch(e => console.error(e)) });
  setTimeout(giro, 20_000); setInterval(giro, 5 * 6e4);
}
