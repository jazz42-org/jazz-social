// Limiti di accesso: accedi() sul database vero in memoria, con dati finti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apriDb, migra, servi } from './node.mjs';
import { accedi, primoUtente, rete } from './auth.js';

const PW = 'una-password-lunga', EMAIL = 'anna@esempio.it';
async function conAdmin() { const db = apriDb(':memory:'); migra(db); await primoUtente(db, { nome: 'Anna Finta', email: EMAIL, password: PW }); return db; }
const prova = (db, password, ip = '203.0.113.1', email = EMAIL) => accedi(db, email, password, ip).then(() => 200, e => e.stato);

test('accesso: le richieste arrivate insieme si contano tutte, e un accesso riuscito non lascia tentativi', async () => {
  const db = await conAdmin();
  for (let i = 0; i < 12; i++) assert.equal(await prova(db, PW), 200);
  assert.equal(db.sqlite.prepare('SELECT count(*) AS n FROM tentativi').get().n, 0);
  const esiti = await Promise.all(Array.from({ length: 25 }, () => prova(db, 'sbagliata')));
  assert.equal(esiti.filter(x => x === 401).length, 10);
  assert.equal(esiti.filter(x => x === 429).length, 15);
  assert.equal(await prova(db, PW, '198.51.100.7'), 200, 'da un altro indirizzo si entra');
});

test('https: basta che PUBBLICO nel .env inizi con https, anche se il proxy non lo dice', async () => {
  const hsts = async (PUBBLICO, h = {}) => {
    const s = servi({ PUBBLICO, ASSETS: { fetch: () => new Response('ok') } }); await new Promise(ok => s.listen(0, '127.0.0.1', ok));
    try { const r = await fetch(`http://127.0.0.1:${s.address().port}/`, { headers: { connection: 'close', ...h } }); await r.text(); return r.headers.get('strict-transport-security'); } finally { s.close(); }
  };
  assert.ok(await hsts('https://social.example'));
  assert.equal(await hsts('http://localhost:5200'), null);
  assert.ok(await hsts('http://localhost:5200', { 'x-forwarded-proto': 'https' }), 'il proxy che lo dice vale ancora');
});

test('accesso: gli IPv6 della stessa rete contano come uno, gli IPv4 restano distinti', () => {
  assert.equal(rete('2001:db8:1:2:3:4:5:6'), rete('2001:0DB8:1:2::9'));
  assert.notEqual(rete('2001:db8:1:2::1'), rete('2001:db8:1:3::1'));
  assert.equal(rete('2001:db8::1'), '2001:db8:0:0::/64');
  assert.equal(rete('::ffff:203.0.113.1'), '203.0.113.1');
  assert.equal(rete('203.0.113.1'), '203.0.113.1');
  assert.equal(rete(''), '');
});

test('accesso: tetto per email da tutti gli indirizzi, che si scioglie in 5 minuti', async () => {
  const db = await conAdmin(), { sqlite } = db;
  const riga = sqlite.prepare('INSERT INTO tentativi (chiave, quando) VALUES (?, ?)');
  for (let i = 0; i < 99; i++) riga.run('login-email:' + EMAIL, Date.now());
  assert.equal(await prova(db, 'sbagliata', '198.51.100.7'), 401);
  assert.equal(await prova(db, PW, '198.51.100.8'), 429);
  sqlite.prepare('UPDATE tentativi SET quando = quando - 301000').run();
  assert.equal(await prova(db, PW, '198.51.100.8'), 200);
});
