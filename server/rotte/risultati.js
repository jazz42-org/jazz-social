// Link con UTM e Risultati: i clic dei link brevi (per campagna e per canale) e i numeri delle newsletter da listmonk.
import { Errore, testo, id, rotta } from '../http.js';
import { linkPerCanali, nomeCampagna, SORGENTI } from '../../logica/utm.js';
import { token } from '../auth.js';
import { listmonk } from '../servizi.js';

// /l/codice: conta il clic e rimanda alla pagina con gli UTM. Nessun dato della persona: solo +1.
export async function apriLink(env, url) {
  const r = await env.DB.prepare('UPDATE link SET clic = clic + 1 WHERE codice = ? RETURNING url').bind(url.pathname.slice(3, 40)).first();
  if (!r) return new Response('Link non trovato.', { status: 404, headers: { 'content-type': 'text/plain; charset=utf-8' } });
  return new Response(null, { status: 302, headers: { location: r.url, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer' } });
}

// Generatore: una pagina e una campagna, un link breve per canale.
rotta('POST', '/api/org/:slug/link', 'scrive', async ({ env, db, org, corpo, url }) => {
  const campagna = testo(corpo.campagna, 'campagna', { obbligatorio: true, max: 100 });
  const canali = (Array.isArray(corpo.canali) ? corpo.canali : []).filter(k => SORGENTI[k]);
  const out = [];
  for (const l of linkPerCanali(corpo.url, campagna, canali)) {
    const r = await db.prepare('INSERT INTO link (org_id, codice, url, campagna, sorgente, mezzo) VALUES (?, ?, ?, ?, ?, ?) RETURNING *')
      .bind(org.id, token().slice(0, 16), l.url, nomeCampagna(campagna), l.sorgente, l.mezzo).first();
    out.push({ ...r, canale: l.canale, breve: `${env.PUBBLICO || url.origin}/l/${r.codice}` });
  }
  return out;
});
rotta('DELETE', '/api/org/:slug/link/:lid', 'scrive', async ({ db, org, p }) => {
  await db.prepare('DELETE FROM link WHERE id = ? AND org_id = ?').bind(id(p.lid), org.id).run();
  return { ok: true };
});

// La data room: per campagna i clic per canale; per newsletter inviate, aperture e clic da listmonk (in forma anonima).
rotta('GET', '/api/org/:slug/risultati', 'org', async ({ env, db, org, url }) => {
  const base = env.PUBBLICO || url.origin;
  const { results: link } = await db.prepare('SELECT id, codice, url, campagna, sorgente, mezzo, contenuto_id, clic, creato FROM link WHERE org_id = ? ORDER BY creato DESC').bind(org.id).all();
  const campagne = {};
  for (const l of link) {
    const c = campagne[l.campagna] ||= { campagna: l.campagna, clic: 0, canali: {}, link: [] };
    c.clic += l.clic; c.canali[l.sorgente] = (c.canali[l.sorgente] || 0) + l.clic; c.link.push({ ...l, breve: `${base}/l/${l.codice}` });
  }
  const { results: nl } = await db.prepare("SELECT id, titolo, oggetto, quando, stato, esterno FROM contenuti WHERE org_id = ? AND tipo = 'newsletter' AND stato IN ('programmato', 'pubblicato') ORDER BY quando DESC LIMIT 30").bind(org.id).all();
  const newsletter = await Promise.all(nl.map(async n => {
    const k = JSON.parse(n.esterno).listmonk, riga = { id: n.id, titolo: n.titolo, oggetto: n.oggetto, quando: n.quando, stato: n.stato };
    if (!k) return riga;
    try { const d = (await listmonk(env, 'GET', `/campaigns/${k}`)).data; return { ...riga, inviate: d.sent, da_inviare: d.to_send, aperture: d.views, clic: d.clicks }; }
    catch { return { ...riga, nonDisponibile: true }; }
  }));
  return { campagne: Object.values(campagne).sort((a, b) => b.clic - a.clic), newsletter };
});
