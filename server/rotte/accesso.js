// Accesso, utenti, inviti, organizzazioni e chiavi per le altre app: come in JazzAsso (worker/rotte/asso.js), senza i dati delle associazioni.
import { Errore, json, testo, scelta, id, rotta } from '../http.js';
import * as auth from '../auth.js';
import { ritiraTutto } from './piano.js';
import { togliDaListmonk } from './contatti.js';

// Il primo account, fuori da questo computer, chiede il codice di installazione: chi trova il sito appena pubblicato non diventa amministratore.
// È un codice a parte, non SEGRETO: la chiave che cifra i connettori non passa mai dal browser.
// "Questo computer" = connessione da 127.0.0.1 senza proxy (lo dice node.mjs, non il client) e indirizzo localhost (contro il DNS rebinding).
const locale = (url, req) => req.headers.get('x-jazz-locale') === '1' && ['localhost', '127.0.0.1', '[::1]'].includes(url.hostname);
rotta('GET', '/api/auth/io', 'pubblico', async ({ db, utente, url, req }) => {
  const { n } = await db.prepare('SELECT count(*) AS n FROM utenti').first();
  return { utente, primo: n === 0, ...(n === 0 && !locale(url, req) && { codice: true }) };
});
const entra = async (ctx, utenteId, resta) => {
  const s = await auth.nuovaSessione(ctx.db, utenteId, resta);
  return json({ ok: true }, 200, { 'set-cookie': auth.cookie(s.token, s.maxAge, ctx.url.protocol === 'https:') });
};
rotta('POST', '/api/auth/primo', 'pubblico', async ctx => {
  if (!locale(ctx.url, ctx.req)) {
    if (!ctx.env.CODICE_INSTALLAZIONE || ctx.env.CODICE_INSTALLAZIONE.length < 16) throw new Errore('Prima imposta CODICE_INSTALLAZIONE nel file .env, almeno 16 caratteri (vedi README).', 503);
    if (!await auth.uguali(ctx.corpo.codice, ctx.env.CODICE_INSTALLAZIONE)) throw new Errore('Codice di installazione sbagliato: è la riga CODICE_INSTALLAZIONE del file .env.', 403);
  }
  return entra(ctx, await auth.primoUtente(ctx.db, ctx.corpo), true);
});
rotta('POST', '/api/auth/entra', 'pubblico', async ctx => entra(ctx, await auth.accedi(ctx.db, ctx.corpo.email, ctx.corpo.password, ctx.req.headers.get('x-jazz-ip') || ''), !!ctx.corpo.resta));
rotta('POST', '/api/auth/invito', 'pubblico', async ctx => entra(ctx, await auth.accettaInvito(ctx.db, ctx.corpo), false));
// Cambiare password: serve quella attuale; le altre sessioni (altri computer) si chiudono, questa resta.
rotta('PUT', '/api/io/password', 'utente', async ({ db, utente, corpo, req }) => {
  const u = await db.prepare('SELECT hash FROM utenti WHERE id = ?').bind(utente.id).first();
  if (!await auth.verificaPassword(String(corpo.attuale || ''), u.hash)) throw new Errore('La password attuale non è giusta.', 403);
  auth.controllaPassword(corpo.nuova);
  const questa = await auth.sha(auth.leggiCookie(req) || '');
  await db.batch([db.prepare('UPDATE utenti SET hash = ? WHERE id = ?').bind(await auth.hashPassword(corpo.nuova), utente.id),
    db.prepare('DELETE FROM sessioni WHERE utente_id = ? AND hash != ?').bind(utente.id, questa)]);
  return { ok: true };
});
rotta('POST', '/api/auth/esci', 'pubblico', async ctx => {
  const t = auth.leggiCookie(ctx.req);
  if (t) await ctx.db.prepare('DELETE FROM sessioni WHERE hash = ?').bind(await auth.sha(t)).run();
  return json({ ok: true }, 200, { 'set-cookie': auth.cookie('', 0, ctx.url.protocol === 'https:') });
});

// Utenti e inviti: solo l'amministratore. L'elenco breve (nome) serve a tutti per scegliere il responsabile di un post.
rotta('GET', '/api/utenti', 'admin', async ({ db }) => {
  const { results } = await db.prepare(`SELECT u.id, u.email, u.nome, u.ruolo, u.attivo, u.ultimo_accesso,
    (SELECT json_group_array(org_id) FROM utenti_org WHERE utente_id = u.id) AS org FROM utenti u ORDER BY u.nome`).all();
  return results.map(u => ({ ...u, org: JSON.parse(u.org) }));
});
rotta('GET', '/api/org/:slug/persone-app', 'org', async ({ db, org }) => (await db.prepare(`SELECT u.id, u.nome FROM utenti u WHERE u.attivo = 1
  AND (u.ruolo = 'admin' OR u.id IN (SELECT utente_id FROM utenti_org WHERE org_id = ?)) AND u.ruolo != 'lettore' ORDER BY u.nome`).bind(org.id).all()).results);
rotta('POST', '/api/inviti', 'admin', async ({ db, corpo, url }) => ({ link: `${url.origin}/invito?t=${await auth.creaInvito(db, corpo)}` }));
// Inviti non ancora usati: si vedono e si revocano (il link smette di funzionare).
rotta('GET', '/api/inviti', 'admin', async ({ db }) => (await db.prepare('SELECT id, email, ruolo, scade FROM inviti WHERE usato IS NULL AND scade > ? ORDER BY scade DESC').bind(Date.now()).all()).results);
rotta('DELETE', '/api/inviti/:iid', 'admin', async ({ db, p }) => { await db.prepare('DELETE FROM inviti WHERE id = ? AND usato IS NULL').bind(id(p.iid)).run(); return { ok: true }; });
rotta('PUT', '/api/utenti/:uid', 'admin', async ({ db, corpo, p, utente }) => {
  const uid = id(p.uid);
  if (uid === utente.id && (corpo.ruolo !== 'admin' || !corpo.attivo)) throw new Errore('Non puoi togliere a te stesso il ruolo di amministratore.');
  await db.batch([
    db.prepare('UPDATE utenti SET ruolo = ?, attivo = ? WHERE id = ?').bind(scelta(corpo.ruolo, ['admin', 'membro', 'lettore'], 'Ruolo'), corpo.attivo ? 1 : 0, uid),
    db.prepare('DELETE FROM utenti_org WHERE utente_id = ?').bind(uid),
    ...(corpo.org || []).map(o => db.prepare('INSERT INTO utenti_org (utente_id, org_id) VALUES (?, ?)').bind(uid, id(o))),
    ...(corpo.attivo ? [] : [db.prepare('DELETE FROM sessioni WHERE utente_id = ?').bind(uid)])]);
  return { ok: true };
});

// Organizzazioni: nome e sito; lo stile e il modello AI stanno in opzioni.
const campiEnte = c => {
  const sito = testo(c.sito, 'sito', { max: 200 });
  if (sito && !/^https?:\/\/[^\s]+$/.test(sito)) throw new Errore('Il sito deve iniziare con https://');
  return { nome: testo(c.nome, 'nome', { obbligatorio: true }), sito };
};
export const pubblica = o => { if (!o) return o; const { opzioni, ...resto } = o; const op = JSON.parse(opzioni || '{}'); return { ...resto, stile: op.stile || null, ai_modello: op.ai_modello || 'auto', moduli: [] }; };
rotta('GET', '/api/org', 'utente', async ({ db, utente }) => {
  const { results } = utente.ruolo === 'admin'
    ? await db.prepare('SELECT * FROM organizzazioni ORDER BY nome').all()
    : await db.prepare('SELECT o.* FROM organizzazioni o JOIN utenti_org uo ON uo.org_id = o.id WHERE uo.utente_id = ? ORDER BY o.nome').bind(utente.id).all();
  return results.map(pubblica);
});
rotta('POST', '/api/org', 'admin', async ({ db, corpo }) => {
  const e = campiEnte(corpo);
  const base = e.nome.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'ente';
  let slug = base;
  for (let i = 2; await db.prepare('SELECT 1 FROM organizzazioni WHERE slug = ?').bind(slug).first(); i++) slug = `${base}-${i}`;
  return pubblica(await db.prepare('INSERT INTO organizzazioni (slug, nome, sito) VALUES (?, ?, ?) RETURNING *').bind(slug, e.nome, e.sito).first());
});
rotta('GET', '/api/org/:slug', 'org', async ({ org }) => pubblica(org));
rotta('PUT', '/api/org/:slug', 'scrive', async ({ db, org, corpo }) => {
  const e = campiEnte(corpo);
  return pubblica(await db.prepare('UPDATE organizzazioni SET nome = ?, sito = ? WHERE id = ? RETURNING *').bind(e.nome, e.sito, org.id).first());
});
rotta('DELETE', '/api/org/:slug', 'admin', async ({ env, db, org }) => {
  // Prima i servizi accanto: post e newsletter programmati, liste e iscritti. Se uno non risponde l'ente resta, così non parte niente a sua insaputa.
  try {
    await ritiraTutto(env, db, org);
    for (const l of (await db.prepare('SELECT id, listmonk_id FROM liste WHERE org_id = ?').bind(org.id).all()).results) await togliDaListmonk(env, db, l);
  } catch (e) { throw new Errore(`Ente non cancellato, perché alcuni invii o iscritti non si sono potuti ritirare: ${e.message} Riprova, oppure riporta in bozza i contenuti programmati e cancella le liste a mano.`, e.stato || 502); }
  const { results } = await db.prepare('SELECT chiave FROM documenti WHERE org_id = ?').bind(org.id).all();
  for (const d of results) await env.FILE.delete(d.chiave);
  if (org.logo) await env.FILE.delete(org.logo);
  await db.prepare('DELETE FROM organizzazioni WHERE id = ?').bind(org.id).run();
  return { ok: true };
});

// Chiavi per le altre app Jazz: si mostrano una volta sola, si salva l'impronta. JazzSocial dà solo la memoria.
export const AMBITI_CHIAVE = ['memoria'];
rotta('GET', '/api/org/:slug/chiavi', 'admin', async ({ db, org }) => (await db.prepare('SELECT id, nome, ambiti, creata, ultimo_uso FROM chiavi_app WHERE org_id = ? ORDER BY id').bind(org.id).all()).results.map(k => ({ ...k, ambiti: JSON.parse(k.ambiti) })));
rotta('POST', '/api/org/:slug/chiavi', 'admin', async ({ db, org, corpo }) => {
  const t = 'jazz_' + auth.token(), ambiti = [...new Set(Array.isArray(corpo.ambiti) ? corpo.ambiti : ['memoria'])].map(a => scelta(a, AMBITI_CHIAVE, 'Uso della chiave'));
  await db.prepare('INSERT INTO chiavi_app (org_id, nome, hash, ambiti) VALUES (?, ?, ?, ?)').bind(org.id, testo(corpo.nome, 'nome', { obbligatorio: true }), await auth.sha(t), JSON.stringify(ambiti)).run();
  return { chiave: t };
});
rotta('DELETE', '/api/org/:slug/chiavi/:kid', 'admin', async ({ db, org, p: { kid } }) => {
  await db.prepare('DELETE FROM chiavi_app WHERE id = ? AND org_id = ?').bind(id(kid), org.id).run();
  return { ok: true };
});

// Messaggi di Jazz: avvisi alla persona (menzioni, esiti, collegamenti da sistemare).
rotta('GET', '/api/org/:slug/avvisi', 'org', async ({ db, org, utente }) => (await db.prepare(`SELECT id, testo, a, letto, creato FROM avvisi
  WHERE org_id = ? AND (utente_id IS NULL OR utente_id = ?) ORDER BY creato DESC LIMIT 100`).bind(org.id, utente.id).all()).results);
rotta('POST', '/api/org/:slug/avvisi/letti', 'org', async ({ db, org, utente }) => {
  await db.prepare('UPDATE avvisi SET letto = 1 WHERE org_id = ? AND (utente_id IS NULL OR utente_id = ?)').bind(org.id, utente.id).run();
  return { ok: true };
});
export const avvisa = (db, orgId, utenteId, testo, a = null) =>
  db.prepare('INSERT INTO avvisi (org_id, utente_id, testo, a) VALUES (?, ?, ?, ?)').bind(orgId, utenteId ?? null, String(testo).slice(0, 500), a).run();
