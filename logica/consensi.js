// Chi può ricevere la newsletter. Regole (GDPR art. 7, Codice privacy art. 130): entra solo chi ha dato il consenso,
// con data e fonte; senza prova riceve prima l'email di conferma; chi revoca si disiscrive e non si cancella (resta la prova).
import { leggiCsv } from './csv.js';
import { valida } from './date.js';

export const emailValida = e => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(e || ''));
const norma = e => String(e || '').trim().toLowerCase();

// Dalla rubrica di JazzAsso (o dai contatti di JazzDonor): solo chi ha il consenso scelto.
export function daRubrica(risposta, consenso = 'newsletter', { versioni = [1], fonte = 'JazzAsso', oggi }) {
  if (!versioni.includes(risposta?.versione)) throw new Error(`La rubrica ha la versione ${risposta?.versione}: JazzSocial conosce la ${versioni.join(', ')}. Aggiorna JazzSocial.`);
  return (risposta.persone || []).filter(p => p.consensi?.[consenso] === true && emailValida(norma(p.email)))
    .map(p => ({ email: norma(p.email), nome: [p.nome, p.cognome].filter(Boolean).join(' ') || null, esterno_id: String(p.id),
      consenso_data: p.consensi_date?.[consenso] || oggi, consenso_fonte: `${fonte}, consenso ${consenso}`, stato: 'attivo' }));
}

// Confronto tra la lista com'è e come dovrebbe essere: chi aggiungere, chi disiscrivere. Chi si è disiscritto da sé non rientra mai da solo.
export function differenze(attuali, nuovi) {
  const prima = new Map(attuali.map(c => [norma(c.email), c])), dopo = new Map(nuovi.map(c => [norma(c.email), c]));
  const aggiungi = [], disiscrivi = [];
  for (const [e, c] of dopo) { const v = prima.get(e); if (!v) aggiungi.push(c); }
  for (const [e, c] of prima) if (!dopo.has(e) && c.stato !== 'disiscritto') disiscrivi.push(c);
  return { aggiungi, disiscrivi };
}

// Da una tabella (CSV, o Excel e Google Sheets già trasformati in righe): colonne riconosciute per nome.
const COLONNE = { email: ['email', 'e-mail', 'mail', 'posta'], nome: ['nome', 'nome e cognome', 'name'], cognome: ['cognome', 'surname'],
  consenso: ['consenso dato il', 'consenso', 'data consenso', 'consenso il'], fonte: ['fonte', 'origine', 'come'] };
const chiaveDi = t => { const s = String(t || '').trim().toLowerCase(); return Object.keys(COLONNE).find(k => COLONNE[k].includes(s)); };
const dataIso = v => { const s = String(v || '').trim(); if (valida(s)) return s; const m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/); if (!m) return null; const d = `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; return valida(d) ? d : null; };

export function contattiDaRighe(righe) {
  if (!righe.length) return { contatti: [], saltati: [], colonne: [] };
  const intest = righe[0].map(chiaveDi);
  if (!intest.includes('email')) throw new Error('Manca la colonna «email» nella prima riga.');
  const contatti = [], saltati = [], visti = new Set();
  righe.slice(1).forEach((r, i) => {
    const v = Object.fromEntries(intest.map((k, j) => [k, r[j]]).filter(([k]) => k));
    const email = norma(v.email);
    if (!email && r.every(x => !String(x || '').trim())) return;
    if (!emailValida(email)) return saltati.push({ riga: i + 2, motivo: email ? 'email non valida' : 'senza email' });
    if (visti.has(email)) return saltati.push({ riga: i + 2, motivo: 'ripetuta' });
    visti.add(email);
    const data = dataIso(v.consenso), fonte = String(v.fonte || '').trim();
    // Con data e fonte il consenso è dimostrato; senza, la persona riceve prima l'email di conferma (double opt-in).
    contatti.push({ email, nome: [v.nome, v.cognome].map(x => String(x || '').trim()).filter(Boolean).join(' ') || null,
      consenso_data: data && fonte ? data : null, consenso_fonte: data && fonte ? fonte : null, stato: data && fonte ? 'attivo' : 'in_attesa' });
  });
  return { contatti, saltati, colonne: righe[0].filter((_, j) => intest[j]) };
}
export const contattiDaCsv = testo => contattiDaRighe(leggiCsv(testo));
