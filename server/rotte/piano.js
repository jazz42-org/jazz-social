// Piano editoriale: post e newsletter nello stesso calendario. I post partono da Postiz, le newsletter da listmonk.
import { Errore, testo, scelta, id, rotta } from '../http.js';
import { STATI, CANALI, passa, problemi, istanteRoma } from '../../logica/piano.js';
import { linkPerCanali, nomeCampagna } from '../../logica/utm.js';
import { istruzioni } from '../../logica/stile.js';
import { migliori } from '../../logica/brain.js';
import { daTesto } from '../../logica/html.js';
import { token } from '../auth.js';
import { postiz, listmonk } from '../servizi.js';
import { leggiConnettore, chiediAi } from './connettori.js';
import { assicuraLista } from './contatti.js';
import { avvisa } from './accesso.js';

const QUANDO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const opzioni = org => JSON.parse(org.opzioni || '{}');
const leggi = c => c && { ...c, canali: JSON.parse(c.canali), account: JSON.parse(c.account), immagini: JSON.parse(c.immagini), esterno: JSON.parse(c.esterno), esito: JSON.parse(c.esito) };
const contenuto = async (db, org, cid) => {
  const c = leggi(await db.prepare('SELECT * FROM contenuti WHERE id = ? AND org_id = ?').bind(id(cid), org.id).first());
  if (!c) throw new Errore('Contenuto non trovato.', 404);
  return c;
};

// I campi che arrivano dal browser: si controllano tutti, anche quelli che il modulo non mostra.
async function campi(db, org, b) {
  const tipo = scelta(b.tipo || 'post', ['post', 'newsletter'], 'Tipo');
  const canali = tipo === 'post' ? [...new Set(Array.isArray(b.canali) ? b.canali : [])].map(k => scelta(k, Object.keys(CANALI), 'Canale')) : [];
  const quando = b.quando ? String(b.quando).slice(0, 16) : null;
  if (quando && !QUANDO.test(quando)) throw new Errore('Data e ora non valide.');
  const link = testo(b.link, 'link', { max: 500 });
  if (link && !/^https?:\/\/\S+$/.test(link)) throw new Errore('Il link deve iniziare con https://');
  const immagini = (Array.isArray(b.immagini) ? b.immagini : []).slice(0, 10).map(id);
  for (const i of immagini) if (!await db.prepare("SELECT 1 FROM documenti WHERE id = ? AND org_id = ? AND ambito IN ('immagine', 'memoria') AND mime LIKE 'image/%'").bind(i, org.id).first()) throw new Errore('Immagine non trovata.', 404);
  const ref = async (tabella, v) => { if (!v) return null; const x = id(v); if (!await db.prepare(`SELECT 1 FROM ${tabella} WHERE id = ? AND org_id = ?`).bind(x, org.id).first()) throw new Errore('Riferimento non valido.'); return x; };
  const responsabile = b.responsabile_id ? id(b.responsabile_id) : null;
  if (responsabile && !await db.prepare("SELECT 1 FROM utenti WHERE id = ?1 AND attivo = 1 AND (ruolo = 'admin' OR id IN (SELECT utente_id FROM utenti_org WHERE org_id = ?2))").bind(responsabile, org.id).first()) throw new Errore('Responsabile non valido.');
  const account = tipo === 'post' ? [...new Set(Array.isArray(b.account) ? b.account : [])].slice(0, 30).map(x => testo(String(x), 'account', { obbligatorio: true, max: 100 })) : [];
  return { tipo, account, titolo: testo(b.titolo, 'titolo', { obbligatorio: true, max: 200 }), testo: testo(b.testo, 'testo', { max: 100_000 }) || '', canali, quando, link, immagini,
    responsabile_id: responsabile, oggetto: testo(b.oggetto, 'oggetto', { max: 200 }), anteprima: testo(b.anteprima, 'anteprima', { max: 200 }),
    lista_id: tipo === 'newsletter' ? await ref('liste', b.lista_id) : null, firma_id: tipo === 'newsletter' ? await ref('firme', b.firma_id) : null,
    campagna: nomeCampagna(b.campagna) || null };
}

rotta('GET', '/api/org/:slug/contenuti', 'org', async ({ db, org, url }) => {
  const da = url.searchParams.get('da'), a = url.searchParams.get('a');
  const { results } = await db.prepare(`SELECT c.*, u.nome AS responsabile FROM contenuti c LEFT JOIN utenti u ON u.id = c.responsabile_id
    WHERE c.org_id = ?1 AND (?2 IS NULL OR c.quando >= ?2 OR c.quando IS NULL) AND (?3 IS NULL OR c.quando < ?3 OR c.quando IS NULL) ORDER BY c.quando IS NULL, c.quando`).bind(org.id, da, a).all();
  // Quanti blocchi ha ogni bozza o post da approvare: si vedono anche senza aprirlo.
  return results.map(leggi).map(c => ({ ...c, blocchi: ['bozza', 'approvare'].includes(c.stato) ? problemi(c).length : 0 }));
});
rotta('GET', '/api/org/:slug/contenuti/:cid', 'org', async ({ db, org, p, utente }) => {
  const c = await contenuto(db, org, p.cid);
  const nome = async uid => uid ? (await db.prepare('SELECT nome FROM utenti WHERE id = ?').bind(uid).first())?.nome : null;
  c.mandato_nome = await nome(c.mandato_da); c.approvato_nome = await nome(c.approvato_da);
  c.approva_altri = ['approvare', 'errore'].includes(c.stato) && !(await puoApprovare(db, org, c, utente));
  c.note = (await db.prepare('SELECT n.id, n.testo, n.creata, u.nome FROM note n LEFT JOIN utenti u ON u.id = n.utente_id WHERE n.contenuto_id = ? ORDER BY n.creata').bind(c.id).all()).results;
  c.problemi = problemi(c);
  return c;
});
rotta('POST', '/api/org/:slug/contenuti', 'scrive', async ({ db, org, corpo, utente }) => {
  const c = await campi(db, org, corpo), stato = corpo.stato === 'bozza' ? 'bozza' : 'idea';
  return leggi(await db.prepare(`INSERT INTO contenuti (org_id, tipo, titolo, testo, canali, account, quando, link, immagini, stato, responsabile_id, oggetto, anteprima, lista_id, firma_id, campagna, utente_id)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING *`).bind(org.id, c.tipo, c.titolo, c.testo, JSON.stringify(c.canali), JSON.stringify(c.account), c.quando, c.link, JSON.stringify(c.immagini), stato,
    c.responsabile_id ?? utente.id, c.oggetto, c.anteprima, c.lista_id, c.firma_id, c.campagna, utente.id).first());
});
rotta('PUT', '/api/org/:slug/contenuti/:cid', 'scrive', async ({ db, org, p, corpo, utente }) => {
  const vecchio = await contenuto(db, org, p.cid);
  // Quello che è già in Postiz o listmonk si cambia solo dopo averlo ritirato (riportandolo in bozza).
  if (['programmato', 'pubblicato'].includes(vecchio.stato)) throw new Errore(vecchio.stato === 'pubblicato' ? 'È già pubblicato: non si cambia più.' : 'È programmato: riportalo in bozza per cambiarlo.', 409);
  const c = await campi(db, org, { ...vecchio, ...corpo });
  // Quattro occhi: chi cambia un post già mandato in approvazione (o in errore) ne diventa l'autore, quindi lo approva qualcun altro.
  if (['approvare', 'errore'].includes(vecchio.stato)) await db.prepare('UPDATE contenuti SET mandato_da = ?, approvato_da = NULL WHERE id = ?').bind(utente.id, vecchio.id).run();
  return leggi(await db.prepare(`UPDATE contenuti SET tipo = ?, titolo = ?, testo = ?, canali = ?, account = ?, quando = ?, link = ?, immagini = ?, responsabile_id = ?, oggetto = ?, anteprima = ?,
    lista_id = ?, firma_id = ?, campagna = ?, aggiornato = datetime('now') WHERE id = ? RETURNING *`).bind(c.tipo, c.titolo, c.testo, JSON.stringify(c.canali), JSON.stringify(c.account), c.quando, c.link,
    JSON.stringify(c.immagini), c.responsabile_id, c.oggetto, c.anteprima, c.lista_id, c.firma_id, c.campagna, vecchio.id).first());
});
rotta('DELETE', '/api/org/:slug/contenuti/:cid', 'scrive', async ({ env, db, org, p }) => {
  const c = await contenuto(db, org, p.cid);
  if (c.stato === 'programmato') await ritira(env, db, org, c);
  await db.prepare('DELETE FROM contenuti WHERE id = ?').bind(c.id).run();
  return { ok: true };
});
rotta('POST', '/api/org/:slug/contenuti/:cid/note', 'scrive', async ({ db, org, p, corpo, utente }) => {
  const c = await contenuto(db, org, p.cid);
  await db.prepare('INSERT INTO note (org_id, contenuto_id, utente_id, testo) VALUES (?, ?, ?, ?)').bind(org.id, c.id, utente.id, testo(corpo.testo, 'nota', { obbligatorio: true, max: 2000 })).run();
  if (c.responsabile_id && c.responsabile_id !== utente.id) await avvisa(db, org.id, c.responsabile_id, `${utente.nome} ha scritto una nota su «${c.titolo}».`, `/piano?apri=${c.id}`);
  return { ok: true };
});

// Approvazione a quattro occhi: chi ha mandato in approvazione non approva, a meno che nell'organizzazione non ci sia nessun altro che scrive.
// listmonk legge oggetto e testo come modello Go ({{ ... }}): dal testo dell'ente le graffe doppie arrivano come caratteri, mai come comandi.
const senzaModello = s => s.replaceAll('{{', '&#123;&#123;').replaceAll('}}', '&#125;&#125;');

async function puoApprovare(db, org, c, utente) {
  if (c.mandato_da !== utente.id) return true;
  const altri = await db.prepare(`SELECT count(*) AS n FROM utenti u WHERE u.attivo = 1 AND u.ruolo != 'lettore' AND u.id != ?1
    AND (u.ruolo = 'admin' OR u.id IN (SELECT utente_id FROM utenti_org WHERE org_id = ?2))`).bind(utente.id, org.id).first();
  return !altri.n;
}
async function approva(db, org, c, utente) {
  if (!await puoApprovare(db, org, c, utente)) throw new Errore('Lo approva un\'altra persona: chi lo manda in approvazione non può approvarlo.', 403);
  await db.prepare('UPDATE contenuti SET approvato_da = ? WHERE id = ?').bind(utente.id, c.id).run();
}

// Cambio di stato. "programmato" manda a Postiz o listmonk; tornare in bozza lo ritira.
rotta('POST', '/api/org/:slug/contenuti/:cid/stato', 'scrive', async ({ env, db, org, p, corpo, url, utente }) => {
  const c = await contenuto(db, org, p.cid), a = passa(c.stato, scelta(corpo.stato, Object.keys(STATI), 'Stato'));
  if (a === 'pubblicato' || a === 'errore') throw new Errore('Questo stato lo mette JazzSocial quando arriva l\'esito.', 409);
  if (['approvare', 'errore'].includes(c.stato) && a === 'programmato') await approva(db, org, c, utente);
  if (a === 'approvare') await db.prepare('UPDATE contenuti SET mandato_da = ?, approvato_da = NULL WHERE id = ?').bind(utente.id, c.id).run();
  if (a === 'bozza' || a === 'idea') await db.prepare('UPDATE contenuti SET approvato_da = NULL WHERE id = ?').bind(c.id).run();
  let esterno = c.esterno;
  if (c.stato === 'programmato' || c.stato === 'errore') { await ritira(env, db, org, c); esterno = {}; }
  if (a === 'programmato') esterno = await invia(env, db, org, c, { origine: env.PUBBLICO || url.origin });
  return leggi(await db.prepare("UPDATE contenuti SET stato = ?, esterno = ?, errore = NULL, aggiornato = datetime('now') WHERE id = ? RETURNING *").bind(a, JSON.stringify(esterno), c.id).first());
});
// Pubblica adesso: da "Da approvare" o "Programmato", senza aspettare la data.
rotta('POST', '/api/org/:slug/contenuti/:cid/ora', 'scrive', async ({ env, db, org, p, url, utente }) => {
  const c = await contenuto(db, org, p.cid);
  if (!['approvare', 'programmato'].includes(c.stato)) throw new Errore('Si pubblica subito solo un contenuto approvato o programmato.', 409);
  if (c.stato === 'approvare') await approva(db, org, c, utente);
  if (c.stato === 'programmato') await ritira(env, db, org, c);
  const esterno = await invia(env, db, org, c, { origine: env.PUBBLICO || url.origin, adesso: true });
  return leggi(await db.prepare("UPDATE contenuti SET stato = 'programmato', esterno = ?, errore = NULL, aggiornato = datetime('now') WHERE id = ? RETURNING *").bind(JSON.stringify(esterno), c.id).first());
});

// --- Invio ---
// Quale canale di Postiz serve a ogni canale del piano. Instagram si collega da Facebook o da solo.
const IDENTIFICATIVI = { facebook: ['facebook'], instagram: ['instagram', 'instagram-standalone'], linkedin: ['linkedin'], 'linkedin-page': ['linkedin-page'], x: ['x'], tiktok: ['tiktok'] };
// shortcut: impostazioni minime per canale; X, TikTok e Instagram si verificano con account veri in fase 5 (Postiz le controlla e risponde con l'errore).
const IMPOSTAZIONI = {
  x: { who_can_reply_post: 'everyone' }, instagram: { post_type: 'post', collaborators: [] }, 'instagram-standalone': { post_type: 'post', collaborators: [] },
  tiktok: { privacy_level: 'SELF_ONLY', duet: false, stitch: false, comment: true, autoAddMusic: 'no', brand_content_toggle: false, brand_organic_toggle: false, content_posting_method: 'DIRECT_POST' },
};
const html = t => daTesto(t).replace(/<div>/g, '<p>').replace(/<\/div>/g, '</p>');

// Un link breve per canale, con UTM: i clic si contano in Risultati. Se esistono già, si riusano.
async function linkBrevi(db, org, c, canali, origine) {
  if (!c.link) return {};
  const campagna = c.campagna || nomeCampagna(c.titolo), out = {};
  for (const l of linkPerCanali(c.link, campagna, canali)) {
    let r = await db.prepare('SELECT codice FROM link WHERE org_id = ? AND contenuto_id = ? AND sorgente = ? AND url = ?').bind(org.id, c.id, l.sorgente, l.url).first();
    if (!r) r = await db.prepare('INSERT INTO link (org_id, codice, url, campagna, sorgente, mezzo, contenuto_id) VALUES (?, ?, ?, ?, ?, ?, ?) RETURNING codice')
      .bind(org.id, token().slice(0, 16), l.url, nomeCampagna(campagna), l.sorgente, l.mezzo, c.id).first();
    out[l.canale] = `${origine}/l/${r.codice}`;
  }
  return out;
}

async function invia(env, db, org, c, { origine, adesso = false }) {
  const p = problemi(c);
  if (!adesso && c.quando && istanteRoma(c.quando) < new Date().toISOString()) p.push('La data è già passata: cambiala o usa «Pubblica ora».');
  if (p.length) throw new Errore(p.join(' '), 422);
  const quando = adesso ? new Date().toISOString() : istanteRoma(c.quando);
  if (c.tipo === 'newsletter') {
    const lista = await db.prepare('SELECT * FROM liste WHERE id = ? AND org_id = ?').bind(c.lista_id, org.id).first();
    if (!lista) throw new Errore('La lista della newsletter non c\'è più.', 409);
    const lid = await assicuraLista(env, db, org, lista);
    const firma = c.firma_id && await db.prepare('SELECT testo FROM firme WHERE id = ? AND org_id = ?').bind(c.firma_id, org.id).first();
    const link = (await linkBrevi(db, org, c, ['newsletter'], origine)).newsletter;
    const corpo = senzaModello(html(c.testo)) + (link ? `<p><a href="${link}">${link}</a></p>` : '') + (firma ? `<hr>${senzaModello(html(firma.testo))}` : '');
    const k = (await listmonk(env, 'POST', '/campaigns', { name: `${org.nome} · ${c.titolo}`.slice(0, 200), subject: String(c.oggetto || '').replace(/\{(?=\{)/g, '{ '), lists: [lid], type: 'regular',
      content_type: 'html', body: corpo, messenger: 'email', ...(!adesso && { send_at: quando }) })).data;
    await listmonk(env, 'PUT', `/campaigns/${k.id}/status`, { status: adesso ? 'running' : 'scheduled' });
    return { listmonk: k.id };
  }
  const pz = await leggiConnettore(env, db, org.id, 'postiz');
  if (!pz) throw new Errore('Collega Postiz in Impostazioni, Collegamenti: da lì partono i post.', 409);
  const integrazioni = (await postiz(env, pz.chiave, 'GET', '/integrations')).filter(i => !i.disabled);
  // Più account per social: si pubblica su quelli scelti; con un solo account collegato non serve sceglierlo.
  const scelte = c.canali.flatMap(k => {
    const tutti = integrazioni.filter(x => IDENTIFICATIVI[k].includes(x.identifier));
    if (!tutti.length) throw new Errore(`${CANALI[k]} non è collegato in Postiz: collegalo in Impostazioni, Collegamenti.`, 409);
    const scelti = tutti.filter(x => c.account.includes(x.id)), presi = scelti.length ? scelti : tutti.length === 1 ? tutti : [];
    if (!presi.length) throw new Errore(`Hai più account ${CANALI[k]}: scegli su quali pubblicare.`, 409);
    return presi.map(i => [k, i]);
  });
  const immagini = [];
  for (const did of c.immagini) {
    const d = await db.prepare('SELECT nome, mime, chiave FROM documenti WHERE id = ? AND org_id = ?').bind(did, org.id).first();
    const o = d && await env.FILE.get(d.chiave);
    if (!o) throw new Errore('Un\'immagine del post non c\'è più: toglila e rimettila.', 409);
    const f = new FormData(); f.append('file', new Blob([await o.arrayBuffer()], { type: d.mime }), d.nome);
    const u = await postiz(env, pz.chiave, 'POST', '/upload', f);
    immagini.push({ id: u.id, path: u.path });
  }
  const link = await linkBrevi(db, org, c, c.canali, origine);
  const r = await postiz(env, pz.chiave, 'POST', '/posts', { type: adesso ? 'now' : 'schedule', date: quando, shortLink: false, tags: [],
    posts: scelte.map(([k, i]) => ({ integration: { id: i.id }, value: [{ content: html(c.testo + (link[k] ? `\n\n${link[k]}` : '')), image: immagini }],
      settings: { __type: i.identifier, ...IMPOSTAZIONI[i.identifier] } })) });
  return { postiz: (Array.isArray(r) ? r : []).map(x => ({ id: x.postId, integrazione: x.integration })), dal: quando };
}

// Ritira da Postiz o listmonk quello che non è ancora uscito. Se è già sparito, va bene lo stesso.
async function ritira(env, db, org, c, seFallisce = () => {}) {
  if (c.esterno.listmonk) await listmonk(env, 'DELETE', `/campaigns/${c.esterno.listmonk}`).catch(seFallisce);
  if (c.esterno.postiz?.length) {
    const pz = await leggiConnettore(env, db, org.id, 'postiz');
    for (const x of c.esterno.postiz) if (pz) await postiz(env, pz.chiave, 'DELETE', `/posts/${x.id}`).catch(seFallisce);
  }
}
// Prima di cancellare un ente: dopo, nessuno potrebbe più fermare i suoi invii. Qui un ritiro non riuscito ferma tutto; quelli già fatti restano segnati, così si può riprovare.
export async function ritiraTutto(env, db, org) {
  const { results } = await db.prepare("SELECT * FROM contenuti WHERE org_id = ? AND stato IN ('programmato', 'errore')").bind(org.id).all();
  for (const c of results.map(leggi)) {
    await ritira(env, db, org, c, e => { if (![400, 404].includes(e.codice)) throw e; });
    await db.prepare("UPDATE contenuti SET stato = 'bozza', esterno = '{}' WHERE id = ?").bind(c.id).run();
  }
}

// Ogni 5 minuti: chi è uscito diventa "pubblicato", chi ha fallito "errore" con il motivo, e il responsabile riceve un avviso.
export async function giroEsiti(env) {
  const db = env.DB, { results } = await db.prepare("SELECT c.*, o.nome AS ente FROM contenuti c JOIN organizzazioni o ON o.id = c.org_id WHERE c.stato = 'programmato'").all();
  for (const r of results) {
    const c = leggi(r);
    try {
      let stato = null, esito = {}, errore = null;
      if (c.esterno.listmonk) {
        const k = (await listmonk(env, 'GET', `/campaigns/${c.esterno.listmonk}`)).data;
        if (k.status === 'finished') { stato = 'pubblicato'; esito = { inviate: k.sent }; }
        if (k.status === 'cancelled') { stato = 'errore'; errore = 'La campagna è stata annullata in listmonk.'; }
      } else if (c.esterno.postiz?.length) {
        const pz = await leggiConnettore(env, db, c.org_id, 'postiz');
        if (!pz) continue;
        const dal = new Date(Date.parse(c.esterno.dal) - 864e5).toISOString(), al = new Date(Date.parse(c.esterno.dal) + 2 * 864e5).toISOString();
        const j = await postiz(env, pz.chiave, 'GET', `/posts?startDate=${encodeURIComponent(dal)}&endDate=${encodeURIComponent(al)}`);
        const miei = (j.posts || j || []).filter(x => c.esterno.postiz.some(y => y.id === x.id));
        if (miei.length && miei.every(x => x.state === 'PUBLISHED')) { stato = 'pubblicato'; esito = { link: miei.map(x => x.releaseURL).filter(l => /^https?:\/\//.test(l || '')) }; }
        const male = miei.find(x => x.state === 'ERROR');
        if (male) { stato = 'errore'; errore = String(male.error || 'Il social ha rifiutato il post: apri Postiz per il dettaglio.').slice(0, 500); }
      }
      if (!stato) continue;
      await db.prepare("UPDATE contenuti SET stato = ?, esito = ?, errore = ?, aggiornato = datetime('now') WHERE id = ?").bind(stato, JSON.stringify(esito), errore, c.id).run();
      await avvisa(db, c.org_id, c.responsabile_id, stato === 'pubblicato' ? `«${c.titolo}» è uscito.` : `«${c.titolo}» non è uscito: ${errore}`, `/piano?apri=${c.id}`);
    } catch (e) { console.error('esito', c.id, e.message); }
  }
}

// --- AI ---
async function memoria(db, org, q) {
  const { results } = await db.prepare("SELECT id, nome, ambito, substr(testo, 1, 100000) AS testo FROM documenti WHERE org_id = ? AND ambito = 'memoria' AND length(coalesce(testo, '')) > 20 ORDER BY creato DESC LIMIT 200").bind(org.id).all();
  const p = migliori(results, q || org.nome, 5);
  return p.length ? `\n\nDalla memoria dell'ente (usa solo se serve):\n${p.map(x => `- ${x.nome}: ${x.testo}`).join('\n')}` : '';
}
// Testo di un post o di una newsletter, nello stile dell'ente.
rotta('POST', '/api/org/:slug/ai/testo', 'scrive', async ({ env, db, org, corpo }) => {
  const richiesta = testo(corpo.richiesta, 'richiesta', { obbligatorio: true, max: 4000 });
  const canali = (Array.isArray(corpo.canali) ? corpo.canali : []).filter(k => CANALI[k] || k === 'newsletter');
  const per = canali.length ? `\nÈ per: ${canali.map(k => CANALI[k] || 'newsletter').join(', ')}. Rispetta i limiti di lunghezza del canale più corto.` : '';
  return chiediAi(env, db, org, { sistema: istruzioni(org, opzioni(org).stile) + per + '\nRispondi solo con il testo, senza commenti.', testo: richiesta + await memoria(db, org, richiesta) });
});
// Il piano del mese: l'AI propone, i contenuti nascono come "Idea" e li decide una persona.
rotta('POST', '/api/org/:slug/ai/piano', 'scrive', async ({ env, db, org, corpo, utente }) => {
  const mese = String(corpo.mese || '');
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(mese)) throw new Errore('Mese non valido.');
  const quanti = Math.min(Math.max(Number(corpo.quanti) || 8, 1), 20), temi = testo(corpo.temi, 'temi', { max: 2000 }) || '';
  const canali = (Array.isArray(corpo.canali) && corpo.canali.length ? corpo.canali : ['facebook', 'instagram']).map(k => scelta(k, Object.keys(CANALI), 'Canale'));
  const giorni = new Date(Date.UTC(+mese.slice(0, 4), +mese.slice(5), 0)).getUTCDate();
  const { testo: risposta, modello } = await chiediAi(env, db, org, { sistema: istruzioni(org, opzioni(org).stile),
    testo: `Proponi ${quanti} post per il mese ${mese} sui canali ${canali.join(', ')}.${temi ? ` Temi e appuntamenti del mese: ${temi}.` : ''}
Rispondi SOLO con un array JSON, senza altro testo: [{"giorno": 1-${giorni}, "canali": [${canali.map(k => `"${k}"`).join(', ')}], "titolo": "breve", "testo": "il post"}]${await memoria(db, org, temi)}` });
  let idee;
  try { idee = JSON.parse(risposta.slice(risposta.indexOf('['), risposta.lastIndexOf(']') + 1)); } catch { throw new Errore('L\'AI non ha risposto nel formato giusto: riprova.', 502); }
  const fatti = [];
  for (const x of (Array.isArray(idee) ? idee : []).slice(0, quanti)) {
    const g = Math.min(Math.max(Number(x.giorno) || 1, 1), giorni), ch = (Array.isArray(x.canali) ? x.canali : canali).filter(k => canali.includes(k));
    fatti.push(leggi(await db.prepare(`INSERT INTO contenuti (org_id, tipo, titolo, testo, canali, quando, stato, responsabile_id, utente_id) VALUES (?, 'post', ?, ?, ?, ?, 'idea', ?, ?) RETURNING *`)
      .bind(org.id, String(x.titolo || 'Idea').slice(0, 200), String(x.testo || '').slice(0, 5000), JSON.stringify(ch.length ? ch : canali), `${mese}-${String(g).padStart(2, '0')}T10:00`, utente.id, utente.id).first()));
  }
  return { modello, contenuti: fatti };
});
