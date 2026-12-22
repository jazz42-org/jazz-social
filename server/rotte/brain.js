// Memoria dell'ente: domande ai documenti caricati e alle app Jazz collegate, come in JazzAsso e JazzGrant.
// Le app collegate si parlano con GET /api/v1/brain/cerca?q=..., chiave dell'app nell'header Authorization.
import { Errore, testo, rotta } from '../http.js';
import { cifra, decifra } from '../segreti.js';
import { migliori, pezzi } from '../../logica/brain.js';
import { chiediAi } from './connettori.js';

const opzioni = org => JSON.parse(org.opzioni || '{}');
const contesto = (orgId, cid) => `org:${orgId}:collegamento:${cid}`;
// shortcut: carica in memoria tutti i testi dell'ente; oltre qualche centinaio di documenti serve un indice (FTS5 o Vectorize).
// I primi 200.000 caratteri di ogni documento: centinaia di documenti grandi stanno comunque nella memoria del Worker.
const testiDi = async (db, orgId) => (await db.prepare("SELECT id, nome, ambito, substr(testo, 1, 200000) AS testo FROM documenti WHERE org_id = ? AND length(coalesce(testo, '')) > 20 ORDER BY creato DESC LIMIT 400").bind(orgId).all()).results;

// Chiamata a un'app collegata, con la sua chiave. 5 secondi al massimo.
export async function chiamaApp(env, orgId, c, percorso, dati) {
  const k = await decifra(env, c.chiave, contesto(orgId, c.id));
  return fetch(c.url + percorso, { method: dati ? 'POST' : 'GET', redirect: 'manual', signal: AbortSignal.timeout(5000),
    headers: { authorization: `Bearer ${k.chiave}`, ...(dati && { 'content-type': 'application/json' }) }, ...(dati && { body: JSON.stringify(dati) }) });
}
// I pezzi delle app collegate: ognuna ha 5 secondi, chi non risponde viene saltato.
async function daCollegate(env, db, org, q) {
  const { results } = await db.prepare('SELECT id, nome, url, chiave FROM collegamenti WHERE org_id = ?').bind(org.id).all();
  const r = await Promise.all(results.map(async c => {
    try {
      const res = await chiamaApp(env, org.id, c, `/api/v1/brain/cerca?q=${encodeURIComponent(q)}`);
      if (!res.ok) return [];
      const j = await res.json();
      return (j.pezzi || []).slice(0, 5).map(p => ({ app: c.nome, nome: String(p.nome || '').slice(0, 200), testo: String(p.testo || '').slice(0, 1500) }));
    } catch { return []; }
  }));
  return r.flat();
}

rotta('POST', '/api/org/:slug/brain/chiedi', 'scrive', async ({ env, db, org, corpo }) => {
  const domanda = testo(corpo.domanda, 'domanda', { obbligatorio: true, max: 1000 });
  const fonti = [...migliori(await testiDi(db, org.id), domanda, 8).map(p => ({ id: p.id, nome: p.nome, ambito: p.ambito, testo: p.testo })), ...await daCollegate(env, db, org, domanda)];
  if (!fonti.length) return { risposta: null, fonti: [], nota: 'Nessun documento parla di questo. Carica in Memoria documenti con il loro testo: presentazione, progetti, comunicati.' };
  const elenco = fonti.map((f, i) => `[${i + 1}] ${f.nome}${f.app ? ` (da ${f.app})` : ''}\n${f.testo}`).join('\n\n');
  const { testo: risposta, modello } = await chiediAi(env, db, org, {
    sistema: `Sei l'assistente dell'associazione "${org.nome}". Rispondi in italiano semplice, frasi brevi, usando SOLO le fonti numerate. Cita le fonti con [n]. Se le fonti non bastano dillo chiaramente, non inventare.`,
    testo: `Fonti:\n\n${elenco}\n\nDomanda: ${domanda}` });
  return { risposta, modello, fonti: fonti.map((f, i) => ({ n: i + 1, id: f.id || null, nome: f.nome, app: f.app || null, ambito: f.ambito || null, estratto: f.testo.slice(0, 300) })) };
});

// Quello che le altre app Jazz leggono: solo i pezzi migliori della Memoria.
rotta('GET', '/api/v1/brain/cerca', 'app', async ({ db, org, url }) => {
  const q = testo(url.searchParams.get('q'), 'q', { obbligatorio: true, max: 1000 });
  const docs = (await testiDi(db, org.id)).filter(d => d.ambito === 'memoria');
  return { ente: org.nome, pezzi: migliori(docs, q, 5).map(p => ({ nome: p.nome, testo: p.testo })) };
}, { ambito: 'memoria' });

// Collegamenti ad altre app Jazz: la chiave si salva cifrata e non torna mai indietro.
const urlValido = u => { let x; try { x = new URL(u); } catch { throw new Errore('Indirizzo non valido.'); }
  if (x.protocol !== 'https:' && !['127.0.0.1', 'localhost'].includes(x.hostname)) throw new Errore("Serve un indirizzo https.");
  return x.origin; };
rotta('GET', '/api/org/:slug/collegamenti', 'org', async ({ db, org }) =>
  (await db.prepare('SELECT id, nome, url, creato FROM collegamenti WHERE org_id = ? ORDER BY nome').bind(org.id).all()).results);
rotta('POST', '/api/org/:slug/collegamenti', 'admin', async ({ env, db, org, corpo }) => {
  const nome = testo(corpo.nome, 'nome', { obbligatorio: true, max: 60 }), url = urlValido(String(corpo.url || '').trim());
  const chiave = testo(corpo.chiave, 'chiave', { obbligatorio: true, max: 300 });
  const r = await db.prepare("INSERT INTO collegamenti (org_id, nome, url, chiave) VALUES (?, ?, ?, '') RETURNING id").bind(org.id, nome, url).first();
  await db.prepare('UPDATE collegamenti SET chiave = ? WHERE id = ?').bind(await cifra(env, { chiave }, contesto(org.id, r.id)), r.id).run();
  return { id: r.id };
});
rotta('DELETE', '/api/org/:slug/collegamenti/:cid', 'admin', async ({ db, org, p }) => {
  await db.prepare('DELETE FROM collegamenti WHERE id = ? AND org_id = ?').bind(Number(p.cid), org.id).run();
  return { ok: true };
});

