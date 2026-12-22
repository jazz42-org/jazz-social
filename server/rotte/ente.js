// Ente: stile (tono, colori, font, esempi: uno per ente) e firme della newsletter.
import { Errore, testo, id, rotta } from '../http.js';
import { validaStile, STILI_PRONTI, FONT } from '../../logica/stile.js';
import { pubblica } from './accesso.js';

const opzioni = org => JSON.parse(org.opzioni || '{}');
rotta('GET', '/api/org/:slug/stile', 'org', async ({ org }) => ({ stile: opzioni(org).stile || null, pronti: STILI_PRONTI, font: FONT }));
rotta('PUT', '/api/org/:slug/stile', 'scrive', async ({ db, org, corpo }) => {
  const stile = validaStile(corpo);
  return pubblica(await db.prepare('UPDATE organizzazioni SET opzioni = ? WHERE id = ? RETURNING *').bind(JSON.stringify({ ...opzioni(org), stile }), org.id).first());
});

rotta('GET', '/api/org/:slug/firme', 'org', async ({ db, org }) => (await db.prepare('SELECT * FROM firme WHERE org_id = ? ORDER BY predefinita DESC, nome').bind(org.id).all()).results);
const campi = c => ({ nome: testo(c.nome, 'nome', { obbligatorio: true, max: 100 }), testo: testo(c.testo, 'testo', { obbligatorio: true, max: 2000 }), predefinita: c.predefinita ? 1 : 0 });
// Una sola firma predefinita per ente: sceglierne una toglie il segno alle altre.
const togliPredefinita = (db, org) => db.prepare('UPDATE firme SET predefinita = 0 WHERE org_id = ?').bind(org.id);
rotta('POST', '/api/org/:slug/firme', 'scrive', async ({ db, org, corpo }) => {
  const f = campi(corpo);
  const [, r] = await db.batch([...(f.predefinita ? [togliPredefinita(db, org)] : [db.prepare('SELECT 1')]),
    db.prepare('INSERT INTO firme (org_id, nome, testo, predefinita) VALUES (?, ?, ?, ?) RETURNING *').bind(org.id, f.nome, f.testo, f.predefinita)]);
  return r.results[0];
});
rotta('PUT', '/api/org/:slug/firme/:fid', 'scrive', async ({ db, org, p, corpo }) => {
  const f = campi(corpo), fid = id(p.fid);
  if (!await db.prepare('SELECT 1 FROM firme WHERE id = ? AND org_id = ?').bind(fid, org.id).first()) throw new Errore('Firma non trovata.', 404);
  await db.batch([...(f.predefinita ? [togliPredefinita(db, org)] : []), db.prepare('UPDATE firme SET nome = ?, testo = ?, predefinita = ? WHERE id = ?').bind(f.nome, f.testo, f.predefinita, fid)]);
  return { ok: true };
});
rotta('DELETE', '/api/org/:slug/firme/:fid', 'scrive', async ({ db, org, p }) => {
  await db.prepare('DELETE FROM firme WHERE id = ? AND org_id = ?').bind(id(p.fid), org.id).run();
  return { ok: true };
});
