// Prova delle API dall'inizio alla fine, con un Postiz, un listmonk e un JazzAsso finti (dati finti, niente rete).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import http from 'node:http';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const cartella = fs.mkdtempSync(path.join(os.tmpdir(), 'jazzsocial-'));
process.env.DATI = cartella;
const { creaEnv, servi } = await import('./node.mjs');
const { giroEsiti } = await import('./rotte/piano.js');
const { giroListe } = await import('./rotte/contatti.js');

// --- Servizi finti: rispondono come le API vere usate da JazzSocial ---
const visto = { postiz: [], listmonk: [] };
const stato = { post: 'QUEUE', iscritti: new Map(), rubrica: null, dentro: null, guasto: false };
const leggiCorpo = req => new Promise(ok => { const p = []; req.on('data', d => p.push(d)); req.on('end', () => ok(Buffer.concat(p))); });
const rispondi = (res, s, j) => { res.writeHead(s, { 'content-type': 'application/json' }); res.end(JSON.stringify(j)); };
const servizio = f => new Promise(ok => { const s = http.createServer(async (req, res) => f(req, res, await leggiCorpo(req))); s.listen(0, '127.0.0.1', () => ok(s)); });
const porta = s => `http://127.0.0.1:${s.address().port}`;

let finti, app, base, cookie = '';
before(async () => {
  const postiz = await servizio((req, res, b) => {
    if (req.headers.authorization !== 'chiave-postiz-finta') return rispondi(res, 401, {});
    const u = req.url.replace('/api/public/v1', '');
    visto.postiz.push({ metodo: req.method, u, corpo: req.headers['content-type']?.startsWith('application/json') ? JSON.parse(b) : b.length });
    if (u === '/integrations') return rispondi(res, 200, [{ id: 'i-fb', identifier: 'facebook', disabled: false }, { id: 'i-ig', identifier: 'instagram', disabled: false }, { id: 'i-ig2', identifier: 'instagram-standalone', disabled: false }]);
    if (u === '/upload') return rispondi(res, 200, { id: 'img-1', path: 'http://postiz.example/img-1.png' });
    if (u === '/posts' && req.method === 'POST') return rispondi(res, 200, [{ postId: 'p-1', integration: 'i-fb' }]);
    if (u.startsWith('/posts?')) return rispondi(res, 200, { posts: [{ id: 'p-1', state: stato.post, releaseURL: 'https://facebook.example/p-1' }] });
    if (req.method === 'DELETE') return rispondi(res, 200, {});
    rispondi(res, 404, {});
  });
  const listmonk = await servizio((req, res, b) => {
    if (req.headers.authorization !== 'token jazzsocial:token-finto') return rispondi(res, 403, {});
    const u = req.url.replace('/api', ''), corpo = b.length ? JSON.parse(b) : null;
    visto.listmonk.push({ metodo: req.method, u, corpo });
    if (u === '/lists' && req.method === 'POST') return rispondi(res, 200, { data: { id: 7 } });
    if (u === '/subscribers' && req.method === 'POST') {
      if (stato.iscritti.has(corpo.email)) return rispondi(res, 409, { message: 'E-mail already exists.' });
      stato.iscritti.set(corpo.email, { id: stato.iscritti.size + 1, email: corpo.email }); return rispondi(res, 200, { data: {} });
    }
    if (u.startsWith('/subscribers?per_page=1')) { const e = decodeURIComponent(u).match(/'(.+)'/)[1]; return rispondi(res, 200, { data: { results: stato.iscritti.has(e) ? [stato.iscritti.get(e)] : [] } }); }
    if (stato.guasto) return rispondi(res, 500, {});
    if (stato.dentro && u === '/subscribers?list_id=7&per_page=all') return rispondi(res, 200, { data: { results: stato.dentro } });
    if (u.startsWith('/subscribers?list_id')) return rispondi(res, 200, { data: { results: [] } });
    if (u === '/campaigns' && req.method === 'POST') return rispondi(res, 200, { data: { id: 9 } });
    if (u === '/campaigns/9') return rispondi(res, 200, { data: { status: 'finished', sent: 2, to_send: 2, views: 1, clicks: 1 } });
    rispondi(res, 200, { data: true });
  });
  const asso = await servizio((req, res) => req.headers.authorization === 'Bearer chiave-asso-finta' ? rispondi(res, 200, stato.rubrica) : rispondi(res, 401, {}));
  finti = [postiz, listmonk, asso];
  const env = creaEnv({ SEGRETO: 'x'.repeat(40), CODICE_INSTALLAZIONE: 'codice-di-prova-123', POSTIZ_URL: porta(postiz), LISTMONK_URL: porta(listmonk), LISTMONK_TOKEN: 'token-finto' });
  app = servi(env); await new Promise(ok => app.listen(0, '127.0.0.1', ok));
  base = porta(app);
  Object.assign(globalThis, { envProva: env, assoUrl: porta(asso) });
});
after(() => { app?.close(); finti?.forEach(s => s.close()); try { fs.rmSync(cartella, { recursive: true, force: true }); } catch { /* Windows: il database resta aperto fino alla fine del processo */ } });

async function api(metodo, percorso, corpo, file) {
  const r = await fetch(base + percorso, { method: metodo, redirect: 'manual', headers: { cookie, ...(file ? { 'x-jazz-file': encodeURIComponent(file), 'content-type': 'application/octet-stream' } : corpo && { 'content-type': 'application/json' }) },
    ...(corpo && { body: file ? corpo : JSON.stringify(corpo) }) });
  const c = r.headers.get('set-cookie'); if (c) cookie = c.split(';')[0];
  const t = await r.text();
  return { stato: r.status, j: t && r.headers.get('content-type')?.includes('json') ? JSON.parse(t) : t, r };
}
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const domani = new Date(Date.now() + 864e5).toISOString().slice(0, 10) + 'T10:00';

test('JazzSocial dall\'inizio alla fine, con servizi finti', async t => {
  await t.test('sicurezza: da fuori il primo account chiede il codice, anche con intestazioni finte', async () => {
    const primo = h => fetch(base + '/api/auth/primo', { method: 'POST', headers: { 'content-type': 'application/json', ...h }, body: JSON.stringify({ nome: 'X', email: 'x@example.com', password: 'una-password-lunga' }) });
    assert.equal((await primo({ 'x-forwarded-for': '203.0.113.9' })).status, 403, 'dietro un proxy serve il codice');
    const sbagliato = await fetch(base + '/api/auth/primo', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: JSON.stringify({ nome: 'X', email: 'x@example.com', password: 'una-password-lunga', codice: 'x'.repeat(40) }) });
    assert.equal(sbagliato.status, 403, 'SEGRETO non vale come codice di installazione');
    assert.equal((await primo({ 'x-forwarded-for': '203.0.113.9', 'x-jazz-locale': '1', host: 'localhost' })).status, 403, 'le intestazioni interne mandate dal client non contano');
    assert.equal((await primo({ origin: 'https://sito-cattivo.example' })).status, 403, 'una richiesta da un altro sito non passa');
    // Su una connessione sua (agent: false), a pezzi senza content-length: così non tocca le connessioni riusate dagli altri test.
    // Rifiutato vuol dire 413, oppure connessione chiusa da Node mentre il client manda ancora: in tutti e due i casi il server non tiene il corpo e resta acceso.
    const stato = await new Promise(ok => {
      const r = http.request(base + '/api/auth/entra', { method: 'POST', agent: false, headers: { 'content-type': 'application/json' } }, res => { res.resume(); ok(res.statusCode); });
      r.on('error', e => ok(e.code));
      for (let i = 0; i < 30; i++) r.write('x'.repeat(100_000));
      r.end();
    });
    assert.ok([413, 'ECONNRESET', 'EPIPE'].includes(stato), `un corpo enorme a pezzi si ferma al limite (${stato})`);
    assert.equal((await fetch(base + '/api/auth/io')).status, 200, 'e il server resta acceso');
  });
  let o, S;
  await t.test('primo account ed ente', async () => {
    assert.equal((await api('POST', '/api/auth/primo', { nome: 'Persona Finta', email: 'admin@example.com', password: 'una-password-lunga' })).stato, 200);
    o = (await api('POST', '/api/org', { nome: 'Associazione Finta APS' })).j;
    S = `/api/org/${o.slug}`;
    assert.equal(o.slug, 'associazione-finta-aps');
  });

  let img;
  await t.test('galleria: carica, rinomina, solo immagini vere', async () => {
    img = (await api('POST', `${S}/documenti?ambito=immagine`, PNG, 'foto.png')).j;
    assert.equal(img.mime, 'image/png');
    await api('PUT', `${S}/documenti/${img.id}/nome`, { nome: 'Locandina teatro' });
    assert.equal((await api('GET', `${S}/documenti?ambito=immagine`)).j[0].nome, 'Locandina teatro.png');
    assert.equal((await api('POST', `${S}/documenti?ambito=immagine`, new TextEncoder().encode('non sono una foto'), 'finta.png')).stato, 415);
  });

  await t.test('stile e firme', async () => {
    assert.equal((await api('PUT', `${S}/stile`, { pronto: 'caldo' })).j.stile.pronto, 'caldo');
    await api('POST', `${S}/firme`, { nome: 'Direttivo', testo: 'Il direttivo', predefinita: true });
    await api('POST', `${S}/firme`, { nome: 'Segreteria', testo: 'La segreteria', predefinita: true });
    const f = (await api('GET', `${S}/firme`)).j;
    assert.deepEqual(f.map(x => [x.nome, x.predefinita]), [['Segreteria', 1], ['Direttivo', 0]]);
  });

  let post;
  await t.test('post: dagli stati a Postiz, con immagine e link con UTM', async () => {
    assert.equal((await api('PUT', `${S}/connettori/postiz`, { chiave: 'sbagliata' })).stato, 409);
    assert.equal((await api('PUT', `${S}/connettori/postiz`, { chiave: 'chiave-postiz-finta' })).stato, 200);
    const altro = (await api('POST', '/api/org', { nome: 'Altro Ente Finto' })).j;
    const doppia = await api('PUT', `/api/org/${altro.slug}/connettori/postiz`, { chiave: 'chiave-postiz-finta' });
    assert.equal(doppia.stato, 409); assert.match(doppia.j.errore, /altro ente/);
    assert.equal((await api('PUT', `${S}/connettori/postiz`, { chiave: 'chiave-postiz-finta' })).stato, 200, 'lo stesso ente può salvarla di nuovo');
    post = (await api('POST', `${S}/contenuti`, { titolo: 'Corso di teatro', testo: 'Al via il corso di teatro.', canali: ['facebook'], quando: domani, link: 'https://ente.example/teatro', immagini: [img.id], campagna: 'Teatro 2027' })).j;
    assert.equal(post.stato, 'idea');
    assert.equal((await api('POST', `${S}/contenuti/${post.id}/stato`, { stato: 'programmato' })).stato, 409, 'senza approvazione non si programma');
    await api('POST', `${S}/contenuti/${post.id}/stato`, { stato: 'approvare' });
    const p = await api('POST', `${S}/contenuti/${post.id}/stato`, { stato: 'programmato' });
    assert.equal(p.j.stato, 'programmato');
    const inviato = visto.postiz.find(x => x.u === '/posts' && x.metodo === 'POST').corpo;
    assert.equal(inviato.type, 'schedule');
    assert.deepEqual(inviato.posts[0].value[0].image, [{ id: 'img-1', path: 'http://postiz.example/img-1.png' }]);
    assert.match(inviato.posts[0].value[0].content, /\/l\/[0-9a-f]{16}/);
    assert.equal((await api('PUT', `${S}/contenuti/${post.id}`, { titolo: 'Altro' })).stato, 409, 'programmato non si cambia');
  });

  await t.test('link breve: conta il clic e porta alla pagina con UTM', async () => {
    const codice = (await api('GET', `${S}/risultati`)).j.campagne[0].link[0].codice;
    const r = await api('GET', `/l/${codice}`);
    assert.equal(r.stato, 302);
    assert.equal(r.r.headers.get('location'), 'https://ente.example/teatro?utm_source=facebook&utm_medium=social&utm_campaign=teatro-2027');
    const c = (await api('GET', `${S}/risultati`)).j.campagne[0];
    assert.deepEqual([c.campagna, c.clic, c.canali.facebook], ['teatro-2027', 1, 1]);
  });

  await t.test('esito da Postiz: pubblicato e avviso al responsabile', async () => {
    await giroEsiti(globalThis.envProva);
    assert.equal((await api('GET', `${S}/contenuti/${post.id}`)).j.stato, 'programmato');
    stato.post = 'PUBLISHED';
    await giroEsiti(globalThis.envProva);
    const c = (await api('GET', `${S}/contenuti/${post.id}`)).j;
    assert.equal(c.stato, 'pubblicato'); assert.deepEqual(c.esito.link, ['https://facebook.example/p-1']);
    assert.match((await api('GET', `${S}/avvisi`)).j[0].testo, /è uscito/);
  });

  await t.test('Instagram senza immagine non parte, e riportare in bozza ritira da Postiz', async () => {
    const c = (await api('POST', `${S}/contenuti`, { titolo: 'Senza foto', testo: 'Ciao', canali: ['instagram'], quando: domani })).j;
    await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'approvare' });
    const r = await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'programmato' });
    assert.equal(r.stato, 422); assert.match(r.j.errore, /immagine/);
  });

  await t.test('più account Instagram: senza scelta non parte, con la scelta va su ognuno', async () => {
    const c = (await api('POST', `${S}/contenuti`, { titolo: 'Due profili', testo: 'Ciao', canali: ['facebook', 'instagram'], quando: domani, immagini: [img.id] })).j;
    await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'approvare' });
    const r = await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'programmato' });
    assert.equal(r.stato, 409); assert.match(r.j.errore, /più account Instagram/);
    await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'bozza' });
    assert.deepEqual((await api('PUT', `${S}/contenuti/${c.id}`, { account: ['i-ig', 'i-ig2'] })).j.account, ['i-ig', 'i-ig2']);
    await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'approvare' });
    visto.postiz.length = 0;
    assert.equal((await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'programmato' })).stato, 200);
    const inviato = visto.postiz.find(x => x.u === '/posts' && x.metodo === 'POST').corpo;
    assert.deepEqual(inviato.posts.map(p => [p.integration.id, p.settings.__type]), [['i-fb', 'facebook'], ['i-ig', 'instagram'], ['i-ig2', 'instagram-standalone']]);
  });

  let lista;
  await t.test('contatti a mano e da file: consenso con data e fonte, altrimenti in attesa', async () => {
    lista = (await api('POST', `${S}/liste`, { nome: 'Amici', fonte: 'mano' })).j;
    await api('POST', `${S}/liste/${lista.id}/contatti`, { email: 'Mario@Example.com', nome: 'Mario Finto', consenso_data: '2026-11-02', consenso_fonte: 'modulo cartaceo' });
    await api('POST', `${S}/liste/${lista.id}/contatti`, { email: 'anna@example.com' });
    assert.equal((await api('POST', `${S}/liste/${lista.id}/contatti`, { email: 'anna@example.com' })).stato, 409);
    const csv = new TextEncoder().encode('email;nome;consenso dato il;fonte\nluca@example.com;Luca;2026-10-01;festa\nsbagliata;X;;\n');
    const a = (await api('POST', `${S}/liste/${lista.id}/importa?anteprima=1`, csv, 'contatti.csv')).j;
    assert.deepEqual([a.totale, a.attivi, a.saltati.length], [1, 1, 1]);
    assert.equal((await api('POST', `${S}/liste/${lista.id}/importa`, csv, 'contatti.csv')).j.aggiunti, 1);
    const k = (await api('GET', `${S}/liste/${lista.id}/contatti`)).j;
    assert.deepEqual(k.map(x => [x.email, x.stato]), [['luca@example.com', 'attivo'], ['mario@example.com', 'attivo'], ['anna@example.com', 'in_attesa']]);
  });

  await t.test('newsletter: lista in listmonk con doppio opt-in, campagna con firma', async () => {
    const f = (await api('GET', `${S}/firme`)).j[0];
    const n = (await api('POST', `${S}/contenuti`, { tipo: 'newsletter', titolo: 'Notizie di gennaio', oggetto: 'Le notizie {{{ .X }}}', testo: 'Ciao a tutti {{{ .X }}}.', lista_id: lista.id, firma_id: f.id, quando: domani })).j;
    await api('POST', `${S}/contenuti/${n.id}/stato`, { stato: 'approvare' });
    assert.equal((await api('POST', `${S}/contenuti/${n.id}/stato`, { stato: 'programmato' })).j.stato, 'programmato');
    assert.equal(visto.listmonk.find(x => x.u === '/lists').corpo.optin, 'double');
    const iscr = visto.listmonk.filter(x => x.u === '/subscribers' && x.metodo === 'POST').map(x => [x.corpo.email, x.corpo.preconfirm_subscriptions]);
    assert.deepEqual(iscr.sort(), [['anna@example.com', false], ['luca@example.com', true], ['mario@example.com', true]]);
    const camp = visto.listmonk.find(x => x.u === '/campaigns').corpo;
    assert.match(camp.body, /La segreteria/); assert.match(camp.subject, /^Le notizie /);
    assert.ok(!camp.subject.includes('{{') && !camp.body.includes('{{'), 'le graffe dell\'ente non diventano comandi del modello');
    assert.equal(visto.listmonk.find(x => x.u === '/campaigns/9/status').corpo.status, 'scheduled');
    await giroEsiti(globalThis.envProva);
    const r = (await api('GET', `${S}/risultati`)).j.newsletter[0];
    assert.deepEqual([r.stato, r.inviate, r.aperture, r.clic], ['pubblicato', 2, 1, 1]);
  });

  await t.test('disiscritto: tolto anche da listmonk', async () => {
    const k = (await api('GET', `${S}/liste/${lista.id}/contatti`)).j.find(x => x.email === 'mario@example.com');
    await api('POST', `${S}/liste/${lista.id}/contatti/${k.id}/disiscrivi`, {});
    assert.deepEqual(visto.listmonk.at(-1).corpo, { ids: [stato.iscritti.get('mario@example.com').id], action: 'unsubscribe', target_list_ids: [7] });
  });

  await t.test('rubrica di JazzAsso: entra solo chi ha il consenso, chi lo revoca esce', async () => {
    stato.rubrica = { versione: 1, persone: [
      { id: 1, nome: 'Socio', cognome: 'Uno', email: 'uno@example.com', consensi: { newsletter: true } },
      { id: 2, nome: 'Socio', cognome: 'Due', email: 'due@example.com', consensi: { newsletter: false } }] };
    const col = (await api('POST', `${S}/collegamenti`, { nome: 'JazzAsso', url: globalThis.assoUrl, chiave: 'chiave-asso-finta' })).j;
    const l = (await api('POST', `${S}/liste`, { nome: 'Soci', fonte: 'jazzasso', collegamento_id: col.id })).j;
    assert.deepEqual((await api('GET', `${S}/liste/${l.id}/contatti`)).j.map(x => [x.email, x.stato]), [['uno@example.com', 'attivo']]);
    stato.rubrica.persone[0].consensi.newsletter = false;
    assert.deepEqual((await api('POST', `${S}/liste/${l.id}/rileggi`, {})).j, { aggiunti: 0, disiscritti: 1 });
    stato.rubrica.persone[0].consensi.newsletter = true;
    await api('POST', `${S}/liste/${l.id}/rileggi`, {});
    assert.equal((await api('GET', `${S}/liste/${l.id}/contatti`)).j[0].stato, 'disiscritto', 'chi si è disiscritto non rientra da solo');
    await giroListe(globalThis.envProva);
  });

  await t.test('modulo d\'iscrizione pubblico: in attesa di conferma, con limite', async () => {
    const l = (await api('POST', `${S}/liste`, { nome: 'Dal sito', fonte: 'modulo' })).j;
    const salvo = cookie; cookie = '';
    assert.match((await api('GET', `/iscriviti/${l.id}`)).j, /Iscrivimi/);
    assert.equal((await api('POST', `/api/iscriviti/${l.id}`, { email: 'nuova@example.com', consenso: false })).stato, 400);
    assert.equal((await api('POST', `/api/iscriviti/${l.id}`, { email: 'nuova@example.com', consenso: true })).stato, 200);
    for (let i = 0; i < 4; i++) await api('POST', `/api/iscriviti/${l.id}`, { email: `n${i}@example.com`, consenso: true });
    assert.equal((await api('POST', `/api/iscriviti/${l.id}`, { email: 'troppe@example.com', consenso: true })).stato, 429);
    assert.equal((await api('GET', `${S}/liste`)).stato, 401);
    cookie = salvo;
    const k = (await api('GET', `${S}/liste/${l.id}/contatti`)).j;
    assert.equal(k.length, 5); assert.ok(k.every(x => x.stato === 'in_attesa' && x.consenso_fonte));
  });

  await t.test('generatore di link con UTM e cerca', async () => {
    const l = (await api('POST', `${S}/link`, { url: 'https://ente.example/festa', campagna: 'Festa d\'estate', canali: ['newsletter', 'instagram'] })).j;
    assert.deepEqual(l.map(x => x.sorgente), ['newsletter', 'instagram']);
    assert.ok(l.every(x => x.breve.includes('/l/')));
    const c = (await api('GET', '/api/cerca?q=teatro')).j;
    assert.ok(c.some(x => x.gruppo === 'Post' && x.nome === 'Corso di teatro'));
  });
  await t.test('approvazione a quattro occhi: chi manda in approvazione non approva, se c\'è un collega', async () => {
    const org = (await api('GET', '/api/org')).j.find(o => S.endsWith(o.slug));
    const link = (await api('POST', '/api/inviti', { email: 'collega@ente.example', ruolo: 'membro', org: [org.id] })).j.link;
    const admin = cookie; cookie = '';
    assert.equal((await api('POST', '/api/auth/invito', { token: new URL(link).searchParams.get('t'), nome: 'Collega', password: 'password-lunga-123' })).stato, 200);
    const c = (await api('POST', `${S}/contenuti`, { titolo: 'Quattro occhi', testo: 'Ciao', canali: ['facebook'], quando: domani })).j;
    await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'approvare' });
    assert.equal((await api('GET', `${S}/contenuti/${c.id}`)).j.approva_altri, true);
    const r = await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'programmato' });
    assert.equal(r.stato, 403); assert.match(r.j.errore, /un'altra persona/);
    assert.equal((await api('POST', `${S}/contenuti/${c.id}/ora`, {})).stato, 403, 'nemmeno pubblicando subito');
    assert.equal((await api('POST', `${S}/liste`, { nome: 'Foglio', fonte: 'sheets', conto: 'x', link: 'https://docs.google.com/x' })).stato, 403, 'un membro non legge fogli Google con l\'account dell\'ente');
    cookie = admin;
    const ok = await api('POST', `${S}/contenuti/${c.id}/stato`, { stato: 'programmato' });
    assert.equal(ok.stato, 200);
    const letto = (await api('GET', `${S}/contenuti/${c.id}`)).j;
    assert.deepEqual([letto.mandato_nome, letto.approva_altri], ['Collega', false]);
    assert.ok(letto.approvato_nome && letto.approvato_nome !== 'Collega');
    const tutti = (await api('GET', `${S}/contenuti`)).j;
    assert.ok(tutti.every(x => typeof x.blocchi === 'number'));

    // Chi cambia il testo di un post da approvare ne diventa l'autore: non può approvarlo lui.
    const d = (await api('POST', `${S}/contenuti`, { titolo: 'Cambiato in approvazione', testo: 'Testo dell\'admin', canali: ['facebook'], quando: domani })).j;
    await api('POST', `${S}/contenuti/${d.id}/stato`, { stato: 'approvare' });
    const admin2 = cookie; cookie = '';
    await api('POST', '/api/auth/entra', { email: 'collega@ente.example', password: 'password-lunga-123' });
    assert.equal((await api('PUT', `${S}/contenuti/${d.id}`, { testo: 'Testo cambiato dal collega' })).stato, 200);
    assert.equal((await api('POST', `${S}/contenuti/${d.id}/stato`, { stato: 'programmato' })).stato, 403, 'ha cambiato il testo: non lo approva lui');
    // Cambiare password: serve quella attuale, poi si entra con la nuova.
    assert.equal((await api('PUT', '/api/io/password', { attuale: 'sbagliata-davvero', nuova: 'nuova-password-lunga' })).stato, 403);
    assert.equal((await api('PUT', '/api/io/password', { attuale: 'password-lunga-123', nuova: 'nuova-password-lunga' })).stato, 200);
    cookie = '';
    assert.equal((await api('POST', '/api/auth/entra', { email: 'collega@ente.example', password: 'password-lunga-123' })).stato, 401);
    assert.equal((await api('POST', '/api/auth/entra', { email: 'collega@ente.example', password: 'nuova-password-lunga' })).stato, 200);
    cookie = admin2;
    assert.equal((await api('POST', `${S}/contenuti/${d.id}/stato`, { stato: 'programmato' })).stato, 200, 'lo approva l\'altra persona');
  });

  await t.test('inviti: si vedono e si revocano', async () => {
    const link = (await api('POST', '/api/inviti', { email: 'revocata@ente.example', ruolo: 'membro', org: [] })).j.link;
    const i = (await api('GET', '/api/inviti')).j;
    assert.deepEqual(i.map(x => x.email), ['revocata@ente.example']);
    assert.equal((await api('DELETE', `/api/inviti/${i[0].id}`)).stato, 200);
    const admin = cookie; cookie = '';
    assert.equal((await api('POST', '/api/auth/invito', { token: new URL(link).searchParams.get('t'), nome: 'X', password: 'password-lunga-123' })).stato, 410);
    cookie = admin;
  });

  await t.test('chi non è entrato è rifiutato prima di leggere il corpo; senza accesso il massimo è più basso', async () => {
    const admin = cookie; cookie = '';
    assert.equal((await api('POST', `${S}/contenuti`, { testo: 'x'.repeat(3_000_000) })).stato, 401);
    assert.equal((await api('POST', '/api/auth/entra', { email: 'x'.repeat(100_000) })).stato, 413);
    cookie = admin;
  });

  await t.test('cancellare un ente ritira prima invii e iscritti; un invito vecchio non apre l\'ente che ne prende il numero', async () => {
    const n = (await api('POST', `${S}/contenuti`, { tipo: 'newsletter', titolo: 'Da ritirare', oggetto: 'Ultima', testo: 'Ciao.', lista_id: lista.id, quando: domani })).j;
    const db = globalThis.envProva.DB.sqlite;
    db.prepare("UPDATE contenuti SET stato = 'programmato', esterno = '{\"listmonk\":9}' WHERE id = ?").run(n.id);
    for (const x of db.prepare('SELECT id FROM organizzazioni WHERE id > ?').all(o.id)) db.prepare('DELETE FROM organizzazioni WHERE id = ?').run(x.id); // così il numero dell'ente si libera
    const link = (await api('POST', '/api/inviti', { email: 'vecchia@ente.example', ruolo: 'membro', org: [o.id] })).j.link;
    db.exec("UPDATE inviti SET creato = datetime('now', '-1 day') WHERE usato IS NULL");
    stato.guasto = true; visto.postiz.length = 0;
    const no = await api('DELETE', S);
    assert.equal(no.stato, 502); assert.match(no.j.errore, /non cancellato/);
    assert.equal((await api('GET', S)).stato, 200, 'se listmonk non risponde l\'ente resta');
    stato.guasto = false; visto.listmonk.length = 0;
    stato.dentro = [{ id: 1, lists: [{ id: 7 }] }, { id: 2, lists: [{ id: 7 }, { id: 99 }] }, { id: 3, status: 'blocklisted', lists: [{ id: 7 }] }];
    assert.equal((await api('DELETE', S)).stato, 200);
    const tolti = visto.listmonk.filter(x => x.metodo === 'DELETE').map(x => x.u);
    assert.equal(tolti[0], '/campaigns/9'); assert.ok(tolti.includes('/lists/7'));
    assert.deepEqual([...new Set(tolti.filter(u => u.startsWith('/subscribers')))], ['/subscribers?id=1'], 'chi è anche in altre liste, o è bloccato, resta');
    assert.ok(visto.postiz.some(x => x.metodo === 'DELETE' && x.u === '/posts/p-1'), 'i post programmati escono da Postiz');
    const nuovo = (await api('POST', '/api/org', { nome: 'Ente Nuovo' })).j;
    assert.equal(nuovo.id, o.id, 'il numero si riusa');
    const admin = cookie; cookie = '';
    assert.equal((await api('POST', '/api/auth/invito', { token: new URL(link).searchParams.get('t'), nome: 'Vecchia', password: 'password-lunga-123' })).stato, 200);
    assert.deepEqual((await api('GET', '/api/org')).j, []);
    cookie = admin;
  });
});

test('logo SVG: riconosciuto anche con dichiarazione e commenti, e tanti commenti non rallentano', async () => {
  const { tipoLogo } = await import('./rotte/file.js'), t = s => tipoLogo(new TextEncoder().encode(s))?.[0];
  assert.equal(t('\uFEFF<?xml version="1.0"?>\n<!-- a --><!DOCTYPE svg>\n<!-- b -->\n<svg xmlns="x"/>'), 'svg');
  assert.equal(t('<!-- <svg> --><html>'), undefined);
  const inizio = performance.now();
  assert.equal(t('<!---->'.repeat(500) + '<p>'), undefined);
  assert.ok(performance.now() - inizio < 1000);
});
