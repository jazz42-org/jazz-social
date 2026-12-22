import { test } from 'node:test';
import assert from 'node:assert/strict';
import { pezzi, migliori, parole } from './brain.js';
test('brain: pezzi e ricerca per parole', () => {
  assert.deepEqual(parole('Qual è la quota annuale?'), ['qual', 'quota', 'annuale']);
  const lungo = 'Primo paragrafo. '.repeat(80) + '\n\n' + 'Secondo. '.repeat(50);
  const p = pezzi(lungo, 1200);
  assert.ok(p.length >= 2 && p.every(x => x.length <= 1200));
  const docs = [{ id: 1, nome: 'statuto.pdf', testo: 'Art. 5. La quota associativa annuale è stabilita dal consiglio direttivo.' },
    { id: 2, nome: 'verbale.docx', testo: 'Il concerto di gennaio si terrà in sede.' }, { id: 3, nome: 'vuoto.txt', testo: '' }];
  const m = migliori(docs, 'chi decide la quota annuale?');
  assert.equal(m[0].id, 1); assert.equal(m.length, 1);
  assert.deepEqual(migliori(docs, 'il di la'), []);
});
