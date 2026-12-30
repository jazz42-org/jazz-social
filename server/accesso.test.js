// Limiti di accesso: accedi() sul database vero in memoria, con dati finti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { apriDb, migra } from './node.mjs';
import { accedi, primoUtente } from './auth.js';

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
