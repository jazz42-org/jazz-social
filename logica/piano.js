// Il piano editoriale senza database: stati, passaggi permessi, controlli per canale, griglia del calendario.
import { Errore } from './errore.js';

export const STATI = { idea: 'Idea', bozza: 'Bozza', approvare: 'Da approvare', programmato: 'Programmato', pubblicato: 'Pubblicato', errore: 'Errore' };
export const CANALI = { facebook: 'Facebook', instagram: 'Instagram', linkedin: 'LinkedIn, profilo', 'linkedin-page': 'LinkedIn, pagina', x: 'X', tiktok: 'TikTok' };

// Chi va dove. "programmato" e "pubblicato" li decide il server (approva, esiti di Postiz e listmonk), non il modulo.
const PASSAGGI = {
  idea: ['bozza', 'approvare'],
  bozza: ['idea', 'approvare'],
  approvare: ['bozza', 'programmato'],
  programmato: ['bozza', 'pubblicato', 'errore'],
  errore: ['bozza', 'programmato'],
  pubblicato: [],
};
export const puoPassare = (da, a) => da === a || (PASSAGGI[da] || []).includes(a);
export function passa(da, a) {
  if (!STATI[a]) throw new Errore('Stato non valido.');
  if (!puoPassare(da, a)) throw new Errore(da === 'pubblicato' ? 'È già pubblicato: non si cambia più.' : `Da «${STATI[da]}» non si passa a «${STATI[a]}».`, 409);
  return a;
}

// Le parti tra parentesi quadre sono da completare: finché ce n'è una non si programma (come le bozze di JazzGrant).
export const daCompletare = t => [...String(t || '').matchAll(/\[([^\]\n]{1,200})\]/g)].map(m => m[1]);

// Limiti dei canali, per avvisare prima di programmare. Fonti: documentazione di ogni piattaforma (giugno 2026).
export const LIMITI = { x: 280, linkedin: 3000, 'linkedin-page': 3000, facebook: 63206, instagram: 2200, tiktok: 2200 };
export function problemi(c) {
  const p = [], canali = c.canali || [];
  if (c.tipo === 'newsletter') {
    if (!c.oggetto) p.push('Manca l\'oggetto della newsletter.');
    if (!c.lista_id) p.push('Scegli a quale lista mandarla.');
  } else if (!canali.length) p.push('Scegli almeno un canale.');
  if (!String(c.testo || '').trim()) p.push('Il testo è vuoto.');
  if (!c.quando) p.push('Manca la data di pubblicazione.');
  const mancano = daCompletare(c.testo);
  if (mancano.length) p.push(`Completa o cancella le parti tra parentesi quadre: ${mancano.map(m => `[${m}]`).join(', ')}.`);
  for (const k of canali) if (LIMITI[k] && String(c.testo || '').length > LIMITI[k]) p.push(`${CANALI[k]} accetta al massimo ${LIMITI[k]} caratteri: ora sono ${String(c.testo).length}.`);
  if ((canali.includes('instagram') || canali.includes('tiktok')) && !(c.immagini || []).length) p.push('Instagram e TikTok vogliono almeno un\'immagine o un video.');
  return p;
}

// Il mese da lunedì a domenica: settimane di 7 caselle, null fuori dal mese.
export function grigliaMese(anno, mese) {
  const primo = new Date(Date.UTC(anno, mese - 1, 1)), giorni = new Date(Date.UTC(anno, mese, 0)).getUTCDate();
  const vuote = (primo.getUTCDay() + 6) % 7, caselle = [...Array(vuote).fill(null)];
  for (let g = 1; g <= giorni; g++) caselle.push(`${anno}-${String(mese).padStart(2, '0')}-${String(g).padStart(2, '0')}`);
  while (caselle.length % 7) caselle.push(null);
  return Array.from({ length: caselle.length / 7 }, (_, i) => caselle.slice(i * 7, i * 7 + 7));
}

// "2027-01-15T10:00" in ora di Roma → istante UTC ISO, come lo vogliono Postiz e listmonk.
export function istanteRoma(locale) {
  const m = String(locale || '').match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/);
  if (!m) throw new Errore('Data e ora non valide.');
  const comeUtc = Date.UTC(+m[1], +m[2] - 1, +m[3], +m[4], +m[5]);
  // Lo scarto di Roma in quel momento (1 o 2 ore): si legge l'ora locale di Roma dello stesso istante.
  const parti = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Rome', hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' })
    .formatToParts(new Date(comeUtc)).map(p => [p.type, p.value]));
  const scarto = Date.UTC(+parti.year, +parti.month - 1, +parti.day, +parti.hour, +parti.minute) - comeUtc;
  return new Date(comeUtc - scarto).toISOString();
}
