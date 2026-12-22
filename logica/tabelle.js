// Una tabella da un file (CSV, Excel .xlsx, OpenDocument .ods) a righe di celle. Solo il primo foglio.
import { leggiCsv } from './csv.js';
import { apriZip, estensione } from './testo.js';
import { Errore } from './errore.js';

const entita = s => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => +n <= 0x10ffff ? String.fromCodePoint(+n) : '\ufffd').replace(/&amp;/g, '&');
// Un file vero non arriva a queste misure: oltre, è un file fatto apposta per riempire la memoria.
const MAX_COLONNE = 200, MAX_RIGHE = 100_000;
const colonna = rif => [...rif.replace(/\d+/g, '')].reduce((n, c) => n * 26 + c.charCodeAt(0) - 64, 0) - 1;

async function xlsx(byte) {
  const z = await apriZip(byte);
  const condivise = [...(await z.testo('xl/sharedStrings.xml') || '').matchAll(/<si>([\s\S]*?)<\/si>/g)].map(m => entita(m[1].replace(/<rPh[\s\S]*?<\/rPh>/g, '').replace(/<[^>]+>/g, '')));
  const foglio = z.nomi.filter(n => /^xl\/worksheets\/sheet\d+\.xml$/.test(n)).sort((a, b) => +a.match(/\d+/)[0] - +b.match(/\d+/)[0])[0];
  if (!foglio) throw new Errore('Il file Excel non ha fogli.');
  const righe = [];
  for (const [, riga] of (await z.testo(foglio)).matchAll(/<row[^>]*>([\s\S]*?)<\/row>/g)) {
    const r = [];
    // Excel salta le celle vuote: la posizione viene dal riferimento (A1, C1…), non dall'ordine.
    for (const [, attr, corpo = ''] of riga.matchAll(/<c([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
      const rif = attr.match(/r="([A-Z]+)\d+"/)?.[1], tipo = attr.match(/t="(\w+)"/)?.[1];
      const v = corpo.match(/<v>([\s\S]*?)<\/v>/)?.[1] ?? corpo.match(/<t[^>]*>([\s\S]*?)<\/t>/)?.[1] ?? '';
      const k = rif ? colonna(rif) : r.length;
      if (k >= MAX_COLONNE) continue;
      r[k] = tipo === 's' ? condivise[+v] ?? '' : entita(v);
    }
    righe.push(Array.from(r, x => x ?? ''));
    if (righe.length > MAX_RIGHE) throw new Errore(`Il file ha più di ${MAX_RIGHE} righe: dividilo.`, 413);
  }
  return righe;
}

async function ods(byte) {
  const z = await apriZip(byte), x = await z.testo('content.xml') || '';
  const tabella = x.match(/<table:table [\s\S]*?<\/table:table>/)?.[0] || '';
  return [...tabella.matchAll(/<table:table-row[^>]*>([\s\S]*?)<\/table:table-row>/g)].map(([, riga]) => {
    const r = [];
    for (const [, attr, corpo = ''] of riga.matchAll(/<table:(?:covered-)?table-cell([^>]*?)(?:\/>|>([\s\S]*?)<\/table:(?:covered-)?table-cell>)/g)) {
      const volte = Math.min(+(attr.match(/number-columns-repeated="(\d+)"/)?.[1] || 1), 50);
      const testo = entita([...corpo.matchAll(/<text:p[^>]*>([\s\S]*?)<\/text:p>/g)].map(m => m[1].replace(/<[^>]+>/g, '')).join(' '));
      for (let i = 0; i < volte; i++) r.push(testo);
    }
    return r.slice(0, MAX_COLONNE);
  }).filter(r => r.some(c => c.trim())).slice(0, MAX_RIGHE);
}

export async function righeDaFile(nome, byte) {
  const est = estensione(nome);
  if (est === 'csv' || est === 'txt') return leggiCsv(new TextDecoder().decode(byte));
  if (est === 'xlsx') return xlsx(byte);
  if (est === 'ods') return ods(byte);
  throw new Errore('Formato non accettato: CSV, Excel (.xlsx) o OpenDocument (.ods). Un vecchio .xls va salvato come .xlsx.', 415);
}
