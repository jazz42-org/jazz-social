// Liste di contatti per le newsletter. Fonti: rubrica di JazzAsso, contatti di JazzDonor, Google Sheet, file, a mano, modulo d'iscrizione.
// Regola: riceve la newsletter solo chi ha un consenso con data e fonte; gli altri restano "in attesa" e listmonk chiede la conferma (doppio opt-in).
import { Errore, testo, scelta, id, rotta, json } from '../http.js';
import { emailValida, daRubrica, differenze, contattiDaRighe, contattiDaCsv } from '../../logica/consensi.js';
import { righeDaFile } from '../../logica/tabelle.js';
import { oggiRoma } from '../../logica/date.js';
import { listmonk } from '../servizi.js';
import { chiamaApp } from './brain.js';
import { leggiFoglio } from './connettori.js';

const FONTI = ['jazzasso', 'jazzdonor', 'sheets', 'file', 'mano', 'modulo'];
const NOMI_FONTE = { jazzasso: 'JazzAsso', jazzdonor: 'JazzDonor', sheets: 'Google Sheet', file: 'File', mano: 'A mano', modulo: "Modulo d'iscrizione" };
const leggi = l => l && { ...l, config: JSON.parse(l.config) };
const lista = async (db, org, lid) => {
  const l = leggi(await db.prepare('SELECT * FROM liste WHERE id = ? AND org_id = ?').bind(id(lid), org.id).first());
  if (!l) throw new Errore('Lista non trovata.', 404);
  return l;
};

rotta('GET', '/api/org/:slug/liste', 'org', async ({ db, org }) => (await db.prepare(`SELECT l.*, (SELECT count(*) FROM contatti WHERE lista_id = l.id AND stato = 'attivo') AS attivi,
  (SELECT count(*) FROM contatti WHERE lista_id = l.id AND stato = 'in_attesa') AS in_attesa, (SELECT count(*) FROM contatti WHERE lista_id = l.id AND stato = 'disiscritto') AS disiscritti
  FROM liste l WHERE l.org_id = ? ORDER BY l.nome`).bind(org.id).all()).results.map(leggi));

rotta('POST', '/api/org/:slug/liste', 'scrive', async ({ env, db, org, corpo, utente }) => {
  const fonte = scelta(corpo.fonte, FONTI, 'Fonte'), nome = testo(corpo.nome, 'nome', { obbligatorio: true, max: 100 }), config = {};
  if (fonte === 'jazzasso' || fonte === 'jazzdonor') {
    config.collegamento_id = id(corpo.collegamento_id);
    if (!await db.prepare('SELECT 1 FROM collegamenti WHERE id = ? AND org_id = ?').bind(config.collegamento_id, org.id).first()) throw new Errore("Collega prima l'app in Impostazioni, App Jazz collegate.");
    config.consenso = fonte === 'jazzasso' ? scelta(corpo.consenso || 'newsletter', ['newsletter', 'comunicazioni'], 'Consenso') : 'newsletter';
  }
  // Il foglio si legge con l'account Google dell'ente: solo l'amministratore sceglie quale, come per Drive.
  if (fonte === 'sheets' && utente.ruolo !== 'admin') throw new Errore("Le liste da Google Sheets le crea l'amministratore.", 403);
  if (fonte === 'sheets') { config.conto = testo(corpo.conto, 'account Google', { obbligatorio: true }); config.link = testo(corpo.link, 'link del foglio', { obbligatorio: true, max: 500 }); }
  const l = leggi(await db.prepare('INSERT INTO liste (org_id, nome, fonte, config) VALUES (?, ?, ?, ?) RETURNING *').bind(org.id, nome, fonte, JSON.stringify(config)).first());
  if (['jazzasso', 'jazzdonor', 'sheets'].includes(fonte)) await rileggi(env, db, org, l).catch(e => { throw new Errore(`Lista creata, ma la prima lettura non è riuscita: ${e.message}`, e.stato || 502); });
  return l;
});
rotta('PUT', '/api/org/:slug/liste/:lid', 'scrive', async ({ db, org, p, corpo }) => {
  const l = await lista(db, org, p.lid);
  await db.prepare('UPDATE liste SET nome = ? WHERE id = ?').bind(testo(corpo.nome, 'nome', { obbligatorio: true, max: 100 }), l.id).run();
  return { ok: true };
});
// Toglie da listmonk la lista e gli iscritti che stavano solo lì. Chi è in altre liste resta, e resta anche chi è bloccato (non deve ricevere più nulla).
export async function togliDaListmonk(env, db, l) {
  if (!l.listmonk_id) return;
  const iscritti = (await listmonk(env, 'GET', `/subscribers?list_id=${l.listmonk_id}&per_page=all`)).data.results || [];
  const soli = iscritti.filter(s => s.status !== 'blocklisted' && s.lists?.length && s.lists.every(x => x.id === l.listmonk_id)).map(s => s.id);
  for (let i = 0; i < soli.length; i += 100) await listmonk(env, 'DELETE', `/subscribers?${soli.slice(i, i + 100).map(x => 'id=' + x).join('&')}`);
  await listmonk(env, 'DELETE', `/lists/${l.listmonk_id}`).catch(e => { if (![400, 404].includes(e.codice)) throw e; }); // non trovata: già cancellata
  await db.prepare('UPDATE liste SET listmonk_id = NULL WHERE id = ?').bind(l.id).run();
}
rotta('DELETE', '/api/org/:slug/liste/:lid', 'scrive', async ({ env, db, org, p }) => {
  const l = await lista(db, org, p.lid);
  await togliDaListmonk(env, db, l).catch(() => {});
  await db.prepare('DELETE FROM liste WHERE id = ?').bind(l.id).run();
  return { ok: true };
});
rotta('GET', '/api/org/:slug/liste/:lid/contatti', 'org', async ({ db, org, p }) => {
  const l = await lista(db, org, p.lid);
  return (await db.prepare('SELECT id, email, nome, consenso_data, consenso_fonte, stato, aggiornato FROM contatti WHERE lista_id = ? ORDER BY stato, lower(coalesce(nome, email))').bind(l.id).all()).results;
});

// --- Scrivere i contatti: in JazzSocial e, se la lista è già in listmonk, anche lì ---
async function aggiungi(env, db, org, l, nuovi) {
  let aggiunti = 0;
  for (const c of nuovi) {
    const r = await db.prepare(`INSERT INTO contatti (org_id, lista_id, email, nome, esterno_id, consenso_data, consenso_fonte, stato) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (lista_id, email) DO NOTHING RETURNING *`).bind(org.id, l.id, c.email, c.nome || null, c.esterno_id || null, c.consenso_data || null, c.consenso_fonte || null, c.stato).first();
    if (r) { aggiunti++; if (l.listmonk_id) await mandaA(env, l.listmonk_id, r, org); }
  }
  return aggiunti;
}
async function disiscrivi(env, db, l, contatti) {
  for (const c of contatti) {
    await db.prepare("UPDATE contatti SET stato = 'disiscritto', aggiornato = datetime('now') WHERE lista_id = ? AND email = ?").bind(l.id, c.email).run();
    if (l.listmonk_id) await mandaA(env, l.listmonk_id, { ...c, stato: 'disiscritto' });
  }
  return contatti.length;
}
const iscritto = async (env, email) => (await listmonk(env, 'GET', `/subscribers?per_page=1&query=${encodeURIComponent(`subscribers.email = '${email.replace(/'/g, "''")}'`)}`)).data.results[0];
// Un contatto in una lista di listmonk: attivo = confermato, in attesa = listmonk manda la richiesta di conferma, disiscritto = tolto.
async function mandaA(env, lid, c, org) {
  if (c.stato === 'disiscritto') {
    const s = await iscritto(env, c.email);
    if (s) await listmonk(env, 'PUT', '/subscribers/lists', { ids: [s.id], action: 'unsubscribe', target_list_ids: [lid] });
    return;
  }
  const attribs = { consenso_data: c.consenso_data, consenso_fonte: c.consenso_fonte, ente: org?.slug };
  try {
    await listmonk(env, 'POST', '/subscribers', { email: c.email, name: c.nome || c.email.split('@')[0], status: 'enabled', lists: [lid], preconfirm_subscriptions: c.stato === 'attivo', attribs });
  } catch (e) {
    if (e.codice !== 409) throw e;
    const s = await iscritto(env, c.email);
    await listmonk(env, 'PUT', '/subscribers/lists', { ids: [s.id], action: 'add', target_list_ids: [lid], status: c.stato === 'attivo' ? 'confirmed' : 'unconfirmed' });
  }
}
// La lista in listmonk nasce alla prima newsletter: prima i contatti stanno solo qui.
export async function assicuraLista(env, db, org, l) {
  if (l.listmonk_id) return l.listmonk_id;
  const lid = (await listmonk(env, 'POST', '/lists', { name: `${org.slug} · ${l.nome}`.slice(0, 200), type: 'private', optin: 'double', tags: ['jazzsocial', org.slug] })).data.id;
  await db.prepare('UPDATE liste SET listmonk_id = ? WHERE id = ?').bind(lid, l.id).run();
  const { results } = await db.prepare('SELECT * FROM contatti WHERE lista_id = ?').bind(l.id).all();
  for (const c of results) await mandaA(env, lid, c, org);
  return lid;
}

// A mano: una persona alla volta. Con data e fonte del consenso è attiva, senza riceve la richiesta di conferma.
rotta('POST', '/api/org/:slug/liste/:lid/contatti', 'scrive', async ({ env, db, org, p, corpo }) => {
  const l = await lista(db, org, p.lid);
  if (!['mano', 'file', 'modulo'].includes(l.fonte)) throw new Errore(`Questa lista si aggiorna da ${NOMI_FONTE[l.fonte]}: aggiungi la persona lì.`, 409);
  const email = String(corpo.email || '').trim().toLowerCase();
  if (!emailValida(email)) throw new Errore('Email non valida.');
  const consenso_data = corpo.consenso_data ? String(corpo.consenso_data).slice(0, 10) : null, consenso_fonte = testo(corpo.consenso_fonte, 'fonte del consenso', { max: 200 });
  if (consenso_data && !/^\d{4}-\d{2}-\d{2}$/.test(consenso_data)) throw new Errore('Data del consenso non valida.');
  if (await db.prepare('SELECT 1 FROM contatti WHERE lista_id = ? AND email = ?').bind(l.id, email).first()) throw new Errore('È già in questa lista.', 409);
  await aggiungi(env, db, org, l, [{ email, nome: testo(corpo.nome, 'nome', { max: 200 }), consenso_data, consenso_fonte, stato: consenso_data && consenso_fonte ? 'attivo' : 'in_attesa' }]);
  return { ok: true };
});
rotta('POST', '/api/org/:slug/liste/:lid/contatti/:kid/disiscrivi', 'scrive', async ({ env, db, org, p }) => {
  const l = await lista(db, org, p.lid), c = await db.prepare('SELECT * FROM contatti WHERE id = ? AND lista_id = ?').bind(id(p.kid), l.id).first();
  if (!c) throw new Errore('Contatto non trovato.', 404);
  await disiscrivi(env, db, l, [c]);
  return { ok: true };
});

// File: prima l'anteprima (chi entra, chi è saltato e perché), poi la conferma con lo stesso file.
rotta('POST', '/api/org/:slug/liste/:lid/importa', 'scrive', async ({ env, db, org, p, file, url }) => {
  const l = await lista(db, org, p.lid);
  if (l.fonte !== 'file' && l.fonte !== 'mano') throw new Errore(`Questa lista si aggiorna da ${NOMI_FONTE[l.fonte]}.`, 409);
  const { contatti, saltati } = contattiDaRighe(await righeDaFile(file.nome, file.byte));
  if (url.searchParams.get('anteprima') === '1') return { contatti: contatti.slice(0, 200), totale: contatti.length, saltati: saltati.slice(0, 200),
    attivi: contatti.filter(c => c.stato === 'attivo').length, in_attesa: contatti.filter(c => c.stato === 'in_attesa').length };
  return { aggiunti: await aggiungi(env, db, org, l, contatti), saltati: saltati.length };
}, { file: true });

// Rileggere una fonte esterna: chi è nuovo entra, chi ha tolto il consenso (o non c'è più) si disiscrive, chi si era disiscritto non rientra.
async function rileggi(env, db, org, l) {
  let nuovi;
  try {
    if (l.fonte === 'sheets') nuovi = contattiDaCsv(await leggiFoglio(env, db, org.id, l.config.conto, l.config.link)).contatti;
    else {
      const c = await db.prepare('SELECT * FROM collegamenti WHERE id = ? AND org_id = ?').bind(l.config.collegamento_id, org.id).first();
      if (!c) throw new Errore("Il collegamento all'app non c'è più: rifallo in Impostazioni.", 409);
      const percorso = l.fonte === 'jazzasso' ? `/api/v1/rubrica?consenso=${l.config.consenso}` : '/api/v1/contatti?consenso=newsletter';
      const r = await chiamaApp(env, org.id, c, percorso);
      if (r.status === 404) throw new Errore(`${NOMI_FONTE[l.fonte]} non dà ancora i contatti a JazzSocial: serve una versione più nuova.`, 409);
      if (r.status === 401 || r.status === 403) throw new Errore(`${NOMI_FONTE[l.fonte]} rifiuta la chiave: creane una con l'uso «rubrica».`, 409);
      if (!r.ok) throw new Errore(`${NOMI_FONTE[l.fonte]} ha risposto con un errore (${r.status}).`, 502);
      nuovi = daRubrica(await r.json(), l.config.consenso, { fonte: NOMI_FONTE[l.fonte], oggi: oggiRoma() });
    }
  } catch (e) {
    await db.prepare("UPDATE liste SET letta = datetime('now'), esito = ? WHERE id = ?").bind(String(e.message).slice(0, 300), l.id).run();
    throw e;
  }
  const attuali = (await db.prepare('SELECT email, stato FROM contatti WHERE lista_id = ?').bind(l.id).all()).results;
  const d = differenze(attuali, nuovi);
  const esito = { aggiunti: await aggiungi(env, db, org, l, d.aggiungi), disiscritti: await disiscrivi(env, db, l, d.disiscrivi) };
  await db.prepare("UPDATE liste SET letta = datetime('now'), esito = 'ok' WHERE id = ?").bind(l.id).run();
  return esito;
}
rotta('POST', '/api/org/:slug/liste/:lid/rileggi', 'scrive', async ({ env, db, org, p, utente }) => {
  const l = await lista(db, org, p.lid);
  if (!['jazzasso', 'jazzdonor', 'sheets'].includes(l.fonte)) throw new Errore('Questa lista non ha una fonte da rileggere.', 409);
  if (l.fonte === 'sheets' && utente.ruolo !== 'admin') throw new Errore("Le liste da Google Sheets le rilegge l'amministratore.", 403);
  return rileggi(env, db, org, l);
});

// Ogni 5 minuti: le fonti esterne una volta al giorno; da listmonk chi si è disiscritto dal link in fondo alla newsletter.
export async function giroListe(env) {
  const db = env.DB, { results } = await db.prepare('SELECT l.*, o.id AS oid, o.slug, o.nome AS ente, o.opzioni FROM liste l JOIN organizzazioni o ON o.id = l.org_id').all();
  for (const r of results.map(leggi)) {
    const org = { id: r.oid, slug: r.slug, nome: r.ente, opzioni: r.opzioni };
    try {
      if (['jazzasso', 'jazzdonor', 'sheets'].includes(r.fonte) && (!r.letta || Date.parse(r.letta + 'Z') < Date.now() - 864e5)) await rileggi(env, db, org, r).catch(() => {});
      if (!r.listmonk_id) continue;
      const via = (await listmonk(env, 'GET', `/subscribers?list_id=${r.listmonk_id}&subscription_status=unsubscribed&per_page=all`)).data.results || [];
      for (const s of via) await db.prepare("UPDATE contatti SET stato = 'disiscritto', aggiornato = datetime('now') WHERE lista_id = ? AND email = ? AND stato != 'disiscritto'").bind(r.id, s.email.toLowerCase()).run();
    } catch (e) { console.error('lista', r.id, e.message); }
  }
}

// --- Modulo d'iscrizione: pagina pubblica per le liste con fonte "modulo". La persona conferma dall'email di listmonk. ---
const modulo = async (db, lid) => {
  const l = await db.prepare("SELECT l.id, l.nome, l.org_id, l.listmonk_id, l.config, o.nome AS ente, o.slug, o.sito FROM liste l JOIN organizzazioni o ON o.id = l.org_id WHERE l.id = ? AND l.fonte = 'modulo'").bind(id(lid)).first();
  if (!l) throw new Errore('Modulo non trovato.', 404);
  return leggi(l);
};
const esc = s => String(s ?? '').replace(/[&<>"']/g, x => `&#${x.charCodeAt(0)};`);
export async function paginaModulo(env, url) {
  const l = await modulo(env.DB, url.pathname.split('/')[2]);
  const pagina = `<!doctype html><html lang="it"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Iscriviti: ${esc(l.ente)}</title>
<style>body{font:16px/1.5 system-ui,sans-serif;max-width:28rem;margin:3rem auto;padding:0 1rem;color:#1c1b19}label{display:block;margin:.8rem 0 .2rem}input[type=email],input[type=text]{width:100%;padding:.55rem;border:1px solid #c9c4bb;border-radius:6px;font:inherit}button{margin-top:1rem;padding:.6rem 1rem;border:0;border-radius:6px;background:#1c1b19;color:#fff;font:inherit}small{color:#6b665e}</style>
<h1>${esc(l.nome)}</h1><p>La newsletter di ${esc(l.ente)}.</p>
<form id="f"><label for="e">Email</label><input id="e" type="email" required autocomplete="email"><label for="n">Nome (facoltativo)</label><input id="n" type="text" autocomplete="name">
<label><input id="c" type="checkbox" required> Voglio ricevere la newsletter di ${esc(l.ente)}. Posso disiscrivermi quando voglio dal link in fondo a ogni email.</label>
<button>Iscrivimi</button></form><p id="r" role="status"></p><small>Ti mandiamo un'email per confermare: finché non confermi, non ricevi nulla.</small>
<script>f.onsubmit=async ev=>{ev.preventDefault();const x=await fetch(location.pathname.replace('/iscriviti/','/api/iscriviti/'),{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email:e.value,nome:n.value,consenso:c.checked})}).then(r=>r.json()).catch(()=>({errore:'Non riesco a inviare: riprova.'}));r.textContent=x.errore||'Fatto: controlla la posta e conferma l\\'iscrizione.';if(!x.errore)f.remove();}</script></html>`;
  return new Response(pagina, { headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'none'" } });
}
// Pubblico: al massimo 5 iscrizioni l'ora dallo stesso indirizzo, per non far partire email di conferma a raffica.
rotta('POST', '/api/iscriviti/:lid', 'pubblico', async ({ env, db, p, corpo, req }) => {
  const l = await modulo(db, p.lid), email = String(corpo.email || '').trim().toLowerCase();
  if (!emailValida(email) || email.length > 200) throw new Errore('Email non valida.');
  if (corpo.consenso !== true) throw new Errore('Serve la spunta sul consenso.');
  const ip = 'iscriviti:' + (req.headers.get('x-jazz-ip') || ''), ora = Date.now();
  if ((await db.prepare('SELECT count(*) AS n FROM tentativi WHERE chiave = ? AND quando > ?').bind(ip, ora - 36e5).first()).n >= 5) throw new Errore('Troppe iscrizioni da qui: riprova tra un\'ora.', 429);
  await db.prepare('INSERT INTO tentativi (chiave, quando) VALUES (?, ?)').bind(ip, ora).run();
  // Una richiesta di conferma al giorno per email: il modulo non diventa un modo per riempire la casella di qualcun altro. La risposta è la stessa, per non dire chi è già iscritto.
  const perEmail = 'iscriviti-email:' + l.id + ':' + email;
  await db.prepare("DELETE FROM tentativi WHERE quando < ? AND chiave LIKE 'iscriviti%'").bind(ora - 864e5).run();
  if ((await db.prepare('SELECT 1 FROM tentativi WHERE chiave = ?').bind(perEmail).first())) return json({ ok: true });
  await db.prepare('INSERT INTO tentativi (chiave, quando) VALUES (?, ?)').bind(perEmail, ora).run();
  const org = { id: l.org_id, slug: l.slug, nome: l.ente };
  await aggiungi(env, db, org, l, [{ email, nome: testo(corpo.nome, 'nome', { max: 200 }), consenso_data: oggiRoma(), consenso_fonte: "Modulo d'iscrizione online", stato: 'in_attesa' }]);
  if (!l.listmonk_id && env.LISTMONK_URL) await assicuraLista(env, db, org, l);
  return json({ ok: true });
});
