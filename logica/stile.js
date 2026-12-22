// Lo stile dell'ente: uno per ente, scelto tra quelli pronti o scritto da sé. Diventa le istruzioni per l'AI.
import { Errore } from './errore.js';

export const STILI_PRONTI = {
  caldo: { nome: 'Caldo e vicino', tono: 'Diamo del tu. Frasi brevi, calde, senza parole difficili. Un\'emoji al massimo. Ringraziamo sempre chi partecipa.', colori: ['#7a1f3d', '#f7e9c6', '#2b2b2b'], font: 'serif' },
  istituzionale: { nome: 'Istituzionale', tono: 'Diamo del voi. Tono sobrio e preciso, nessuna emoji. Citiamo dati e fonti quando ci sono.', colori: ['#13284a', '#e8ecf3', '#1b1b1b'], font: 'sans' },
  giovane: { nome: 'Giovane e diretto', tono: 'Diamo del tu. Ritmo veloce, frasi corte, una domanda per coinvolgere. Emoji quando aiutano.', colori: ['#ff5a36', '#111111', '#ffffff'], font: 'sans' },
};
export const FONT = { serif: 'Con grazie (Georgia)', sans: 'Senza grazie (Instrument Sans)', mono: 'Macchina da scrivere (IBM Plex Mono)' };
const COLORE = /^#[0-9a-f]{6}$/i;

export function validaStile(s = {}) {
  const base = s.pronto ? STILI_PRONTI[s.pronto] : null;
  if (s.pronto && !base) throw new Errore('Stile pronto sconosciuto.');
  const colori = (s.colori || base?.colori || []).slice(0, 6);
  for (const c of colori) if (!COLORE.test(c)) throw new Errore(`Colore non valido: ${c}. Scrivilo come #7a1f3d.`);
  const font = s.font || base?.font || 'sans';
  if (!FONT[font]) throw new Errore('Font non valido.');
  const testo = (v, max) => String(v ?? '').trim().slice(0, max);
  return {
    pronto: s.pronto || null, tono: testo(s.tono ?? base?.tono, 2000), evitare: testo(s.evitare, 500), colori, font,
    esempi: (s.esempi || []).map(e => testo(e, 3000)).filter(Boolean).slice(0, 5),
  };
}

// Le istruzioni per l'AI: si aggiungono a ogni richiesta di testo dell'ente.
export function istruzioni(org, stile) {
  const s = stile || {};
  return [
    `Scrivi per ${org.nome}, un ente del terzo settore italiano, in italiano.`,
    s.tono && `Tono di voce dell'ente: ${s.tono}`,
    s.evitare && `Parole e modi da evitare: ${s.evitare}.`,
    s.esempi?.length && `Post dell'ente da prendere come modello di stile (non copiarli):\n${s.esempi.map((e, i) => `${i + 1}. ${e}`).join('\n')}`,
    'Non inventare date, luoghi, nomi, importi o fatti che non sono nella richiesta: dove mancano scrivi [da completare].',
  ].filter(Boolean).join('\n\n');
}
