// Preferenze dell'utente (tema, ente predefinito) e Cerca ovunque, in tutti gli enti che l'utente può vedere.
import { Errore, rotta } from '../http.js';

rotta('GET', '/api/io/preferenze', 'utente', async ({ db, utente }) =>
  JSON.parse((await db.prepare('SELECT dati FROM preferenze WHERE utente_id = ?').bind(utente.id).first())?.dati || '{}'));
rotta('PUT', '/api/io/preferenze', 'utente', async ({ db, utente, corpo }) => {
  const vecchie = JSON.parse((await db.prepare('SELECT dati FROM preferenze WHERE utente_id = ?').bind(utente.id).first())?.dati || '{}');
  const nuove = { ...vecchie };
  if ('tema' in corpo) { if (!['chiaro', 'scuro', 'sistema'].includes(corpo.tema)) throw new Errore('Tema non valido.'); nuove.tema = corpo.tema; }
  if ('primi_passi' in corpo) nuove.primi_passi = !!corpo.primi_passi;
  if ('ente' in corpo) nuove.ente = String(corpo.ente || '').slice(0, 60);
  await db.prepare('INSERT INTO preferenze (utente_id, dati) VALUES (?1, ?2) ON CONFLICT (utente_id) DO UPDATE SET dati = ?2').bind(utente.id, JSON.stringify(nuove)).run();
  return nuove;
});

// Ogni modulo può aggiungere il suo pezzo di ricerca: (db, orgIds, parole) => [{ gruppo, nome, sotto, a, ente }]
const cercatori = [];
export const aggiungiCerca = f => cercatori.push(f);
// "%parola%" per ogni parola, tutte presenti nel campo indicato.
export const condizione = (campo, parole, da = 1) => parole.map((_, i) => `lower(${campo}) LIKE ?${da + i}`).join(' AND ');
export const modelli = parole => parole.map(w => `%${w.toLowerCase()}%`);

async function cerca(db, orgIds, parole, sql, mappa) {
  const segnaposti = orgIds.map((_, i) => `?${parole.length + 1 + i}`).join(',');
  const { results } = await db.prepare(sql(segnaposti)).bind(...modelli(parole), ...orgIds).all();
  return results.map(mappa);
}
aggiungiCerca((db, orgIds, parole) => cerca(db, orgIds, parole,
  s => `SELECT c.id, c.tipo, coalesce(c.titolo, c.oggetto, substr(c.testo, 1, 60)) AS nome, c.quando, o.slug, o.nome AS ente FROM contenuti c JOIN organizzazioni o ON o.id = c.org_id
    WHERE ${condizione("coalesce(c.titolo, '') || ' ' || coalesce(c.oggetto, '') || ' ' || c.testo", parole)} AND c.org_id IN (${s}) ORDER BY c.quando DESC LIMIT 5`,
  r => ({ gruppo: r.tipo === 'newsletter' ? 'Newsletter' : 'Post', nome: r.nome || 'Senza titolo', sotto: [r.quando?.slice(0, 10), r.ente].filter(Boolean).join(', '), a: `/piano?apri=${r.id}`, ente: r.slug })));
aggiungiCerca((db, orgIds, parole) => cerca(db, orgIds, parole,
  s => `SELECT d.id, d.nome, d.ambito, o.slug, o.nome AS ente FROM documenti d JOIN organizzazioni o ON o.id = d.org_id
    WHERE ${condizione("d.nome || ' ' || coalesce(d.testo, '')", parole)} AND d.org_id IN (${s}) ORDER BY d.creato DESC LIMIT 5`,
  r => ({ gruppo: r.ambito === 'immagine' ? 'Immagini' : 'Memoria', nome: r.nome, sotto: r.ente, a: r.ambito === 'immagine' ? `/immagini?apri=${r.id}` : `/documento/${r.id}`, ente: r.slug })));
aggiungiCerca((db, orgIds, parole) => cerca(db, orgIds, parole,
  s => `SELECT k.lista_id, k.email, k.nome, l.nome AS lista, o.slug, o.nome AS ente FROM contatti k JOIN liste l ON l.id = k.lista_id JOIN organizzazioni o ON o.id = k.org_id
    WHERE ${condizione("coalesce(k.nome, '') || ' ' || k.email", parole)} AND k.org_id IN (${s}) LIMIT 5`,
  r => ({ gruppo: 'Contatti', nome: r.nome || r.email, sotto: [r.lista, r.ente].join(', '), a: `/contatti?lista=${r.lista_id}`, ente: r.slug })));

rotta('GET', '/api/cerca', 'utente', async ({ db, utente, url }) => {
  const parole = (url.searchParams.get('q') || '').trim().split(/\s+/).filter(w => w.length > 1).slice(0, 6);
  if (!parole.length) return [];
  const { results } = utente.ruolo === 'admin' ? await db.prepare('SELECT id FROM organizzazioni').all()
    : await db.prepare('SELECT org_id AS id FROM utenti_org WHERE utente_id = ?').bind(utente.id).all();
  if (!results.length) return [];
  const gruppi = await Promise.all(cercatori.map(f => f(db, results.map(r => r.id), parole).catch(e => { console.error(e); return []; })));
  return gruppi.flat();
});
