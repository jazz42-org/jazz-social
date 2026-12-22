// Link con UTM: un link per canale, con sorgente e mezzo già scritti. Il nome della campagna è lo stesso per tutti i canali.
import { Errore } from './errore.js';

export const SORGENTI = {
  newsletter: ['newsletter', 'email'], facebook: ['facebook', 'social'], instagram: ['instagram', 'social'], linkedin: ['linkedin', 'social'],
  'linkedin-page': ['linkedin', 'social'], x: ['x', 'social'], tiktok: ['tiktok', 'social'],
};
export const nomeCampagna = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

export function conUtm(indirizzo, { campagna, sorgente, mezzo, contenuto }) {
  let u;
  try { u = new URL(String(indirizzo || '').trim()); } catch { throw new Errore('Indirizzo della pagina non valido: deve iniziare con https://'); }
  if (!['http:', 'https:'].includes(u.protocol)) throw new Errore('Indirizzo della pagina non valido: deve iniziare con https://');
  const c = nomeCampagna(campagna);
  if (!c) throw new Errore('Dai un nome alla campagna.');
  u.searchParams.set('utm_source', sorgente); u.searchParams.set('utm_medium', mezzo); u.searchParams.set('utm_campaign', c);
  if (contenuto) u.searchParams.set('utm_content', nomeCampagna(contenuto));
  return u.toString();
}

// Un link per ogni canale scelto: [{ canale, sorgente, mezzo, url }]
export function linkPerCanali(indirizzo, campagna, canali) {
  if (!canali?.length) throw new Errore('Scegli almeno un canale.');
  return canali.map(k => {
    const [sorgente, mezzo] = SORGENTI[k] || (() => { throw new Errore('Canale non valido.'); })();
    return { canale: k, sorgente, mezzo, url: conUtm(indirizzo, { campagna, sorgente, mezzo }) };
  });
}
