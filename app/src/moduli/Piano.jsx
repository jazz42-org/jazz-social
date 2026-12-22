// Piano editoriale: calendario del mese o tabella, la scheda di un post o di una newsletter, la proposta del mese con l'AI.
import { useState } from 'react';
import { api } from '../api.js';
import { usePercorso, impostaParametro } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Campo, Finestra, useModulo, Errore, Invia, usePuoScrivere, Scrive } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';
import { STATI, CANALI, LIMITI, grigliaMese, daCompletare } from '../../../logica/piano.js';

const MESI = ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'];
const GIORNI = ['lun', 'mar', 'mer', 'gio', 'ven', 'sab', 'dom'];
const COLORE = { idea: 'grigio', bozza: 'giallo', approvare: 'arancio', programmato: 'blu', pubblicato: 'verde', errore: 'rosso' };
export const Stato = ({ s }) => <span className={`tag tag--${COLORE[s]}`}>{STATI[s]}</span>;
export const Canali = ({ c }) => c.tipo === 'newsletter' ? <Logo di="newsletter" /> : <span className="canali">{c.canali.map(k => <Logo key={k} di={k} />)}</span>;
const meseDi = p => /^\d{4}-\d{2}$/.test(p || '') ? p : new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' }).slice(0, 7);
const sposta = (m, n) => { const d = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5) - 1 + n, 1)); return d.toISOString().slice(0, 7); };
const ora = q => q ? q.slice(11, 16) : '';
const giornoBreve = q => q ? `${+q.slice(8, 10)} ${MESI[+q.slice(5, 7) - 1].slice(0, 3)}${q.slice(11) ? `, ${ora(q)}` : ''}` : 'Senza data';

export default function Piano() {
  const { org } = useOrg();
  const { parametri } = usePercorso();
  const mese = meseDi(parametri.get('mese')), vista = parametri.get('vista') === 'tabella' ? 'tabella' : 'calendario';
  const d = useDati(`/org/${org.slug}/contenuti?da=${mese}-01&a=${sposta(mese, 1)}-01`, [org.slug]);
  const aperto = parametri.get('apri'), [nuovo, setNuovo] = useState(null), [ai, setAi] = useState(false);
  const chiudi = () => { setNuovo(null); impostaParametro('apri', ''); d.ricarica(); };
  return (<>
    <Testata titolo="Piano editoriale" sotto={`${MESI[+mese.slice(5) - 1]} ${mese.slice(0, 4)}: post e newsletter nello stesso calendario.`}
      azioni={<Scrive><button type="button" className="btn" onClick={() => setAi(true)}><Logo di="ai" />Proponi il piano</button>
        <button type="button" className="btn btn--primario" onClick={() => setNuovo({ tipo: 'post', quando: `${mese}-${mese === meseDi() ? new Date().toISOString().slice(8, 10) : '01'}T10:00` })}>Nuovo post</button></Scrive>} />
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
    {/* Il calendario si vede anche vuoto: per questo la lista passa dentro un oggetto. */}
    <Stati stato={{ ...d, dati: d.dati && { lista: d.dati } }} vuoto={null}>{({ lista }) => vista === 'tabella'
      ? (lista.length ? <Tabella lista={lista} /> : <div className="vuoto"><p>Nessun contenuto in questo mese. Crea un post o fai proporre il piano all'AI.</p></div>)
      : <Calendario mese={mese} lista={lista} nuovo={q => setNuovo({ tipo: 'post', quando: `${q}T10:00` })} />}</Stati>
    <Finestra aperta={!!aperto || !!nuovo} chiudi={chiudi} titolo={nuovo ? (nuovo.tipo === 'newsletter' ? 'Nuova newsletter' : 'Nuovo post') : 'Contenuto'} larga>
      <Scheda id={aperto} iniziali={nuovo} chiudi={chiudi} creato={id => { setNuovo(null); impostaParametro('apri', id); }} />
    </Finestra>
    <Finestra aperta={ai} chiudi={() => setAi(false)} titolo="Proponi il piano del mese"><ProponiPiano mese={mese} fatto={() => { setAi(false); d.ricarica(); }} /></Finestra>
  </>);
}

function Calendario({ mese, lista, nuovo }) {
  const oggi = new Date().toLocaleDateString('sv-SE', { timeZone: 'Europe/Rome' }), puo = usePuoScrivere();
  const perGiorno = q => lista.filter(c => c.quando?.slice(0, 10) === q);
  return (
    <table className="calendario"><thead><tr>{GIORNI.map(g => <th key={g} scope="col">{g}</th>)}</tr></thead>
      <tbody>{grigliaMese(+mese.slice(0, 4), +mese.slice(5)).map((s, i) => <tr key={i}>{s.map((q, j) => <td key={j} className={q === oggi ? 'calendario__oggi' : ''}>
        {q && <><span className="calendario__giorno">{+q.slice(8)}</span>
          {perGiorno(q).map(c => <button key={c.id} type="button" className={`calendario__post calendario__post--${c.stato}`} onClick={() => impostaParametro('apri', c.id)}>
            <Canali c={c} /><span>{ora(c.quando)} {c.titolo}</span></button>)}
          {puo && <button type="button" className="calendario__aggiungi" onClick={() => nuovo(q)} aria-label={`Nuovo post il ${+q.slice(8)}`}>+</button>}</>}
      </td>)}</tr>)}</tbody></table>);
}

function Tabella({ lista }) {
  return (
    <table className="tabella">
      <thead><tr><th>Quando</th><th>Canali</th><th>Titolo</th><th>Stato</th><th>Responsabile</th></tr></thead>
      <tbody>{lista.map(c => <tr key={c.id} className="riga--cliccabile" onClick={() => impostaParametro('apri', c.id)}>
        <td>{giornoBreve(c.quando)}</td><td><Canali c={c} /></td>
        <td><button type="button" className="btn btn--testo" onClick={() => impostaParametro('apri', c.id)}>{c.titolo}</button>{c.errore && <span className="tabella__meta">{c.errore}</span>}</td>
        <td><Stato s={c.stato} /></td><td>{c.responsabile || '—'}</td></tr>)}</tbody>
    </table>);
}

// La scheda: dati del contenuto, azioni di stato, AI, note. La stessa per post e newsletter.
export function Scheda({ id, iniziali, chiudi, creato }) {
  const { org } = useOrg();
  const c = useDati(id ? `/org/${org.slug}/contenuti/${id}` : null, [id]);
  if (id && !c.dati) return <Stati stato={c} vuoto={null}>{() => null}</Stati>;
  return <Modulo key={c.dati?.id || 'nuovo'} c={c.dati} iniziali={iniziali} ricarica={c.ricarica} chiudi={chiudi} creato={creato} />;
}

function Modulo({ c, iniziali, ricarica, chiudi, creato }) {
  const { org } = useOrg(), puo = usePuoScrivere();
  const fermo = c && ['programmato', 'pubblicato'].includes(c.stato);
  const m = useModulo({ tipo: 'post', canali: [], account: [], immagini: [], titolo: '', testo: '', ...iniziali, ...c }, async v => {
    const fatto = await api(c ? `/org/${org.slug}/contenuti/${c.id}` : `/org/${org.slug}/contenuti`, { metodo: c ? 'PUT' : 'POST', dati: v });
    if (c) ricarica(); else creato(fatto.id);
  });
  const persone = useDati(`/org/${org.slug}/persone-app`, [org.slug]);
  const newsletter = m.v.tipo === 'newsletter';
  // Gli account collegati in Postiz: se un social ne ha più di uno, si sceglie su quali pubblicare.
  const collegati = useDati(newsletter ? null : `/org/${org.slug}/postiz/canali`, [newsletter, org.slug]);
  const diCanale = k => (collegati.dati || []).filter(i => i.attivo && (i.tipo === k || (k === 'instagram' && i.tipo === 'instagram-standalone')));
  const conto = id => m.cambia('account', m.v.account.includes(id) ? m.v.account.filter(x => x !== id) : [...m.v.account, id]);
  const liste = useDati(newsletter ? `/org/${org.slug}/liste` : null, [newsletter]), firme = useDati(newsletter ? `/org/${org.slug}/firme` : null, [newsletter]);
  const [errore, setErrore] = useState(''), [attesa, setAttesa] = useState('');
  const azione = async (nome, f) => { setErrore(''); setAttesa(nome); try { await f(); ricarica(); } catch (e) { setErrore(e.message); } finally { setAttesa(''); } };
  const stato = s => azione(s, () => api(`/org/${org.slug}/contenuti/${c.id}/stato`, { metodo: 'POST', dati: { stato: s } }));
  const scriviAi = () => azione('ai', async () => {
    const r = await api(`/org/${org.slug}/ai/testo`, { metodo: 'POST', dati: { richiesta: `${m.v.titolo}${m.v.testo ? `\n\nTraccia o bozza da migliorare:\n${m.v.testo}` : ''}`, canali: newsletter ? ['newsletter'] : m.v.canali } });
    m.cambia('testo', r.testo);
  });
  const togli = async () => { if (!confirm(`Cancellare «${c.titolo}»?${c.stato === 'programmato' ? ' Viene ritirato anche dalla programmazione.' : ''}`)) return; await api(`/org/${org.slug}/contenuti/${c.id}`, { metodo: 'DELETE' }); chiudi(); };
  const canale = k => m.cambia('canali', m.v.canali.includes(k) ? m.v.canali.filter(x => x !== k) : [...m.v.canali, k]);
  const mancano = daCompletare(m.v.testo);
  return (
    <div className="scheda-post">
      <form className="modulo" onSubmit={m.manda}>
        <fieldset disabled={!puo || fermo} className="modulo">
          {!c && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Tipo</legend>
            {[['post', 'Post sui social'], ['newsletter', 'Newsletter']].map(([k, n]) => <label key={k} className="scelta"><input type="radio" checked={m.v.tipo === k} onChange={() => m.cambia('tipo', k)} />{n}</label>)}</fieldset>}
          <Campo etichetta="Titolo" aiuto="Si vede solo qui, nel piano."><input {...m.campo('titolo', { required: true, maxLength: 200 })} /></Campo>
          {!newsletter && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Canali</legend>
            {Object.entries(CANALI).map(([k, n]) => <label key={k} className="scelta"><input type="checkbox" checked={m.v.canali.includes(k)} onChange={() => canale(k)} /><Logo di={k} muto />{n}</label>)}</fieldset>}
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
            <Campo etichetta="Link" aiuto="Si aggiunge in fondo, con un link breve per canale che conta i clic."><input type="url" placeholder="https://…" {...m.campo('link', { maxLength: 500 })} /></Campo>
            <Campo etichetta="Campagna" aiuto="Per gli UTM e per Risultati. Vuota: si usa il titolo."><input {...m.campo('campagna', { maxLength: 60 })} /></Campo>
          </div>
          {!newsletter && <SceltaImmagini scelte={m.v.immagini} cambia={x => m.cambia('immagini', x)} />}
          <Errore testo={m.errore} />
          {puo && !fermo && <div className="modulo__azioni"><Invia attesa={m.attesa}>{c ? 'Salva' : 'Crea'}</Invia>
            <button type="button" className="btn" onClick={scriviAi} disabled={!!attesa || !m.v.titolo}><Logo di="ai" />{attesa === 'ai' ? 'Scrivo…' : m.v.testo ? 'Migliora con l\'AI' : 'Scrivi con l\'AI'}</button></div>}
        </fieldset>
      </form>
      {c && <aside className="scheda-post__lato">
        <p><Stato s={c.stato} /></p>
        {c.errore && <p className="errore-campo">{c.errore}</p>}
        {c.esito?.link?.map(l => <p key={l}><a href={l} target="_blank" rel="noreferrer">Vedi il post pubblicato</a></p>)}
        {c.esito?.inviate != null && <p className="tabella__meta">Inviata a {c.esito.inviate} persone.</p>}
        {c.problemi?.length > 0 && !fermo && <ul className="problemi">{c.problemi.map(p => <li key={p}>{p}</li>)}</ul>}
        {puo && <div className="azioni azioni--colonna">
          {['idea', 'errore'].includes(c.stato) && <button type="button" className="btn" onClick={() => stato('bozza')} disabled={!!attesa}>Diventa bozza</button>}
          {['idea', 'bozza'].includes(c.stato) && <button type="button" className="btn" onClick={() => stato('approvare')} disabled={!!attesa}>Manda in approvazione</button>}
          {c.stato === 'approvare' && <button type="button" className="btn btn--primario" onClick={() => stato('programmato')} disabled={!!attesa}>{attesa === 'programmato' ? 'Programmo…' : 'Approva e programma'}</button>}
          {['approvare', 'programmato'].includes(c.stato) && <button type="button" className="btn" onClick={() => confirm(newsletter ? 'Mandare adesso la newsletter a tutta la lista?' : 'Pubblicare adesso sui canali scelti?') && azione('ora', () => api(`/org/${org.slug}/contenuti/${c.id}/ora`, { metodo: 'POST' }))} disabled={!!attesa}>{attesa === 'ora' ? 'Pubblico…' : 'Pubblica ora'}</button>}
          {['approvare', 'programmato', 'errore'].includes(c.stato) && <button type="button" className="btn btn--testo" onClick={() => stato('bozza')} disabled={!!attesa}>{c.stato === 'programmato' ? 'Ritira e riporta in bozza' : 'Riporta in bozza'}</button>}
          <button type="button" className="btn btn--testo btn--pericolo" onClick={togli}>Cancella</button>
        </div>}
        <Errore testo={errore} />
        <Note c={c} ricarica={ricarica} />
      </aside>}
    </div>);
}

// Immagini dalla galleria (e dalla memoria): si scelgono con un clic.
function SceltaImmagini({ scelte, cambia }) {
  const { org } = useOrg();
  const g = useDati(`/org/${org.slug}/documenti?ambito=immagine`, [org.slug]);
  const tutte = g.dati || [];
  return (
    <fieldset className="modulo"><legend className="campo__etichetta">Immagini</legend>
      {!tutte.length ? <p className="tabella__meta">Nessuna immagine: caricale in Immagini.</p> :
        <div className="galleria galleria--piccola">{tutte.map(x => <label key={x.id} className="galleria__voce">
          <input type="checkbox" checked={scelte.includes(x.id)} onChange={e => cambia(e.target.checked ? [...scelte, x.id] : scelte.filter(k => k !== x.id))} />
          <img src={`/api/org/${org.slug}/documenti/${x.id}/file?vedi`} alt="" loading="lazy" /><span>{x.nome}</span></label>)}</div>}
    </fieldset>);
}

function Note({ c, ricarica }) {
  const { org } = useOrg();
  const m = useModulo({ testo: '' }, async v => { await api(`/org/${org.slug}/contenuti/${c.id}/note`, { metodo: 'POST', dati: v }); m.setV({ testo: '' }); ricarica(); });
  return (
    <section className="note"><h3>Note</h3>
      {c.note.length ? <ul>{c.note.map(n => <li key={n.id}><strong>{n.nome || '—'}</strong> {n.testo}</li>)}</ul> : <p className="tabella__meta">Nessuna nota.</p>}
      <Scrive><form onSubmit={m.manda} className="modulo"><Campo etichetta="Aggiungi una nota"><textarea rows={2} maxLength={2000} required {...m.campo('testo')} /></Campo>
        <Errore testo={m.errore} /><Invia attesa={m.attesa}>Aggiungi</Invia></form></Scrive>
    </section>);
}

function ProponiPiano({ mese, fatto }) {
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
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Proponi</Invia></div>
    </form>);
}
