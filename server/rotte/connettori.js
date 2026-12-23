// Connettori dell'ente, cifrati: AI, Postiz (i social), account Google (Drive e Sheets), strumenti di grafica con chiave (Figma, Higgsfield).
import { Errore, testo, scelta, rotta } from '../http.js';
import * as auth from '../auth.js';
import { cifra, decifra } from '../segreti.js';
import { FORNITORI, MODELLI, dividi, disponibili, provaChiave, chiedi } from '../ai.js';
import { salvaDocumento, AMBITI } from './file.js';
import { postiz } from '../servizi.js';

const AI = Object.keys(FORNITORI).map(f => 'ai_' + f);
const contesto = (orgId, tipo) => `org:${orgId}:${tipo}`;

export async function leggiConnettore(env, db, orgId, tipo) {
  const r = await db.prepare('SELECT dati, pubblico FROM connettori WHERE org_id = ? AND tipo = ?').bind(orgId, tipo).first();
  return r && { ...(await decifra(env, r.dati, contesto(orgId, tipo))), pubblico: JSON.parse(r.pubblico) };
}
export async function salvaConnettore(env, db, orgId, tipo, dati, pubblico) {
  await db.prepare(`INSERT INTO connettori (org_id, tipo, dati, pubblico) VALUES (?1, ?2, ?3, ?4)
    ON CONFLICT (org_id, tipo) DO UPDATE SET dati = ?3, pubblico = ?4, creato = datetime('now')`)
    .bind(orgId, tipo, await cifra(env, dati, contesto(orgId, tipo)), JSON.stringify(pubblico)).run();
}
// Le chiavi AI dell'ente, pronte per ai.js.
export async function chiaviAi(env, db, orgId) {
  const { results } = await db.prepare("SELECT tipo, dati FROM connettori WHERE org_id = ? AND tipo LIKE 'ai_%'").bind(orgId).all();
  const out = {};
  for (const r of results) out[r.tipo.slice(3)] = await decifra(env, r.dati, contesto(orgId, r.tipo));
  return out;
}
const opzioni = org => JSON.parse(org.opzioni || '{}');
export async function chiediAi(env, db, org, o) { return chiedi(await chiaviAi(env, db, org.id), { ...o, modello: o.modello || opzioni(org).ai_modello }); }

// Elenco: mai i segreti, solo cosa è collegato.
rotta('GET', '/api/org/:slug/connettori', 'org', async ({ db, org }) => (await db.prepare('SELECT tipo, pubblico, creato FROM connettori WHERE org_id = ? ORDER BY tipo').bind(org.id).all())
  .results.map(r => ({ tipo: r.tipo, creato: r.creato, ...JSON.parse(r.pubblico) })));
rotta('DELETE', '/api/org/:slug/connettori/:tipo', 'admin', async ({ env, db, org, p }) => {
  await db.prepare('DELETE FROM connettori WHERE org_id = ? AND tipo = ?').bind(org.id, decodeURIComponent(p.tipo)).run();
  tokens.delete(`${org.id}:${decodeURIComponent(p.tipo)}`); // l'account scollegato non manda più niente, nemmeno col token in memoria
  return { ok: true };
});

// AI: una chiave per fornitore, controllata senza consumare token.
rotta('PUT', '/api/org/:slug/connettori/:tipo', 'admin', async ({ env, db, org, p, corpo }) => {
  const tipo = scelta(p.tipo, [...AI, 'postiz', 'figma', 'higgsfield'], 'Connettore');
  if (tipo.startsWith('ai_')) {
    const f = tipo.slice(3), d = { chiave: testo(corpo.chiave, 'chiave', { max: 300 }) };
    if (f === 'altro') { d.url = testo(corpo.url, 'indirizzo', { obbligatorio: true, max: 300 }); d.modello = testo(corpo.modello, 'modello', { obbligatorio: true, max: 120 }); }
    else if (!d.chiave) throw new Errore('Incolla la chiave.');
    if (f === 'gemini') d.gratuita = !!corpo.gratuita;
    await provaChiave(f, d);
    await salvaConnettore(env, db, org.id, tipo, d, { nome: FORNITORI[f], fine: d.chiave ? '…' + d.chiave.slice(-4) : '', ...(d.url && { url: d.url, modello: d.modello }), ...(f === 'gemini' && { gratuita: d.gratuita }) });
    return { ok: true };
  }
  if (tipo === 'postiz') {
    // La chiave della Public API di Postiz: in Postiz, Settings, Agents / Dev, API Key. Una per ente.
    const chiave = testo(corpo.chiave, 'chiave', { obbligatorio: true, max: 200 });
    // Con la stessa chiave due enti pubblicherebbero l'uno sui canali dell'altro.
    const { results } = await db.prepare("SELECT org_id, dati FROM connettori WHERE tipo = 'postiz' AND org_id != ?").bind(org.id).all();
    for (const r of results) if ((await decifra(env, r.dati, contesto(r.org_id, 'postiz')).catch(() => null))?.chiave === chiave)
      throw new Errore('Questa chiave di Postiz è già usata da un altro ente: serve un\'organizzazione Postiz diversa per ogni ente, ognuna con la sua chiave.', 409);
    const canali = await postiz(env, chiave, 'GET', '/integrations');
    await salvaConnettore(env, db, org.id, 'postiz', { chiave }, { nome: 'Postiz', fine: '…' + chiave.slice(-4), canali: canali.length });
    return { ok: true };
  }
  if (tipo === 'figma') {
    const chiave = testo(corpo.chiave, 'token', { obbligatorio: true, max: 200 });
    const io = await fetch('https://api.figma.com/v1/me', { headers: { 'x-figma-token': chiave }, signal: AbortSignal.timeout(15_000) }).then(r => r.ok ? r.json() : null).catch(() => null);
    if (!io?.email) throw new Errore('Figma rifiuta questo token: creane uno in Figma, Impostazioni, Sicurezza, Token personali.');
    await salvaConnettore(env, db, org.id, 'figma', { chiave }, { nome: 'Figma', email: io.email });
    return { ok: true };
  }
  // Higgsfield: chiave e segreto dal suo pannello API. Non si prova qui: ogni chiamata costa crediti.
  const d = { chiave: testo(corpo.chiave, 'chiave', { obbligatorio: true, max: 200 }), segreto: testo(corpo.segreto, 'segreto', { obbligatorio: true, max: 200 }) };
  await salvaConnettore(env, db, org.id, 'higgsfield', d, { nome: 'Higgsfield', fine: '…' + d.chiave.slice(-4) });
  return { ok: true };
});

// Il modello scelto dall'ente, o "auto" (il più economico).
rotta('GET', '/api/org/:slug/ai', 'org', async ({ env, db, org }) => {
  const chiavi = await chiaviAi(env, db, org.id).catch(() => ({}));
  return { scelto: opzioni(org).ai_modello || 'auto', modelli: disponibili(chiavi).map(m => ({ id: m, nome: MODELLI[m]?.nome || dividi(m)[1], fornitore: FORNITORI[dividi(m)[0]], prezzo: MODELLI[m]?.prezzo || null })) };
});
rotta('PUT', '/api/org/:slug/ai', 'admin', async ({ db, org, corpo }) => {
  const m = testo(corpo.modello, 'modello', { max: 160 }) || 'auto';
  await db.prepare('UPDATE organizzazioni SET opzioni = ? WHERE id = ?').bind(JSON.stringify({ ...opzioni(org), ai_modello: m }), org.id).run();
  return { scelto: m };
});
// Una bozza qualsiasi. Chi la usa la rilegge sempre prima di pubblicarla.
rotta('POST', '/api/org/:slug/ai/bozza', 'scrive', async ({ env, db, org, corpo }) => {
  const richiesta = testo(corpo.richiesta, 'richiesta', { obbligatorio: true, max: 4000 }), lingua = testo(corpo.lingua, 'lingua', { max: 40 }) || 'italiano';
  const sistema = `Scrivi per ${org.nome}, un'associazione italiana. Scrivi in ${lingua}, con frasi brevi e un tono cordiale. Non inventare date, importi o fatti che non sono nella richiesta: se mancano, lascia [da completare]. Rispondi solo con il testo, senza commenti.`;
  return chiediAi(env, db, org, { sistema, testo: richiesta + (corpo.contesto ? `\n\nContesto:\n${String(corpo.contesto).slice(0, 20000)}` : '') });
});

// --- Google: Drive (immagini e documenti) e Sheets (liste di contatti), in sola lettura, con OAuth. Servono GOOGLE_ID e GOOGLE_SEGRETO del progetto Google Cloud dell'installazione. ---
const SCOPE = ['openid', 'email', 'https://www.googleapis.com/auth/drive.readonly'];
const ritornoGoogle = url => `${url.origin}/api/google/ritorno`;
rotta('POST', '/api/org/:slug/google/collega', 'admin', async ({ env, db, org, utente, url }) => {
  if (!env.GOOGLE_ID || !env.GOOGLE_SEGRETO) throw new Errore("Google non è configurato su questo server: servono GOOGLE_ID e GOOGLE_SEGRETO (vedi README).", 503);
  const stato = auth.token();
  await db.prepare("INSERT INTO stati_oauth (hash, org_id, utente_id, scade) VALUES (?, ?, ?, datetime('now', '+10 minutes'))").bind(await auth.sha(stato), org.id, utente.id).run();
  const q = new URLSearchParams({ client_id: env.GOOGLE_ID, redirect_uri: ritornoGoogle(url), response_type: 'code', scope: SCOPE.join(' '), access_type: 'offline', prompt: 'consent', state: stato });
  return { url: `https://accounts.google.com/o/oauth2/v2/auth?${q}` };
});
rotta('GET', '/api/google/ritorno', 'utente', async ({ env, db, url, utente }) => {
  const torna = esito => new Response(null, { status: 302, headers: { location: `/impostazioni?sezione=collegamenti&google=${esito}` } });
  const s = await db.prepare("DELETE FROM stati_oauth WHERE hash = ? AND utente_id = ? AND scade > datetime('now') RETURNING org_id").bind(await auth.sha(url.searchParams.get('state') || ''), utente.id).first();
  if (!s || !url.searchParams.get('code')) return torna('annullato');
  const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ code: url.searchParams.get('code'), client_id: env.GOOGLE_ID, client_secret: env.GOOGLE_SEGRETO, redirect_uri: ritornoGoogle(url), grant_type: 'authorization_code' }), signal: AbortSignal.timeout(30_000) }).then(r => r.json());
  if (!t.refresh_token) return torna('errore');
  const io = await fetch('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: 'Bearer ' + t.access_token }, signal: AbortSignal.timeout(30_000) }).then(r => r.json());
  await salvaConnettore(env, db, s.org_id, `google:${io.email}`, { refresh: t.refresh_token }, { nome: 'Google', email: io.email, scope: t.scope });
  return torna('ok');
});
// I token d'accesso valgono un'ora: si tengono 50 minuti.
const tokens = new Map();
const ricordato = (k, f) => { const x = tokens.get(k); if (x && x.scade > Date.now()) return x.t; return f().then(t => { tokens.set(k, { t, scade: Date.now() + 50 * 6e4 }); return t; }); };
// Token di accesso fresco per un account Google collegato.
export const tokenGoogle = (env, db, orgId, email) => ricordato(`${orgId}:google:${email}`, () => tokenGoogleNuovo(env, db, orgId, email));
async function tokenGoogleNuovo(env, db, orgId, email) {
  const g = await leggiConnettore(env, db, orgId, `google:${email}`);
  if (!g) throw new Errore('Account Google non collegato.', 404);
  const t = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', body: new URLSearchParams({ refresh_token: g.refresh, client_id: env.GOOGLE_ID, client_secret: env.GOOGLE_SEGRETO, grant_type: 'refresh_token' }), signal: AbortSignal.timeout(30_000) }).then(r => r.json());
  if (!t.access_token) throw new Errore(`Google ha revocato l'accesso di ${email}: ricollegalo in Impostazioni.`, 409);
  return t.access_token;
}

// Drive: un Google Doc diventa Word, uno Sheet diventa Excel, gli altri file si scaricano così come sono. Poi è un documento come gli altri.
const ESPORTA = { 'application/vnd.google-apps.document': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
  'application/vnd.google-apps.spreadsheet': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx'],
  'application/vnd.google-apps.presentation': ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx'] };
export const idDrive = s => String(s || '').match(/\/d\/([\w-]{20,})/)?.[1] || String(s || '').match(/[?&]id=([\w-]{20,})/)?.[1] || (/^[\w-]{20,}$/.test(s) ? s : null);
// Solo l'amministratore: l'account Google collegato potrebbe vedere anche file non dell'ente.
rotta('POST', '/api/org/:slug/documenti/drive', 'admin', async ({ env, db, org, corpo, utente }) => {
  const fid = idDrive(corpo.link);
  if (!fid) throw new Errore('Incolla il link del file di Google Drive.');
  const tk = await tokenGoogle(env, db, org.id, testo(corpo.conto, 'account Google', { obbligatorio: true }));
  const h = { authorization: 'Bearer ' + tk }, base = `https://www.googleapis.com/drive/v3/files/${fid}`;
  const info = await fetch(`${base}?fields=name,mimeType,size&supportsAllDrives=true`, { headers: h, signal: AbortSignal.timeout(30_000) }).then(r => r.json());
  if (!info.name) throw new Errore("Il file non si apre con quell'account: controlla il link o i permessi.", 404);
  if (Number(info.size) > 20 * 1024 * 1024) throw new Errore('Il file supera i 20 MB.', 413);
  const e = ESPORTA[info.mimeType];
  if (!e && info.mimeType?.startsWith('application/vnd.google-apps')) throw new Errore('Questo tipo di file Google non si importa: esportalo a mano.');
  const r = await fetch(e ? `${base}/export?mimeType=${encodeURIComponent(e[0])}` : `${base}?alt=media&supportsAllDrives=true`, { headers: h, signal: AbortSignal.timeout(120_000) });
  if (!r.ok) throw new Errore('Google non ha dato il file: riprova.', 502);
  const nome = e && !info.name.endsWith('.' + e[1]) ? `${info.name}.${e[1]}` : info.name;
  return salvaDocumento(env, org, { ambito: scelta(corpo.ambito, AMBITI, 'Ambito'), nome, byte: await limitato(r, 20 * 1024 * 1024), fonte: 'Google Drive', utente_id: utente.id });
});


// Sheets: il foglio si legge come CSV (primo foglio) con lo stesso permesso di Drive. Serve alle liste di contatti.
export async function leggiFoglio(env, db, orgId, conto, link) {
  const fid = idDrive(link);
  if (!fid) throw new Errore('Incolla il link del Google Sheet.');
  const r = await fetch(`https://www.googleapis.com/drive/v3/files/${fid}/export?mimeType=text%2Fcsv`, { headers: { authorization: 'Bearer ' + await tokenGoogle(env, db, orgId, conto) }, signal: AbortSignal.timeout(60_000) });
  if (r.status === 404 || r.status === 403) throw new Errore("Il foglio non si apre con quell'account: controlla il link o i permessi.", 404);
  if (!r.ok) throw new Errore('Google non ha dato il foglio: riprova.', 502);
  return new TextDecoder().decode(await limitato(r, 10 * 1024 * 1024));
}
// Legge una risposta fino a max byte: un file di Google (anche esportato, senza dimensione dichiarata) non riempie la memoria.
async function limitato(r, max) {
  const pezzi = []; let n = 0;
  for await (const p of r.body) { n += p.length; if (n > max) { await r.body.cancel().catch(() => {}); throw new Errore(`Il file supera i ${Math.round(max / 1048576)} MB.`, 413); } pezzi.push(p); }
  const tutto = new Uint8Array(n); let i = 0; for (const p of pezzi) { tutto.set(p, i); i += p.length; }
  return tutto;
}

// Canali social: si collegano in Postiz (OAuth dei social). JazzSocial chiede il link e mostra cosa è collegato.
const CANALI_POSTIZ = ['facebook', 'instagram', 'instagram-standalone', 'linkedin', 'linkedin-page', 'x', 'tiktok'];
rotta('GET', '/api/org/:slug/postiz/canali', 'org', async ({ env, db, org }) => {
  const pz = await leggiConnettore(env, db, org.id, 'postiz');
  if (!pz) return [];
  return (await postiz(env, pz.chiave, 'GET', '/integrations')).map(i => ({ id: i.id, nome: i.name, tipo: i.identifier, attivo: !i.disabled, da_ricollegare: !!i.reconnectSuggested }));
});
rotta('POST', '/api/org/:slug/postiz/collega', 'admin', async ({ env, db, org, corpo }) => {
  const pz = await leggiConnettore(env, db, org.id, 'postiz');
  if (!pz) throw new Errore('Collega prima Postiz con la sua chiave.', 409);
  return { url: (await postiz(env, pz.chiave, 'POST', '/integrations/connect', { integration: scelta(corpo.canale, CANALI_POSTIZ, 'Canale') })).url };
});
