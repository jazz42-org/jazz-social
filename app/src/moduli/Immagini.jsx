// Galleria dell'ente: immagini da usare nei post. Si caricano dal computer o da Google Drive, si rinominano, si tolgono.
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Errore, usePuoScrivere, caricaFile, Finestra, Campo, useModulo, Invia } from '../ui.jsx';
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
  const [drive, setDrive] = useState(false), [daRinominare, setDaRinominare] = useState(null);
  const togli = x => confirm(`Togliere «${x.nome}» dalla galleria?`) && fai('', () => api(`/org/${org.slug}/documenti/${x.id}`, { metodo: 'DELETE' }));
  return (<>
    <Testata titolo="Immagini" sotto="La galleria dell'ente: JPEG, PNG o WebP fino a 20 MB. Instagram vuole JPEG."
      azioni={puo && <>{conti.length > 0 ? <button type="button" className="btn" onClick={() => setDrive(true)}><Logo di="drive" />Da Google Drive</button>
        : <Link a="/impostazioni?sezione=collegamenti" className="btn btn--testo">Collega Google Drive</Link>}
        <label className="btn btn--primario">Carica<input type="file" hidden multiple accept=".jpg,.jpeg,.png,.webp" onChange={e => { carica([...e.target.files]); e.target.value = ''; }} /></label></>} />
    {stato && <p className="nastro" role="status">{stato}</p>}
    <Errore testo={errore} />
    <Stati stato={g} vuoto={<p>Nessuna immagine. Carica locandine, foto delle attività, il logo in versione social.</p>}>{lista =>
      <ul className="galleria">{lista.map(x => <li key={x.id} className="galleria__voce">
        <a href={`/api/org/${org.slug}/documenti/${x.id}/file?vedi`} target="_blank" rel="noreferrer"><img src={`/api/org/${org.slug}/documenti/${x.id}/file?vedi`} alt={x.nome} loading="lazy" /></a>
        <span className="galleria__nome">{x.nome}</span>
        {x.fonte !== 'caricato' && <span className="tabella__meta">da {x.fonte}</span>}
        {puo && <span className="azioni"><button type="button" className="btn btn--piccolo btn--testo" onClick={() => setDaRinominare(x)}>Rinomina</button>
          <button type="button" className="btn btn--piccolo btn--testo btn--pericolo" onClick={() => togli(x)}>Togli</button></span>}
      </li>)}</ul>}</Stati>
    <Finestra aperta={drive} chiudi={() => setDrive(false)} titolo="Prendi un'immagine da Google Drive">
      {drive && <DaDrive conti={conti} annulla={() => setDrive(false)} fatto={() => { setDrive(false); g.ricarica(); }} />}</Finestra>
    <Finestra aperta={!!daRinominare} chiudi={() => setDaRinominare(null)} titolo={daRinominare ? `Rinomina «${daRinominare.nome}»` : ''}>
      {daRinominare && <Rinomina x={daRinominare} annulla={() => setDaRinominare(null)} fatto={() => { setDaRinominare(null); g.ricarica(); }} />}</Finestra>
  </>);
}

function DaDrive({ conti, annulla, fatto }) {
  const { org } = useOrg();
  const m = useModulo({ link: '', conto: conti[0] }, async v => { await api(`/org/${org.slug}/documenti/drive`, { metodo: 'POST', dati: { ...v, ambito: 'immagine' } }); fatto(); });
  return (
    <form className="modulo" onSubmit={m.manda}>
      <Campo etichetta="Link dell'immagine" aiuto="In Drive: tasto destro sull'immagine, Condividi, Copia link."><input type="url" required autoFocus {...m.campo('link')} /></Campo>
      {conti.length > 1 && <Campo etichetta="Account Google"><select {...m.campo('conto')}>{conti.map(c => <option key={c}>{c}</option>)}</select></Campo>}
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Prendi l'immagine</Invia><button type="button" className="btn btn--testo" onClick={annulla}>Annulla</button></div>
    </form>);
}

function Rinomina({ x, annulla, fatto }) {
  const { org } = useOrg();
  const m = useModulo({ nome: x.nome.replace(/\.\w+$/, '') }, async v => { await api(`/org/${org.slug}/documenti/${x.id}/nome`, { metodo: 'PUT', dati: v }); fatto(); });
  return (
    <form className="modulo" onSubmit={m.manda}>
      <Campo etichetta="Nuovo nome" aiuto="L'estensione resta quella del file."><input required maxLength={120} autoFocus {...m.campo('nome')} /></Campo>
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Salva</Invia><button type="button" className="btn btn--testo" onClick={annulla}>Annulla</button></div>
    </form>);
}
