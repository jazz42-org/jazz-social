import { useId } from 'react';
// Loghi dei servizi, disegnati qui (niente file di terzi): 24x24, con il nome nel <title>. Come Loghi.jsx di JazzAsso.
// I disegni sono stringhe SVG fisse scritte in questo file: nessun dato arriva da fuori.
const S = ({ children, titolo, ...p }) => <svg viewBox="0 0 24 24" width="20" height="20" role="img" aria-label={titolo} {...p}><title>{titolo}</title>{children}</svg>;
const DISEGNI = {
  linkedin: ["LinkedIn", "<rect x=\"2\" y=\"2\" width=\"20\" height=\"20\" rx=\"3\" fill=\"#0a66c2\"/><circle cx=\"7.3\" cy=\"7.4\" r=\"1.5\" fill=\"#fff\"/><path d=\"M6 10h2.6v8H6zM10.6 10h2.5v1.2c.5-.8 1.4-1.4 2.7-1.4 2.2 0 3 1.4 3 3.6V18h-2.6v-4.1c0-1-.3-1.8-1.3-1.8s-1.7.7-1.7 1.9V18h-2.6z\" fill=\"#fff\"/>"],
  x: ["X", "<rect x=\"2\" y=\"2\" width=\"20\" height=\"20\" rx=\"4\" fill=\"#000\"/><path d=\"M6.5 6h3.2l2.6 3.6L15.4 6h1.9l-4.1 4.8L17.8 18h-3.2l-2.9-4-3.4 4H6.4l4.4-5.2z\" fill=\"#fff\"/>"],
  facebook: ["Facebook", "<circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"#1877f2\"/><path d=\"M13.2 22v-7h2.4l.4-2.8h-2.8v-1.8c0-.8.3-1.4 1.4-1.4H16V6.5c-.3 0-1.1-.1-2-.1-2.1 0-3.5 1.3-3.5 3.6v2.2H8.2V15h2.3v7z\" fill=\"#fff\"/>"],
  instagram: ["Instagram", "<defs><linearGradient id=\"ig\" x1=\"0\" y1=\"1\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#feda75\"/><stop offset=\".35\" stop-color=\"#fa7e1e\"/><stop offset=\".65\" stop-color=\"#d62976\"/><stop offset=\"1\" stop-color=\"#4f5bd5\"/></linearGradient></defs><rect x=\"2\" y=\"2\" width=\"20\" height=\"20\" rx=\"6\" fill=\"url(#ig)\"/><rect x=\"6\" y=\"6\" width=\"12\" height=\"12\" rx=\"3.6\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.6\"/><circle cx=\"12\" cy=\"12\" r=\"2.9\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.6\"/><circle cx=\"15.6\" cy=\"8.4\" r=\".9\" fill=\"#fff\"/>"],
  tiktok: ["TikTok", "<rect x=\"2\" y=\"2\" width=\"20\" height=\"20\" rx=\"5\" fill=\"#000\"/><path d=\"M13.6 5.5v8.6a2.6 2.6 0 1 1-2.6-2.6\" fill=\"none\" stroke=\"#25f4ee\" stroke-width=\"2\" transform=\"translate(-.6 -.4)\"/><path d=\"M13.6 5.5v8.6a2.6 2.6 0 1 1-2.6-2.6\" fill=\"none\" stroke=\"#fe2c55\" stroke-width=\"2\" transform=\"translate(.6 .4)\"/><path d=\"M13.6 5.5v8.6a2.6 2.6 0 1 1-2.6-2.6M13.6 5.5c.3 1.8 1.6 3 3.4 3.1\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\"/>"],
  canva: ["Canva", "<defs><linearGradient id=\"cv\" x1=\"0\" y1=\"1\" x2=\"1\" y2=\"0\"><stop offset=\"0\" stop-color=\"#00c4cc\"/><stop offset=\"1\" stop-color=\"#7d2ae8\"/></linearGradient></defs><circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"url(#cv)\"/><path d=\"M15.6 14.6a4.2 4.2 0 1 1 0-5.2\" fill=\"none\" stroke=\"#fff\" stroke-width=\"2\" stroke-linecap=\"round\"/>"],
  figma: ["Figma", "<path d=\"M12 2.5H9a3 3 0 0 0 0 6h3z\" fill=\"#f24e1e\"/><path d=\"M12 2.5h3a3 3 0 0 1 0 6h-3z\" fill=\"#ff7262\"/><path d=\"M12 8.5H9a3 3 0 0 0 0 6h3z\" fill=\"#a259ff\"/><circle cx=\"15\" cy=\"11.5\" r=\"3\" fill=\"#1abcfe\"/><path d=\"M12 14.5H9a3 3 0 1 0 3 3z\" fill=\"#0acf83\"/>"],
  claudedesign: ["Claude Design", "<rect x=\"2\" y=\"2\" width=\"20\" height=\"20\" rx=\"5\" fill=\"#f4efe3\" stroke=\"#d97757\"/><path d=\"M12 5.5v13M5.5 12h13M7.4 7.4l9.2 9.2M16.6 7.4l-9.2 9.2\" stroke=\"#d97757\" stroke-width=\"2\" stroke-linecap=\"round\"/>"],
  higgsfield: ["Higgsfield", "<rect x=\"2\" y=\"2\" width=\"20\" height=\"20\" rx=\"5\" fill=\"#111\"/><path d=\"M7 6v12M17 6v12M7 12h10\" stroke=\"#d4ff3a\" stroke-width=\"2.4\" stroke-linecap=\"round\"/>"],
  claude: ["Claude", "<circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"#d97757\"/><path d=\"M12 6v12M6 12h12M7.8 7.8l8.4 8.4M16.2 7.8l-8.4 8.4\" stroke=\"#fff\" stroke-width=\"1.8\" stroke-linecap=\"round\"/>"],
  openai: ["OpenAI", "<circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"#000\"/><path d=\"M12 6.5l4.8 2.75v5.5L12 17.5l-4.8-2.75v-5.5z\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.6\" stroke-linejoin=\"round\"/><path d=\"M12 6.5v5.5l4.8 2.75M7.2 9.25 12 12\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.2\"/>"],
  gemini: ["Gemini", "<defs><linearGradient id=\"gm\" x1=\"0\" y1=\"0\" x2=\"1\" y2=\"1\"><stop offset=\"0\" stop-color=\"#4285f4\"/><stop offset=\"1\" stop-color=\"#9b72cb\"/></linearGradient></defs><path d=\"M12 2c.6 5.3 4.7 9.4 10 10-5.3.6-9.4 4.7-10 10-.6-5.3-4.7-9.4-10-10 5.3-.6 9.4-4.7 10-10z\" fill=\"url(#gm)\"/>"],
  newsletter: ["Newsletter", "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linejoin=\"round\"><rect x=\"3.5\" y=\"6\" width=\"17\" height=\"12\" rx=\"1.5\"/><path d=\"M4 7l8 6 8-6\"/></g>"],
  file: ["Importa un file", "<path d=\"M6 2.5h8l4.5 4.5v14.5H6z\" fill=\"#fff\" stroke=\"#3d5a99\" stroke-width=\"1.4\"/><path d=\"M14 2.5V7h4.5M12 11v6M9.5 14.5 12 17l2.5-2.5\" fill=\"none\" stroke=\"#3d5a99\" stroke-width=\"1.4\" stroke-linecap=\"round\"/>"],
  ai: ["AI", "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linejoin=\"round\"><path d=\"M11 4l1.6 4.4L17 10l-4.4 1.6L11 16l-1.6-4.4L5 10l4.4-1.6z\"/><path d=\"M18 15l.6 1.4 1.4.6-1.4.6-.6 1.4-.6-1.4-1.4-.6 1.4-.6z\"/></g>"],
  postiz: ["Postiz", "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linejoin=\"round\"><path d=\"M20.5 3.5 3.5 10.5l6.5 2.5 2.5 6.5z\"/><path d=\"M10 13l4.5-4.5\"/></g>"],
  mano: ["A mano", "<g fill=\"none\" stroke=\"currentColor\" stroke-width=\"1.5\" stroke-linejoin=\"round\"><path d=\"M15.5 4.5l4 4L9 19H5v-4z\"/><path d=\"M13.5 6.5l4 4\"/></g>"],
  drive: ["Google Drive", "<path d=\"M8.5 3l-6 10.5 3.5 6 6-10.5z\" fill=\"#0f9d58\"/><path d=\"M15.5 3h-7l6 10.5h7z\" fill=\"#f4b400\"/><path d=\"M21.5 13.5h-12L6 19.5h12z\" fill=\"#4285f4\"/>"],
  sheets: ["Google Sheets", "<path d=\"M6 2.5h8.5L19 7v14.5H6z\" fill=\"#0f9d58\"/><path d=\"M14.5 2.5V7H19\" fill=\"#87ceac\"/><rect x=\"8.5\" y=\"10.5\" width=\"8\" height=\"7.5\" fill=\"#fff\"/><path d=\"M8.5 13h8M8.5 15.5h8M12 10.5v7.5\" stroke=\"#0f9d58\"/>"],
  excel: ["Excel", "<rect x=\"2\" y=\"3\" width=\"20\" height=\"18\" rx=\"2\" fill=\"#107c41\"/><path d=\"M7.5 8l4 8M11.5 8l-4 8\" stroke=\"#fff\" stroke-width=\"1.8\" stroke-linecap=\"round\"/><path d=\"M14 8h4.5M14 12h4.5M14 16h4.5\" stroke=\"#fff\" stroke-opacity=\".7\"/>"],
  jazz: ["JazzAsso", "<circle cx=\"12\" cy=\"12\" r=\"10\" fill=\"#14213d\"/><circle cx=\"12\" cy=\"12\" r=\"3.2\" fill=\"none\" stroke=\"#fff\" stroke-width=\"1.6\"/><circle cx=\"12\" cy=\"12\" r=\"6.6\" fill=\"none\" stroke=\"#fff\" stroke-opacity=\".35\"/>"],
};
DISEGNI.donor = ["JazzDonor", DISEGNI.jazz[1]]; // le app Jazz hanno la stessa icona, cambia solo il nome letto
export const LOGHI = {
  google: <S titolo="Google"><circle cx="12" cy="12" r="10" fill="#fff" stroke="#dadce0" /><path d="M17.6 12.2c0-.4 0-.8-.1-1.2H12v2.3h3.2a2.8 2.8 0 0 1-1.2 1.8v1.5h1.9c1.1-1 1.7-2.5 1.7-4.4z" fill="#4285f4" /><path d="M12 18c1.6 0 2.9-.5 3.9-1.4L14 15.1c-.5.4-1.2.6-2 .6-1.5 0-2.8-1-3.3-2.4H6.8v1.5A6 6 0 0 0 12 18z" fill="#34a853" /><path d="M8.7 13.3a3.6 3.6 0 0 1 0-2.6V9.2H6.8a6 6 0 0 0 0 5.6z" fill="#fbbc04" /><path d="M12 8.3c.9 0 1.6.3 2.2.9l1.7-1.7A6 6 0 0 0 6.8 9.2l1.9 1.5C9.2 9.3 10.5 8.3 12 8.3z" fill="#ea4335" /></S>,
  ...Object.fromEntries(Object.entries(DISEGNI).map(([k, [titolo, svg]]) => [k, <svg viewBox="0 0 24 24" width="20" height="20" role="img" aria-label={titolo} dangerouslySetInnerHTML={{ __html: `<title>${titolo}</title>${svg}` }} />])),
};
LOGHI["linkedin-page"] = LOGHI.linkedin; LOGHI["instagram-standalone"] = LOGHI.instagram;
// muto: accanto al nome scritto il logo è solo decorazione, così il lettore di schermo non ripete il nome.
const ALIAS = { 'linkedin-page': 'linkedin', 'instagram-standalone': 'instagram' };
// I disegni con un gradiente lo chiamano per nome: ogni copia ha il suo, perché un riferimento a una copia nascosta (il calendario su telefono) non si disegna.
export function Logo({ di, muto }) {
  const uid = useId().replace(/[^\w]/g, ''), d = DISEGNI[ALIAS[di] || di];
  const svg = d && d[1].includes('url(#')
    ? <svg viewBox="0 0 24 24" width="20" height="20" role="img" aria-label={d[0]} dangerouslySetInnerHTML={{ __html: `<title>${d[0]}</title>${d[1].replace(/id="(\w+)"/g, `id="$1${uid}"`).replace(/url\(#(\w+)\)/g, `url(#$1${uid})`)}` }} />
    : LOGHI[di] || LOGHI.jazz;
  return <span className="logo-canale" aria-hidden={muto || undefined}>{svg}</span>;
}
