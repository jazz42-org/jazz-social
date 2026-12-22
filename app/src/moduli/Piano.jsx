// Piano editoriale: calendario del mese (agenda su telefono) o tabella, la scheda di un post o di una newsletter, la proposta del mese con l'AI.
import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';
import { usePercorso, impostaParametro, Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Campo, Finestra, useModulo, Errore, Invia, usePuoScrivere, Scrive } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';
import { STATI, CANALI, LIMITI, grigliaMese, daCompletare } from '../../../logica/piano.js';

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];
const COLORE = { idea: 'grigio', bozza: 'giallo', approvare: 'arancio', programmato: 'blu', pubblicato: 'verde', errore: 'rosso' };
export const Stato = ({ s }) => <span className={`tag tag--${COLORE[s]}`}>{STATI[s]}</span>;
export const Canali = ({ c }) => c.tipo === 'newsletter' ? <Logo di="newsletter" /> : <span className="canali">{c.canali.map(k => <Logo key={k} di={k} />)}</span>;
const oggiRoma = () => new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' });
const meseDi = p => /^\d{4}-\d{2}$/.test(p || '') ? p : oggiRoma().slice(0, 7);
const sposta = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const ora = q => q ? q.slice(11, 16) : '';
const giornoBreve = q => q ? `${+q.slice(8, 10)} ${MESI[+q.slice(5, 7) - 1].slice(0, 3)}${q.slice(11) ? `, ${ora(q)}` : ''}` : 'Senza data';
const giornoLungo = q => new Date(`${q}T12:00`).toLocaleDateString('it-IT', { weekday: 'long', day: 'numeric', month: 'long' });
// Oggi si propone l'ora dopo (mai un orario già passato), gli altri giorni le 10.
const orarioProposto = q => {
  if (q !== oggiRoma()) return `${q}T10:00`;
  const h = +new Date().toLocaleTimeString('it-IT', { timeZone: 'Europe/Rome', hour: '2-digit', hour12: false }).slice(0, 2);
  return `${q}T${String(Math.min(h + 1, 23)).padStart(2, '0')}:00`;
};

export default function Piano() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const mese = meseDi(parametri.get('mese')), vista = parametri.get('vista') === 'tabella' ? 'tabella' : 'calendario';
  const d = useDati(`/org/${org.slug}/contenuti?da=${mese}-01&a=${sposta(mese, 1)}-01`, [org.slug]);
  const aperto = parametri.get('apri'), [nuovo, setNuovo] = useState(null), [ai, setAi] = useState(false), [nome, setNome] = useState('');
  const chiudi = () => { setNuovo(null); setNome(''); impostaParametro('apri', ''); d.ricarica(); };
  const guardia = useRef('');
  const nuovoIl = q => setNuovo({ tipo: 'post', quando: orarioProposto(q) });
  return (<>
    <Testata titolo="Piano editoriale" sotto={`${MESI[+mese.slice(5) - 1]} ${mese.slice(0, 4)}: post e newsletter nello stesso calendario.`}
      azioni={<Scrive><button type="button" className="btn" onClick={() => setAi(true)}><Logo di="ai" />Proponi il piano</button>
        <button type="button" className="btn btn--primario" onClick={() => nuovoIl(mese === meseDi() ? oggiRoma() : `${mese}-01`)}>Nuovo post</button></Scrive>} />
    <div className="barra-piano">
      <div className="schede" role="tablist" aria-label="Viste del piano">
        {[['calendario', 'Calendario'], ['tabella', 'Tabella']].map(([k, n]) => <button key={k} type="button" role="tab" className="scheda" aria-selected={vista === k} onClick={() => impostaParametro('vista', k === 'tabella' ? k : '')}>{n}</button>)}
      </div>
      <div className="mese">
        <button type="button" className="btn btn--piccolo" onClick={() => impostaParametro('mese', sposta(mese, -1))} aria-label="Mese prima">‹</button>
        <strong>{MESI[+mese.slice(5) - 1]} {mese.slice(0, 4)}</strong>
        <button type="button" className="btn btn--piccolo" onClick={() => impostaParametro('mese', sposta(mese, 1))} aria-label="Mese dopo">›</button>
        {mese !== meseDi() && <button type="button" className="btn btn--piccolo btn--testo" onClick={() => impostaParametro('mese', '')}>Oggi</button>}
      </div>
    </div>
    {/* Il calendario si vede anche vuoto: per questo la lista passa dentro un oggetto. Su telefono lo sostituisce l'agenda. */}
    <Stati stato={{ ...d, dati: d.dati && { lista: d.dati } }} vuoto={null}>{({ lista }) => vista === 'tabella'
      ? (lista.length ? <Tabella lista={lista} /> : <div className="vuoto"><p>Nessun contenuto in questo mese: crea un post o fai proporre il piano all'AI.</p></div>)
      : <><Calendario mese={mese} lista={lista} nuovo={nuovoIl} /><Agenda lista={lista} /></>}</Stati>
    <Finestra aperta={!!aperto || !!nuovo} chiudi={chiudi} titolo={nuovo ? (nuovo.tipo === 'newsletter' ? 'Nuova newsletter' : 'Nuovo post') : nome || 'Post'} larga guardia={guardia}>
      <Scheda id={aperto} iniziali={nuovo} chiudi={chiudi} nome={setNome} guardia={guardia} creato={id => { setNuovo(null); impostaParametro('apri', id); }} />
    </Finestra>
    <Finestra aperta={ai} chiudi={() => setAi(false)} titolo="Proponi il piano del mese">
      <ProponiPiano mese={mese} annulla={() => setAi(false)} fatto={() => { setAi(false); d.ricarica(); }} /></Finestra>
  </>);
}

// Lo stato si legge dal colore, dalla legenda sotto e, per chi usa il lettore di schermo, dalla parola nascosta. Il "!" segna cosa va sistemato prima di programmare.
const Voce = ({ c, className }) => (
  <button type="button" className={`${className} tag--${COLORE[c.stato]}`} title={`${STATI[c.stato]}${c.blocchi ? ', da sistemare' : ''}: ${c.titolo}`} onClick={() => impostaParametro('apri', c.id)}>
    {c.blocchi > 0 && <span className="voce__blocco" aria-hidden="true">!</span>}
    <Canali c={c} /><span className="voce__titolo">{ora(c.quando)} {c.titolo}</span><span className="visually-hidden">, {STATI[c.stato]}{c.blocchi > 0 && ', da sistemare'}</span></button>);

function Calendario({ mese, lista, nuovo }) {
  const oggi = oggiRoma(), puo = usePuoScrivere();
  const perGiorno = q => lista.filter(c => c.quando?.slice(0, 10) === q);
  return (<div className="calendario-mese">
    <table className="calendario"><thead><tr>{GIORNI.map(g => <th key={g} scope="col">{g}</th>)}</tr></thead>
      <tbody>{grigliaMese(+mese.slice(0, 4), +mese.slice(5)).map((s, i) => <tr key={i}>{s.map((q, j) => <td key={j} className={q === oggi ? 'calendario__oggi' : ''}>
        {q && <><span className="calendario__giorno">{+q.slice(8)}</span>
          {perGiorno(q).map(c => <Voce key={c.id} c={c} className="calendario__post" />)}
          {puo && <button type="button" className="calendario__aggiungi" onClick={() => nuovo(q)} aria-label={`Nuovo post il ${+q.slice(8)}`}>+</button>}</>}
      </td>)}</tr>)}</tbody></table>
    <p className="legenda"><span className="tabella__meta">Stati:</span>{['idea', 'bozza', 'approvare', 'programmato', 'pubblicato', 'errore'].map(s => <Stato key={s} s={s} />)}
      <span className="tabella__meta"><span className="voce__blocco" aria-hidden="true">!</span> da sistemare</span></p>
  </div>);
}

// Su telefono: i giorni con qualcosa, uno sotto l'altro.
function Agenda({ lista }) {
  const giorni = [...new Set(lista.filter(c => c.quando).map(c => c.quando.slice(0, 10)))].sort(), senza = lista.filter(c => !c.quando);
  if (!giorni.length && !senza.length) return <div className="agenda vuoto"><p>Nessun contenuto in questo mese: crea un post o fai proporre il piano all'AI.</p></div>;
  const gruppo = (titolo, voci) => <li key={titolo}><h2 className="agenda__giorno">{titolo}</h2>
    {voci.map(c => <div key={c.id} className="agenda__riga"><Voce c={c} className="agenda__post" /><Stato s={c.stato} /></div>)}</li>;
  return <ul className="agenda">{giorni.map(q => gruppo(giornoLungo(q), lista.filter(c => c.quando?.slice(0, 10) === q)))}{senza.length > 0 && gruppo('Senza data', senza)}</ul>;
}

function Tabella({ lista }) {
  return (
    <table className="tabella">
      <thead><tr><th>Quando</th><th>Canali</th><th>Titolo</th><th>Stato</th><th>Responsabile</th></tr></thead>
      <tbody>{lista.map(c => <tr key={c.id} className="riga--cliccabile" onClick={() => impostaParametro('apri', c.id)}>
        <td>{giornoBreve(c.quando)}</td><td><Canali c={c} /></td>
        <td><button type="button" className="btn btn--testo tabella__titolo" onClick={() => impostaParametro('apri', c.id)}>{c.titolo}</button>{c.errore && <span className="tabella__meta">{c.errore}</span>}</td>
        <td><Stato s={c.stato} />{c.blocchi > 0 && <> <span className="tag tag--rosso">Da sistemare</span></>}</td><td>{c.responsabile || '—'}</td></tr>)}</tbody>
    </table>);
}

// La scheda: dati del contenuto, azioni di stato, AI, note. La stessa per post e newsletter.
export function Scheda({ id, iniziali, chiudi, creato, nome, guardia }) {
  const { org } = useOrg();
  const c = useDati(id ? `/org/${org.slug}/contenuti/${id}` : null, [id]);
  useEffect(() => { if (c.dati) nome?.(c.dati.titolo); }, [c.dati?.titolo]);
  if (id && !c.dati) return <Stati stato={c} vuoto={null}>{() => null}</Stati>;
  return <Modulo key={c.dati?.id || 'nuovo'} c={c.dati} iniziali={iniziali} ricarica={c.ricarica} chiudi={chiudi} creato={creato} guardia={guardia} />;
}

// I campi che il modulo può cambiare: se differiscono dal salvato, il modulo ha modifiche non salvate.
const CAMPI = ['tipo', 'titolo', 'testo', 'canali', 'account', 'quando', 'link', 'immagini', 'responsabile_id', 'oggetto', 'anteprima', 'lista_id', 'firma_id', 'campagna'];
const norma = x => Array.isArray(x) ? JSON.stringify(x) : String(x ?? '');

function Modulo({ c, iniziali, ricarica, chiudi, creato, guardia }) {
  const { org } = useOrg(), puo = usePuoScrivere();
  const fermo = c && ['programmato', 'pubblicato'].includes(c.stato);
  const m = useModulo({ tipo: 'post', canali: [], account: [], immagini: [], titolo: '', testo: '', ...iniziali, ...c }, async v => {
    const fatto = await api(c ? `/org/${org.slug}/contenuti/${c.id}` : `/org/${org.slug}/contenuti`, { metodo: c ? 'PUT' : 'POST', dati: v });
    if (c) ricarica(); else creato(fatto.id);
  });
  const persone = useDati(`/org/${org.slug}/persone-app`, [org.slug]);
  const newsletter = m.v.tipo === 'newsletter';
  // Gli account collegati in Postiz: dicono quali canali sono pronti e, se un social ne ha più di uno, su quali pubblicare.
  const collegati = useDati(newsletter ? null : `/org/${org.slug}/postiz/canali`, [newsletter, org.slug]);
  const diCanale = k => (collegati.dati || []).filter(i => i.attivo && (i.tipo === k || (k === 'instagram' && i.tipo === 'instagram-standalone')));
  const pronto = k => !collegati.dati || diCanale(k).length > 0;
  const conto = id => m.cambia('account', m.v.account.includes(id) ? m.v.account.filter(x => x !== id) : [...m.v.account, id]);
  const liste = useDati(newsletter ? `/org/${org.slug}/liste` : null, [newsletter]), firme = useDati(newsletter ? `/org/${org.slug}/firme` : null, [newsletter]);
  const [errore, setErrore] = useState(''), [attesa, setAttesa] = useState('');
  const sporco = !!c && !fermo && CAMPI.some(k => norma(m.v[k]) !== norma(c[k]));
  // La finestra chiede conferma prima di chiudere se qualcosa andrebbe perso.
  const daPerdere = sporco || (!c && !!(m.v.titolo || m.v.testo));
  useEffect(() => { if (guardia) guardia.current = daPerdere ? `Chiudere senza salvare «${m.v.titolo || 'il nuovo contenuto'}»? Le modifiche si perdono.` : ''; }, [daPerdere, m.v.titolo]);
  // Le azioni di stato salvano prima le modifiche: si approva sempre quello che si vede.
  const azione = async (nome, f) => {
    setErrore(''); setAttesa(nome);
    try { if (sporco) await api(`/org/${org.slug}/contenuti/${c.id}`, { metodo: 'PUT', dati: m.v }); await f(); ricarica(); } catch (e) { setErrore(e.message); ricarica(); } finally { setAttesa(''); }
  };
  const stato = s => azione(s, () => api(`/org/${org.slug}/contenuti/${c.id}/stato`, { metodo: 'POST', dati: { stato: s } }));
  const scriviAi = () => azione('ai', async () => {
    const r = await api(`/org/${org.slug}/ai/testo`, { metodo: 'POST', dati: { richiesta: `${m.v.titolo}${m.v.testo ? `\n\nTraccia o bozza da migliorare:\n${m.v.testo}` : ''}`, canali: newsletter ? ['newsletter'] : m.v.canali } });
    m.cambia('testo', r.testo);
  });
  const togli = async () => { if (!confirm(`Cancellare «${c.titolo}»?${c.stato === 'programmato' ? ' Viene ritirato anche dalla programmazione.' : ''} Non si può annullare.`)) return; await api(`/org/${org.slug}/contenuti/${c.id}`, { metodo: 'DELETE' }); chiudi(); };
  const canale = k => m.cambia('canali', m.v.canali.includes(k) ? m.v.canali.filter(x => x !== k) : [...m.v.canali, k]);
  const mancano = daCompletare(m.v.testo);

  // Problemi che solo il browser conosce (canali e account in Postiz); quelli del testo li calcola il server sul salvato.
  const scelti = k => { const tutti = diCanale(k), s = tutti.filter(i => m.v.account.includes(i.id)); return s.length ? s : tutti.length === 1 ? tutti : []; };
  const spenti = newsletter ? [] : m.v.canali.filter(k => !pronto(k)).map(k => CANALI[k]);
  const avvisi = newsletter ? [] : [
    ...(spenti.length ? [<>{spenti.join(', ')} {spenti.length === 1 ? 'non è collegato' : 'non sono collegati'}: <Link a="/impostazioni?sezione=collegamenti">collegali in Collegamenti</Link>, oppure toglili dai canali.</>] : []),
    ...m.v.canali.filter(k => pronto(k) && collegati.dati && !scelti(k).length).map(k => `Scegli su quale account ${CANALI[k]} pubblicare.`)];
  const problemi = [...avvisi, ...(sporco ? [] : c?.problemi || [])];
  const lista = (liste.dati || []).find(l => String(l.id) === String(m.v.lista_id));
  const dove = m.v.canali.map(k => { const a = scelti(k); return a.length ? `${CANALI[k]} (${a.map(i => i.nome).join(', ')})` : CANALI[k]; }).join(', ');
  const subito = () => confirm(newsletter
    ? `Mandare «${m.v.oggetto || m.v.titolo}» adesso ${lista ? `a ${lista.attivi} ${lista.attivi === 1 ? 'persona' : 'persone'} della lista «${lista.nome}»` : 'alla lista scelta'}? Non si può annullare.`
    : `Pubblicare «${m.v.titolo}» adesso su ${dove}?${c.stato === 'approvare' ? ' Lo approvi e salta la programmazione.' : ''} Non si può annullare.`)
    && azione('ora', () => api(`/org/${org.slug}/contenuti/${c.id}/ora`, { metodo: 'POST' }));
  const altri = !!c?.approva_altri; // l'ha mandato in approvazione questa persona: approva qualcun altro
  const bloccato = !!attesa || avvisi.length > 0 || altri;
  const principale = { idea: 'bozza', errore: 'bozza', bozza: 'approvare' }[c?.stato];

  return (
    <div className={'scheda-post' + (c ? '' : ' scheda-post--nuova')}>
      <form className="modulo scheda-post__modulo" onSubmit={m.manda}>
        <fieldset disabled={!puo || fermo} className="modulo">
          {!c && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Tipo</legend>
            {[['post', 'Post sui social'], ['newsletter', 'Newsletter']].map(([k, n]) => <label key={k} className="scelta"><input type="radio" checked={m.v.tipo === k} onChange={() => m.cambia('tipo', k)} />{n}</label>)}</fieldset>}
          <Campo etichetta="Titolo" aiuto="Si vede solo qui, nel piano."><input {...m.campo('titolo', { required: true, maxLength: 200 })} /></Campo>
          {!newsletter && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Canali</legend>
            {Object.entries(CANALI).map(([k, n]) => <label key={k} className={'scelta' + (pronto(k) ? '' : ' scelta--spenta')}><input type="checkbox" checked={m.v.canali.includes(k)} onChange={() => canale(k)} /><Logo di={k} muto />{n}
              {!pronto(k) && <span className="tabella__meta">da collegare</span>}</label>)}
            {Object.keys(CANALI).some(k => !pronto(k)) && <p className="tabella__meta scelte__nota">I canali si collegano in <Link a="/impostazioni?sezione=collegamenti">Impostazioni, Collegamenti</Link>. Puoi preparare il post anche prima.</p>}</fieldset>}
          {!newsletter && m.v.canali.filter(k => diCanale(k).length > 1).map(k => <fieldset key={k} className="scelte scelte--riga"><legend className="campo__etichetta">Account {CANALI[k]}</legend>
            {diCanale(k).map(i => <label key={i.id} className="scelta"><input type="checkbox" checked={m.v.account.includes(i.id)} onChange={() => conto(i.id)} />{i.nome}</label>)}
            {!diCanale(k).some(i => m.v.account.includes(i.id)) && <span className="errore-campo">Scegline almeno uno.</span>}</fieldset>)}
          {newsletter && <div className="griglia-campi">
            <Campo etichetta="Oggetto dell'email"><input {...m.campo('oggetto', { maxLength: 200 })} /></Campo>
            <Campo etichetta="Lista" aiuto={liste.dati && !liste.dati.length ? 'Crea prima una lista in Contatti.' : 'Ricevono solo i contatti attivi, cioè con il consenso.'}>
              <select {...m.campo('lista_id')}><option value="">Scegli…</option>{(liste.dati || []).map(l => <option key={l.id} value={l.id}>{l.nome} ({l.attivi} attivi)</option>)}</select></Campo>
            <Campo etichetta="Firma"><select {...m.campo('firma_id')}><option value="">Nessuna</option>{(firme.dati || []).map(f => <option key={f.id} value={f.id}>{f.nome}{f.predefinita ? ' (predefinita)' : ''}</option>)}</select></Campo>
          </div>}
          <Campo etichetta="Testo" aiuto={<>{mancano.length > 0 && <span className="errore-campo">Da completare: {mancano.join(', ')}. </span>}
            {!newsletter && m.v.canali.filter(k => LIMITI[k]).map(k => <span key={k} className={m.v.testo.length > LIMITI[k] ? 'errore-campo' : ''}>{CANALI[k]} {m.v.testo.length}/{LIMITI[k]}. </span>)}</>}>
            <textarea rows={7} {...m.campo('testo', { maxLength: 100000 })} /></Campo>
          <div className="griglia-campi">
            <Campo etichetta="Quando" aiuto="Ora italiana."><input type="datetime-local" {...m.campo('quando')} /></Campo>
            <Campo etichetta="Responsabile"><select {...m.campo('responsabile_id')}><option value="">—</option>{(persone.dati || []).map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select></Campo>
          </div>
          {!newsletter && <SceltaImmagini scelte={m.v.immagini} cambia={x => m.cambia('immagini', x)} />}
          <details className="dettagli altro" open={!!(m.v.link || m.v.campagna)}><summary>Link e campagna</summary>
            <div className="griglia-campi">
              <Campo etichetta="Link" aiuto="Si aggiunge in fondo al testo, con un link breve per canale che conta i clic. Inizia con https://"><input type="url" {...m.campo('link', { maxLength: 500 })} /></Campo>
              <Campo etichetta="Campagna" aiuto="Raggruppa i clic in Risultati. Se è vuota si usa il titolo."><input {...m.campo('campagna', { maxLength: 60 })} /></Campo>
            </div></details>
          <Errore testo={m.errore} />
          {puo && !fermo && <div className="modulo__azioni">
            {c ? <button className="btn" disabled={m.attesa}>{m.attesa ? 'Un momento…' : 'Salva'}</button> : <Invia attesa={m.attesa}>Crea</Invia>}
            <button type="button" className="btn" onClick={scriviAi} disabled={!!attesa || !m.v.titolo}><Logo di="ai" />{attesa === 'ai' ? 'Scrivo…' : m.v.testo ? 'Migliora con l\'AI' : 'Scrivi con l\'AI'}</button>
            {sporco && <span className="tabella__meta">Modifiche non salvate: si salvano anche cambiando stato.</span>}</div>}
        </fieldset>
      </form>
      {c && <aside className="scheda-post__lato" aria-label="Stato e azioni">
        <p><Stato s={c.stato} /></p>
        {c.errore && <p className="errore-campo">{c.errore}</p>}
        {c.esito?.link?.filter(l => /^https?:\/\//.test(l)).map(l => <p key={l}><a href={l} target="_blank" rel="noreferrer">Vedi il post pubblicato</a></p>)}
        {c.esito?.inviate != null && <p className="tabella__meta">Inviata a {c.esito.inviate} persone.</p>}
        {c.mandato_nome && c.stato === 'approvare' && <p className="tabella__meta">Mandato in approvazione da {c.mandato_nome}.</p>}
        {c.approvato_nome && ['programmato', 'pubblicato', 'errore'].includes(c.stato) && <p className="tabella__meta">Approvato da {c.approvato_nome}.</p>}
        <div aria-live="polite">{problemi.length > 0 && !fermo && <><p className="problemi__titolo">Da sistemare prima di programmare</p><ul className="problemi">{problemi.map((p, i) => <li key={i}>{p}</li>)}</ul></>}</div>
        {altri && <p className="tabella__meta">Lo approva un'altra persona: l'hai mandato tu in approvazione.</p>}
        {puo && <div className="azioni azioni--colonna">
          {['idea', 'errore'].includes(c.stato) && <button type="button" className={'btn' + (principale === 'bozza' ? ' btn--primario' : '')} onClick={() => stato('bozza')} disabled={!!attesa}>{attesa === 'bozza' ? 'Un momento…' : 'Diventa bozza'}</button>}
          {['idea', 'bozza'].includes(c.stato) && <button type="button" className={'btn' + (principale === 'approvare' ? ' btn--primario' : '')} onClick={() => stato('approvare')} disabled={!!attesa}>{attesa === 'approvare' ? 'Un momento…' : 'Manda in approvazione'}</button>}
          {c.stato === 'approvare' && <button type="button" className="btn btn--primario" onClick={() => stato('programmato')} disabled={bloccato}>{attesa === 'programmato' ? 'Programmo…' : 'Approva e programma'}</button>}
          {c.stato === 'approvare' && <button type="button" className="btn btn--testo" onClick={subito} disabled={bloccato}>{attesa === 'ora' ? 'Pubblico…' : newsletter ? 'Approva e manda subito' : 'Approva e pubblica subito'}</button>}
          {c.stato === 'programmato' && <button type="button" className="btn" onClick={subito} disabled={!!attesa}>{attesa === 'ora' ? 'Pubblico…' : newsletter ? 'Manda ora' : 'Pubblica ora'}</button>}
          {['approvare', 'programmato', 'errore'].includes(c.stato) && <button type="button" className="btn btn--testo" onClick={() => stato('bozza')} disabled={!!attesa}>{c.stato === 'programmato' ? 'Ritira e riporta in bozza' : 'Riporta in bozza'}</button>}
        </div>}
        {puo && <div className="azioni__pericolo"><button type="button" className="btn btn--testo btn--pericolo" onClick={togli}>Cancella</button></div>}
        <Errore testo={errore} />
      </aside>}
      {c && <Note c={c} ricarica={ricarica} />}
    </div>);
}

// Immagini dalla galleria (e dalla memoria): si scelgono con un clic.
function SceltaImmagini({ scelte, cambia }) {
  const { org } = useOrg();
  const g = useDati(`/org/${org.slug}/documenti?ambito=immagine`, [org.slug]);
  const tutte = g.dati || [];
  return (
    <fieldset className="modulo"><legend className="campo__etichetta">Immagini</legend>
      {!tutte.length ? <p className="tabella__meta">Nessuna immagine: caricale in <Link a="/immagini">Immagini</Link>.</p> :
        <div className="galleria galleria--piccola">{tutte.map(x => <label key={x.id} className="galleria__voce">
          <input type="checkbox" checked={scelte.includes(x.id)} onChange={e => cambia(e.target.checked ? [...scelte, x.id] : scelte.filter(k => k !== x.id))} />
          <img src={`/api/org/${org.slug}/documenti/${x.id}/file?vedi`} alt="" loading="lazy" /><span>{x.nome}</span></label>)}</div>}
    </fieldset>);
}

function Note({ c, ricarica }) {
  const { org } = useOrg();
  const m = useModulo({ testo: '' }, async v => { await api(`/org/${org.slug}/contenuti/${c.id}/note`, { metodo: 'POST', dati: v }); m.setV({ testo: '' }); ricarica(); });
  return (
    <section className="note scheda-post__note"><h3>Note</h3>
      {c.note.length ? <ul>{c.note.map(n => <li key={n.id}><strong>{n.nome || '—'}</strong> {n.testo}</li>)}</ul> : <p className="tabella__meta">Nessuna nota.</p>}
      <Scrive><form onSubmit={m.manda} className="modulo"><Campo etichetta="Aggiungi una nota"><textarea rows={2} maxLength={2000} required {...m.campo('testo')} /></Campo>
        <Errore testo={m.errore} /><div className="modulo__azioni"><button className="btn" disabled={m.attesa}>{m.attesa ? 'Un momento…' : 'Aggiungi'}</button></div></form></Scrive>
    </section>);
}

function ProponiPiano({ mese, fatto, annulla }) {
  const { org } = useOrg();
  const m = useModulo({ quanti: 8, canali: ['facebook', 'instagram'], temi: '' }, async v => { await api(`/org/${org.slug}/ai/piano`, { metodo: 'POST', dati: { ...v, mese } }); fatto(); });
  return (
    <form className="modulo" onSubmit={m.manda}>
      <p className="tabella__meta">L'AI scrive le idee nello stile dell'ente e con la sua memoria. Nascono come «Idea»: le decidi tu, una per una.</p>
      <Campo etichetta="Temi e appuntamenti del mese" aiuto="Per esempio: corso di teatro dal 15, raccolta fondi per la sede, giornata della memoria."><textarea rows={3} maxLength={2000} {...m.campo('temi')} /></Campo>
      <Campo etichetta="Quanti post"><input type="number" min={1} max={20} {...m.campo('quanti')} /></Campo>
      <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Canali</legend>
        {Object.entries(CANALI).map(([k, n]) => <label key={k} className="scelta"><input type="checkbox" checked={m.v.canali.includes(k)} onChange={e => m.cambia('canali', e.target.checked ? [...m.v.canali, k] : m.v.canali.filter(x => x !== k))} /><Logo di={k} muto />{n}</label>)}</fieldset>
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Proponi</Invia><button type="button" className="btn btn--testo" onClick={annulla}>Annulla</button></div>
    </form>);
}
