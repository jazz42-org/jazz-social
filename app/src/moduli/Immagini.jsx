// Galleria dell'ente: immagini da usare nei post. Si caricano dal computer o da Google Drive, si rinominano, si tolgono.
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Errore, usePuoScrivere, caricaFile } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';

export default function Immagini() {
  const { org } = useOrg(), puo = usePuoScrivere();
  const percorso = `/org/${org.slug}/documenti?ambito=immagine`;
  const g = useDati(percorso, [org.slug]);
  const conn = useDati(`/org/${org.slug}/connettori`, [org.slug]);
  const conti = (conn.dati || []).filter(c => c.tipo.startsWith('google:')).map(c => c.email);
  const [stato, setStato] = useState(''), [errore, setErrore] = useState('');
  const fai = async (msg, f) => { setErrore(''); setStato(msg); try { await f(); } catch (e) { setErrore(e.message); } setStato(''); g.ricarica(); };
  const carica = lista => fai('Carico…', async () => { for (const f of lista) await caricaFile(percorso, f).catch(e => { throw new Error(`${f.name}: ${e.message}`); }); });
  const daDrive = () => {
    const link = prompt('Link dell\'immagine su Google Drive'); if (!link) return;
    const conto = conti.length > 1 ? prompt(`Con quale account? ${conti.join(', ')}`, conti[0]) : conti[0]; if (!conto) return;
    fai('Prendo l\'immagine da Drive…', () => api(`/org/${org.slug}/documenti/drive`, { metodo: 'POST', dati: { link, conto, ambito: 'immagine' } }));
  };
  const rinomina = x => { const n = prompt('Nuovo nome', x.nome.replace(/\.\w+$/, '')); if (n) fai('', () => api(`/org/${org.slug}/documenti/${x.id}/nome`, { metodo: 'PUT', dati: { nome: n } })); };
  const togli = x => confirm(`Togliere «${x.nome}» dalla galleria?`) && fai('', () => api(`/org/${org.slug}/documenti/${x.id}`, { metodo: 'DELETE' }));
  return (<>
    <Testata titolo="Immagini" sotto="La galleria dell'ente: JPEG, PNG o WebP fino a 20 MB. Instagram vuole JPEG."
      azioni={puo && <>{conti.length > 0 ? <button type="button" className="btn" onClick={daDrive}><Logo di="drive" />Da Google Drive</button>
        : <Link a="/impostazioni?sezione=collegamenti" className="btn btn--testo">Collega Google Drive</Link>}
        <label className="btn btn--primario">Carica<input type="file" hidden multiple accept=".jpg,.jpeg,.png,.webp" onChange={e => { carica([...e.target.files]); e.target.value = ''; }} /></label></>} />
    {stato && <p className="nastro" role="status">{stato}</p>}
    <Errore testo={errore} />
    <Stati stato={g} vuoto={<p>Nessuna immagine. Carica locandine, foto delle attività, il logo in versione social.</p>}>{lista =>
      <ul className="galleria">{lista.map(x => <li key={x.id} className="galleria__voce">
        <a href={`/api/org/${org.slug}/documenti/${x.id}/file?vedi`} target="_blank" rel="noreferrer"><img src={`/api/org/${org.slug}/documenti/${x.id}/file?vedi`} alt={x.nome} loading="lazy" /></a>
        <span className="galleria__nome">{x.nome}</span>
        {x.fonte !== 'caricato' && <span className="tabella__meta">da {x.fonte}</span>}
        {puo && <span className="azioni"><button type="button" className="btn btn--piccolo btn--testo" onClick={() => rinomina(x)}>Rinomina</button>
          <button type="button" className="btn btn--piccolo btn--testo btn--pericolo" onClick={() => togli(x)}>Togli</button></span>}
      </li>)}</ul>}</Stati>
  </>);
}
