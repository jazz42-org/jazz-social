// Test della logica di JazzSocial: piano editoriale, calendario, stile, UTM, consensi, tabelle. Dati finti.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passa, puoPassare, daCompletare, problemi, grigliaMese, istanteRoma } from './piano.js';
import { conUtm, linkPerCanali, nomeCampagna } from './utm.js';
import { daRubrica, differenze, contattiDaCsv } from './consensi.js';
import { validaStile, istruzioni, STILI_PRONTI } from './stile.js';
import { righeDaFile } from './tabelle.js';
import { zip } from './zip-prova.js';

test('piano: i passaggi di stato permessi e vietati', () => {
  assert.equal(passa('idea', 'bozza'), 'bozza');
  assert.equal(passa('bozza', 'approvare'), 'approvare');
  assert.equal(passa('approvare', 'programmato'), 'programmato');
  assert.ok(puoPassare('programmato', 'bozza'), 'un programmato si può rimandare in bozza');
  assert.throws(() => passa('idea', 'programmato'), /Da «Idea» non si passa a «Programmato»/, 'serve l\'approvazione');
  assert.throws(() => passa('pubblicato', 'bozza'), /già pubblicato/);
  assert.throws(() => passa('bozza', 'boh'), /Stato non valido/);
});

test('piano: parti da completare e problemi prima di programmare', () => {
  assert.deepEqual(daCompletare('Assemblea il [giorno] alle [ora].'), ['giorno', 'ora']);
  const buono = { tipo: 'post', canali: ['facebook'], testo: 'Assemblea sabato alle 17.', quando: '2027-01-20T10:00', immagini: [] };
  assert.deepEqual(problemi(buono), []);
  assert.match(problemi({ ...buono, testo: 'Assemblea il [giorno].' }).join(), /parentesi quadre: \[giorno\]/);
  assert.match(problemi({ ...buono, canali: [] }).join(), /almeno un canale/);
  assert.match(problemi({ ...buono, canali: ['x'], testo: 'a'.repeat(281) }).join(), /X accetta al massimo 280/);
  assert.match(problemi({ ...buono, canali: ['instagram'] }).join(), /almeno un'immagine/);
  assert.match(problemi({ tipo: 'newsletter', testo: 'Ciao', quando: '2027-01-15T09:00' }).join(), /oggetto.*lista/s);
});

test('calendario: gennaio 2027 parte di venerdì, settimane da lunedì', () => {
  const g = grigliaMese(2027, 1);
  assert.equal(g.length, 5);
  assert.deepEqual(g[0], [null, null, null, null, '2027-01-01', '2027-01-02', '2027-01-03']);
  assert.equal(g[4][6], '2027-01-31');
  assert.equal(grigliaMese(2027, 2).flat().filter(Boolean).length, 28);
});

test('calendario: ora di Roma in inverno e in estate', () => {
  assert.equal(istanteRoma('2027-01-15T10:00'), '2027-01-15T09:00:00.000Z');
  assert.equal(istanteRoma('2027-07-15T10:00'), '2027-07-15T08:00:00.000Z');
  assert.throws(() => istanteRoma('15/01/2027'), /non valide/);
});

test('UTM: un link per canale, campagna senza accenti', () => {
  assert.equal(nomeCampagna('Corso di Teatro 2027!'), 'corso-di-teatro-2027');
  assert.equal(conUtm('https://ente.example/teatro?x=1', { campagna: 'Teatro 2027', sorgente: 'facebook', mezzo: 'social' }),
    'https://ente.example/teatro?x=1&utm_source=facebook&utm_medium=social&utm_campaign=teatro-2027');
  const l = linkPerCanali('https://ente.example/t', 'teatro', ['newsletter', 'instagram']);
  assert.deepEqual(l.map(x => [x.sorgente, x.mezzo]), [['newsletter', 'email'], ['instagram', 'social']]);
  assert.throws(() => conUtm('javascript:alert(1)', { campagna: 'a', sorgente: 'x', mezzo: 'y' }), /https/);
  assert.throws(() => linkPerCanali('https://a.example', 'a', []), /almeno un canale/);
});

const RUBRICA = { versione: 1, persone: [
  { id: 1, nome: 'Mario', cognome: 'Rossi', email: 'Mario.Rossi@Example.com', consensi: { newsletter: true, comunicazioni: true } },
  { id: 2, nome: 'Anna', cognome: 'Bianchi', email: 'anna@example.com', consensi: { newsletter: false, comunicazioni: true } },
  { id: 3, nome: 'Luca', cognome: 'Verdi', email: '', consensi: { newsletter: true } },
] };

test('consensi: dalla rubrica entra solo chi ha il consenso e un\'email', () => {
  const c = daRubrica(RUBRICA, 'newsletter', { oggi: '2026-12-22' });
  assert.deepEqual(c.map(x => x.email), ['mario.rossi@example.com']);
  assert.equal(c[0].consenso_fonte, 'JazzAsso, consenso newsletter');
  assert.equal(c[0].stato, 'attivo');
  assert.deepEqual(daRubrica(RUBRICA, 'comunicazioni', { oggi: '2026-12-22' }).map(x => x.esterno_id), ['1', '2']);
  assert.throws(() => daRubrica({ ...RUBRICA, versione: 2 }, 'newsletter', { oggi: '2026-12-22' }), /versione 2/);
});

test('consensi: chi revoca nella rubrica si disiscrive, chi si è disiscritto non rientra', () => {
  const attuali = [{ email: 'mario.rossi@example.com', stato: 'attivo' }, { email: 'anna@example.com', stato: 'attivo' }, { email: 'via@example.com', stato: 'disiscritto' }];
  const nuovi = [{ email: 'mario.rossi@example.com' }, { email: 'via@example.com' }, { email: 'nuova@example.com' }];
  const d = differenze(attuali, nuovi);
  assert.deepEqual(d.aggiungi.map(x => x.email), ['nuova@example.com']);
  assert.deepEqual(d.disiscrivi.map(x => x.email), ['anna@example.com']);
});

test('consensi: da file, con data e fonte entra subito, senza riceve la conferma', () => {
  const csv = 'Email;Nome;Cognome;Consenso dato il;Fonte\nmario@example.com;Mario;Rossi;02/11/2026;modulo cartaceo\nanna@example.com;Anna;;;\nsbagliata;X;;;\nmario@example.com;Doppio;;;\n';
  const r = contattiDaCsv(csv);
  assert.deepEqual(r.contatti.map(c => [c.email, c.stato, c.consenso_data]), [['mario@example.com', 'attivo', '2026-11-02'], ['anna@example.com', 'in_attesa', null]]);
  assert.equal(r.contatti[0].nome, 'Mario Rossi');
  assert.deepEqual(r.saltati.map(s => s.motivo), ['email non valida', 'ripetuta']);
  assert.throws(() => contattiDaCsv('Nome;Cognome\nA;B'), /colonna «email»/);
});

test('stile: pronto, personalizzato, colori controllati, istruzioni per l\'AI', () => {
  const s = validaStile({ pronto: 'caldo' });
  assert.equal(s.tono, STILI_PRONTI.caldo.tono);
  assert.deepEqual(s.colori, STILI_PRONTI.caldo.colori);
  assert.throws(() => validaStile({ colori: ['rosso'] }), /Colore non valido/);
  assert.throws(() => validaStile({ pronto: 'boh' }), /sconosciuto/);
  const i = istruzioni({ nome: 'Associazione Finta APS' }, validaStile({ tono: 'Del voi.', evitare: 'utenti', esempi: ['Grazie a tutti!'] }));
  assert.match(i, /Associazione Finta APS/); assert.match(i, /Del voi/); assert.match(i, /evitare: utenti/); assert.match(i, /1\. Grazie a tutti!/); assert.match(i, /\[da completare\]/);
});

test('tabelle: Excel con celle vuote saltate resta allineato', async () => {
  const file = await zip({
    'xl/sharedStrings.xml': '<sst><si><t>Email</t></si><si><t>Nome</t></si><si><t>Fonte</t></si><si><t>mario@example.com</t></si><si><t>modulo</t></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>'
      + '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="C2" t="s"><v>4</v></c></row></sheetData></worksheet>',
  });
  assert.deepEqual(await righeDaFile('contatti.xlsx', file), [['Email', 'Nome', 'Fonte'], ['mario@example.com', '', 'modulo']]);
});

test('tabelle: testo formattato, pronuncia tolta, celle e righe che si chiudono da sé', async () => {
  const file = await zip({
    'xl/sharedStrings.xml': '<sst><si><r><t>Ema</t></r><r><t xml:space="preserve">il</t></r><rPh sb="0" eb="1"><t>imeru</t></rPh></si></sst>',
    'xl/worksheets/sheet1.xml': '<worksheet><cols><col min="1"/></cols><sheetData><row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" s="1"/><c r="C1" t="inlineStr"><is><t xml:space="preserve">Nome &amp; altro</t></is></c></row><row r="2"/><row r="3"><c r="A3"><v>7</v></c></row></sheetData></worksheet>',
  });
  assert.deepEqual(await righeDaFile('contatti.xlsx', file), [['Email', '', 'Nome & altro'], [], ['7']]);
});

test('tabelle: un file fatto apposta con tag mai chiusi si legge in fretta', async () => {
  const ripeti = s => s.repeat(Math.ceil(200_000 / s.length)), foglio = x => ({ 'xl/worksheets/sheet1.xml': x }), inizio = Date.now();
  for (const x of [foglio(ripeti('<row')), foglio(ripeti('<row>')), foglio('<row>' + ripeti('<c') + '</row>'), foglio('<row>' + ripeti('<c>') + '</row>'), foglio('<row><c>' + ripeti('<t') + '</c></row>'),
    { ...foglio('<row></row>'), 'xl/sharedStrings.xml': ripeti('<si>') }, { ...foglio('<row></row>'), 'xl/sharedStrings.xml': '<si>' + ripeti('<rPh') + ripeti('<') + '</si>' }]) await righeDaFile('trappola.xlsx', await zip(x));
  const [tab, riga, cella] = ['<table:table >', '<table:table-row>', '<table:table-cell>'];
  for (const x of [ripeti('<table:table '), tab + ripeti(riga), tab + riga + ripeti(cella), tab + riga + cella + ripeti('<text:p>'), tab + riga + cella + '<text:p>' + ripeti('<')]) await righeDaFile('trappola.ods', await zip({ 'content.xml': x }));
  assert.ok(Date.now() - inizio < 3000, 'troppo lento');
});

test('tabelle: OpenDocument con celle ripetute', async () => {
  const file = await zip({ 'content.xml': '<office:document-content><table:table table:name="F1"><table:table-row><table:table-cell><text:p>Email</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/><table:table-cell><text:p>Nome</text:p></table:table-cell></table:table-row>'
    + '<table:table-row><table:table-cell><text:p>anna@example.com</text:p></table:table-cell><table:table-cell table:number-columns-repeated="2"/><table:table-cell><text:p>Anna</text:p></table:table-cell></table:table-row></table:table></office:document-content>' });
  assert.deepEqual(await righeDaFile('contatti.ods', file), [['Email', '', '', 'Nome'], ['anna@example.com', '', '', 'Anna']]);
  await assert.rejects(righeDaFile('vecchio.xls', new Uint8Array(4)), /\.xlsx/);
});

test('tabelle: un Excel fatto apposta (colonna ZZZZZ, carattere impossibile) non riempie la memoria', async () => {
  const file = await zip({
    'xl/worksheets/sheet1.xml': '<worksheet><sheetData>' + '<row><c r="A1"><v>a&#9999999;</v></c><c r="ZZZZZ1"><v>x</v></c></row>'.repeat(20) + '</sheetData></worksheet>',
  });
  const prima = process.memoryUsage().heapUsed, righe = await righeDaFile('trappola.xlsx', file);
  assert.equal(righe.length, 20);
  assert.deepEqual(righe[0], ['a\ufffd']);
  assert.ok(process.memoryUsage().heapUsed - prima < 50 * 1024 * 1024);
});
