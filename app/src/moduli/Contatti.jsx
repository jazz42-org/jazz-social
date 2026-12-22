// Contatti: liste per le newsletter. Fonti: JazzAsso, JazzDonor, Google Sheet, file (CSV, Excel, ODS), a mano, modulo d'iscrizione.
import { useState } from 'react';
import { api } from '../api.js';
import { usePercorso, impostaParametro, Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Campo, Finestra, useModulo, Errore, Invia, Scrive, usePuoScrivere, caricaFile, dataBreve, Copia } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';

const FONTI = { jazzasso: ['jazz', 'Rubrica di JazzAsso', 'Chi ha dato il consenso in JazzAsso; si rilegge ogni giorno.'], jazzdonor: ['donor', 'Contatti di JazzDonor', 'Donatori con il consenso alla newsletter; si rilegge ogni giorno.'],
  sheets: ['sheets', 'Google Sheet', 'Un foglio con una colonna email; si rilegge ogni giorno.'], file: ['excel', 'File', 'CSV, Excel (.xlsx) o OpenDocument (.ods).'],
  mano: ['mano', 'A mano', 'Una persona alla volta.'], modulo: ['newsletter', "Modulo d'iscrizione", 'Una pagina da mettere sul sito: chi si iscrive conferma via email.'] };
const STATO = { attivo: ['verde', 'Attivo'], in_attesa: ['giallo', 'In attesa di conferma'], disiscritto: ['grigio', 'Disiscritto'] };

export default function Contatti() {
  const { org } = useOrg();
  const l = useDati(`/org/${org.slug}/liste`, [org.slug]);
  const scelta = usePercorso().parametri.get('lista'), [nuova, setNuova] = useState(false);
  const lista = (l.dati || []).find(x => String(x.id) === scelta);
  return (<>
    <Testata titolo="Contatti" sotto="Le liste per le newsletter. Riceve solo chi ha dato il consenso, con data e fonte; gli altri ricevono prima la richiesta di conferma."
      azioni={<Scrive><button type="button" className="btn btn--primario" onClick={() => setNuova(true)}>Nuova lista</button></Scrive>} />
    <Stati stato={l} vuoto={<p>Nessuna lista. Creane una: dalla rubrica di JazzAsso, da un file o a mano.</p>}>{liste =>
      <table className="tabella">
        <thead><tr><th>Lista</th><th>Fonte</th><th>Attivi</th><th>In attesa</th><th>Disiscritti</th><th>Ultima lettura</th></tr></thead>
        <tbody>{liste.map(x => <tr key={x.id} aria-current={x === lista || undefined}>
          <td><button type="button" className="btn btn--testo" onClick={() => impostaParametro('lista', x.id)}>{x.nome}</button></td>
          <td><Logo di={FONTI[x.fonte][0]} />{FONTI[x.fonte][1]}</td><td>{x.attivi}</td><td>{x.in_attesa}</td><td>{x.disiscritti}</td>
          <td>{x.letta ? <>{dataBreve(x.letta.slice(0, 10))}{x.esito && x.esito !== 'ok' && <span className="errore-campo">{x.esito}</span>}</> : '—'}</td></tr>)}</tbody>
      </table>}</Stati>
    {lista && <Lista key={lista.id} l={lista} ricarica={l.ricarica} />}
    <Finestra aperta={nuova} chiudi={() => setNuova(false)} titolo="Nuova lista"><NuovaLista annulla={() => setNuova(false)} fatto={x => { setNuova(false); l.ricarica(); impostaParametro('lista', x.id); }} /></Finestra>
  </>);
}

function NuovaLista({ fatto, annulla }) {
  const { org } = useOrg();
  const m = useModulo({ fonte: 'mano', consenso: 'newsletter' }, async v => fatto(await api(`/org/${org.slug}/liste`, { metodo: 'POST', dati: v })));
  const col = useDati(['jazzasso', 'jazzdonor'].includes(m.v.fonte) ? `/org/${org.slug}/collegamenti` : null, [m.v.fonte]);
  const conn = useDati(m.v.fonte === 'sheets' ? `/org/${org.slug}/connettori` : null, [m.v.fonte]);
  const conti = (conn.dati || []).filter(c => c.tipo.startsWith('google:'));
  return (
    <form className="modulo" onSubmit={m.manda}>
      <Campo etichetta="Nome della lista" aiuto="Per esempio: soci e amici."><input {...m.campo('nome', { required: true, maxLength: 100 })} /></Campo>
      <fieldset className="scelte"><legend className="campo__etichetta">Da dove arrivano i contatti</legend>
        {Object.entries(FONTI).map(([k, [logo, nome, aiuto]]) => <label key={k} className="scelta"><input type="radio" checked={m.v.fonte === k} onChange={() => m.cambia('fonte', k)} />
          <span className="fonte"><Logo di={logo} muto /><span><strong>{nome}</strong><span className="tabella__meta">{aiuto}</span></span></span></label>)}</fieldset>
      {['jazzasso', 'jazzdonor'].includes(m.v.fonte) && (col.dati?.length ? <Campo etichetta="App collegata"><select {...m.campo('collegamento_id', { required: true })}><option value="">Scegli…</option>{col.dati.map(c => <option key={c.id} value={c.id}>{c.nome}</option>)}</select></Campo>
        : <p className="tabella__meta">Collega prima l'app in <Link a="/impostazioni?sezione=app">Impostazioni, App Jazz collegate</Link>, con una chiave creata lì per l'uso «rubrica».</p>)}
      {m.v.fonte === 'jazzasso' && <Campo etichetta="Consenso"><select {...m.campo('consenso')}><option value="newsletter">Newsletter</option><option value="comunicazioni">Comunicazioni</option></select></Campo>}
      {m.v.fonte === 'sheets' && (conti.length ? <div className="griglia-campi">
        <Campo etichetta="Account Google"><select {...m.campo('conto', { required: true })}><option value="">Scegli…</option>{conti.map(c => <option key={c.tipo}>{c.email}</option>)}</select></Campo>
        <Campo etichetta="Link del foglio" aiuto="Colonne: email, nome, consenso dato il, fonte."><input type="url" {...m.campo('link', { required: true })} /></Campo></div>
        : <p className="tabella__meta">Collega prima un account Google in <Link a="/impostazioni?sezione=collegamenti">Impostazioni, Collegamenti</Link>.</p>)}
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Crea la lista</Invia><button type="button" className="btn btn--testo" onClick={annulla}>Annulla</button></div>
    </form>);
}

function Lista({ l, ricarica }) {
  const { org } = useOrg(), puo = usePuoScrivere();
  const k = useDati(`/org/${org.slug}/liste/${l.id}/contatti`, [l.id]);
  const [errore, setErrore] = useState(''), [esito, setEsito] = useState(''), [anteprima, setAnteprima] = useState(null);
  const tutto = () => { k.ricarica(); ricarica(); };
  const fai = async f => { setErrore(''); setEsito(''); try { setEsito(await f() || ''); } catch (e) { setErrore(e.message); } tutto(); };
  const rileggi = () => fai(async () => { const r = await api(`/org/${org.slug}/liste/${l.id}/rileggi`, { metodo: 'POST' }); return `Riletta: ${r.aggiunti} nuovi, ${r.disiscritti} usciti.`; });
  const guarda = async f => { setErrore(''); try { setAnteprima({ file: f, ...await caricaFile(`/org/${org.slug}/liste/${l.id}/importa?anteprima=1`, f) }); } catch (e) { setErrore(e.message); } };
  const importa = () => fai(async () => { const r = await caricaFile(`/org/${org.slug}/liste/${l.id}/importa`, anteprima.file); setAnteprima(null); return `Aggiunti ${r.aggiunti} contatti.`; });
  const disiscrivi = x => confirm(`Disiscrivere ${x.email}? Non riceverà più la newsletter di questa lista.`) && fai(() => api(`/org/${org.slug}/liste/${l.id}/contatti/${x.id}/disiscrivi`, { metodo: 'POST' }));
  const togli = () => confirm(`Cancellare la lista «${l.nome}» e i suoi contatti?`) && fai(async () => { await api(`/org/${org.slug}/liste/${l.id}`, { metodo: 'DELETE' }); impostaParametro('lista', ''); });
  const m = useModulo({}, async v => { await api(`/org/${org.slug}/liste/${l.id}/contatti`, { metodo: 'POST', dati: v }); m.setV({}); tutto(); });
  const modulo = `${location.origin}/iscriviti/${l.id}`;
  return (
    <section className="foglio">
      <div className="testata"><div><h2>{l.nome}</h2><p className="testata__sotto">{FONTI[l.fonte][2]}</p></div>
        {puo && <div className="testata__azioni">
          {['jazzasso', 'jazzdonor', 'sheets'].includes(l.fonte) && <button type="button" className="btn" onClick={rileggi}>Rileggi ora</button>}
          {['file', 'mano'].includes(l.fonte) && <label className="btn">Importa un file<input type="file" hidden accept=".csv,.xlsx,.ods" onChange={e => { e.target.files[0] && guarda(e.target.files[0]); e.target.value = ''; }} /></label>}
          <button type="button" className="btn btn--testo btn--pericolo" onClick={togli}>Cancella la lista</button></div>}</div>
      {l.fonte === 'modulo' && <div className="utenti-link"><input readOnly value={modulo} onFocus={e => e.target.select()} aria-label="Indirizzo del modulo" />
        <Copia testo={modulo} /><a className="btn btn--testo" href={modulo} target="_blank" rel="noreferrer">Apri</a></div>}
      {esito && <p className="nastro" role="status">{esito}</p>}
      <Errore testo={errore} />
      {anteprima && <div className="avviso">
        <p><strong>{anteprima.file.name}</strong>: {anteprima.totale} contatti, di cui {anteprima.attivi} con il consenso e {anteprima.in_attesa} che riceveranno la richiesta di conferma.</p>
        {anteprima.saltati.length > 0 && <details><summary>{anteprima.saltati.length} righe saltate</summary><ul>{anteprima.saltati.map(s => <li key={s.riga}>Riga {s.riga}: {s.motivo}{s.email ? ` (${s.email})` : ''}</li>)}</ul></details>}
        <div className="azioni"><button type="button" className="btn btn--primario" onClick={importa}>Importa</button><button type="button" className="btn btn--testo" onClick={() => setAnteprima(null)}>Annulla</button></div></div>}
      {puo && ['mano', 'file', 'modulo'].includes(l.fonte) && <form className="vassoio" onSubmit={m.manda}>
        <Campo etichetta="Email"><input {...m.campo('email', { type: 'email', required: true })} /></Campo>
        <Campo etichetta="Nome"><input {...m.campo('nome', { maxLength: 200 })} /></Campo>
        <Campo etichetta="Consenso dato il" aiuto="Vuoto: riceve la richiesta di conferma."><input type="date" {...m.campo('consenso_data')} /></Campo>
        <Campo etichetta="Come" aiuto="Per esempio: modulo cartaceo, evento."><input {...m.campo('consenso_fonte', { maxLength: 200 })} /></Campo>
        <Invia attesa={m.attesa}>Aggiungi</Invia><Errore testo={m.errore} /></form>}
      <Stati stato={k} vuoto={<p>Nessun contatto in questa lista.</p>}>{lista =>
        <table className="tabella">
          <thead><tr><th>Persona</th><th>Consenso</th><th>Stato</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
          <tbody>{lista.map(x => <tr key={x.id} className={x.stato === 'disiscritto' ? 'riga--spenta' : ''}>
            <td>{x.nome || x.email}{x.nome && <span className="tabella__meta">{x.email}</span>}</td>
            <td>{x.consenso_data ? `${dataBreve(x.consenso_data)}, ${x.consenso_fonte || ''}` : '—'}</td>
            <td><span className={`tag tag--${STATO[x.stato][0]}`}>{STATO[x.stato][1]}</span></td>
            <td className="azioni">{puo && x.stato !== 'disiscritto' && <button type="button" className="btn btn--piccolo btn--testo" onClick={() => disiscrivi(x)}>Disiscrivi</button>}</td></tr>)}</tbody>
        </table>}</Stati>
    </section>);
}
