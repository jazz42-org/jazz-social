// Impostazioni a schede in ?sezione=, come JazzGrant e la guida di stile delle app Jazz. Ogni scheda la vede solo chi può usarla.
import { useState } from 'react';
import { api } from '../api.js';
import Connettori, { SceltaAi } from './Connettori.jsx';
import { Collegamenti } from './Memoria.jsx';
import { usePercorso, impostaParametro, Link } from '../router.jsx';
import { Logo } from '../ui.jsx';
import { useOrg, useDati, Stati, Testata, Campo, useModulo, Errore, Invia, useIo, dataBreve, applicaTema, Copia, CampoPassword } from '../ui.jsx';

const RUOLI = { admin: 'Amministratore', membro: 'Membro', lettore: 'Sola lettura' };

function Utenti() {
  const { elenco } = useOrg(), io = useIo();
  const u = useDati('/utenti'), inviti = useDati('/inviti');
  const [link, setLink] = useState('');
  const m = useModulo({ ruolo: 'membro', org: [] }, async v => { setLink((await api('/inviti', { metodo: 'POST', dati: v })).link); m.setV({ ruolo: 'membro', org: [] }); inviti.ricarica(); });
  const revoca = async x => { if (!confirm(`Revocare l'invito per ${x.email}? Il link smette di funzionare.`)) return; try { await api(`/inviti/${x.id}`, { metodo: 'DELETE' }); inviti.ricarica(); } catch (e) { alert(e.message); } };
  const cambia = async (x, d) => { try { await api(`/utenti/${x.id}`, { metodo: 'PUT', dati: { ruolo: x.ruolo, attivo: !!x.attivo, org: x.org, ...d } }); u.ricarica(); } catch (e) { alert(e.message); } };
  const enti = elenco.dati || [];
  return (
    <section className="sezione">
      <h2>Persone che entrano</h2>
      <form className="vassoio" onSubmit={m.manda}>
        <Campo etichetta="Email"><input {...m.campo('email', { type: 'email', required: true })} /></Campo>
        <Campo etichetta="Ruolo"><select {...m.campo('ruolo')}>{Object.entries(RUOLI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        {m.v.ruolo !== 'admin' && <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Enti</legend>
          {enti.map(o => <label key={o.id} className="scelta"><input type="checkbox" checked={m.v.org.includes(o.id)} onChange={e => m.cambia('org', e.target.checked ? [...m.v.org, o.id] : m.v.org.filter(x => x !== o.id))} />{o.nome}</label>)}</fieldset>}
        <Invia attesa={m.attesa}>Crea l'invito</Invia><Errore testo={m.errore} />
      </form>
      {link && <div className="utenti-link"><input readOnly value={link} onFocus={e => e.target.select()} aria-label="Link di invito" />
        <Copia testo={link} />
        <span className="tabella__meta">Mandalo tu alla persona: vale 7 giorni e una volta sola.</span></div>}
      {inviti.dati?.length > 0 && <table className="tabella">
        <thead><tr><th>Inviti in attesa</th><th>Ruolo</th><th>Scade</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
        <tbody>{inviti.dati.map(x => <tr key={x.id}><td>{x.email}</td><td>{RUOLI[x.ruolo]}</td><td>{dataBreve(new Date(x.scade).toISOString().slice(0, 10))}</td>
          <td className="azioni"><button type="button" className="btn btn--piccolo btn--pericolo" onClick={() => revoca(x)}>Revoca</button></td></tr>)}</tbody>
      </table>}
      <Stati stato={u} righe={2} vuoto={null}>
        {lista => (
          <table className="tabella">
            <thead><tr><th>Persona</th><th>Ruolo</th><th>Enti</th><th>Attivo</th></tr></thead>
            <tbody>{lista.map(x => <tr key={x.id} className={x.attivo ? '' : 'riga--spenta'}>
              <td>{x.nome}<span className="tabella__meta">{x.email}{x.ultimo_accesso ? `, ultimo accesso ${dataBreve(x.ultimo_accesso.slice(0, 10))}` : ''}</span></td>
              <td><select value={x.ruolo} disabled={x.id === io.id} onChange={e => cambia(x, { ruolo: e.target.value })}>{Object.entries(RUOLI).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></td>
              <td>{x.ruolo === 'admin' ? 'Tutti' : enti.map(o => <label key={o.id} className="scelta"><input type="checkbox" checked={x.org.includes(o.id)} onChange={e => cambia(x, { org: e.target.checked ? [...x.org, o.id] : x.org.filter(k => k !== o.id) })} />{o.nome}</label>)}</td>
              <td><input type="checkbox" aria-label="Attivo" checked={!!x.attivo} disabled={x.id === io.id} onChange={e => cambia(x, { attivo: e.target.checked })} /></td>
            </tr>)}</tbody>
          </table>)}
      </Stati>
    </section>);
}

const USI = { memoria: 'Memoria: cercare nei documenti' };
function Chiavi() {
  const { org } = useOrg();
  const k = useDati(`/org/${org.slug}/chiavi`);
  const [nuova, setNuova] = useState(''), [ambiti, setAmbiti] = useState(['memoria']);
  const m = useModulo({ nome: '' }, async v => { setNuova((await api(`/org/${org.slug}/chiavi`, { metodo: 'POST', dati: { ...v, ambiti } })).chiave); m.setV({ nome: '' }); k.ricarica(); });
  const togli = async x => { if (!confirm(`Revocare la chiave «${x.nome}»? L'app che la usa non potrà più collegarsi.`)) return; await api(`/org/${org.slug}/chiavi/${x.id}`, { metodo: 'DELETE' }); k.ricarica(); };
  return (
    <section className="sezione">
      <h2>Chiavi per le altre app Jazz</h2>
      <p className="testata__sotto">Una chiave per app. Con la chiave un'altra app Jazz di {org.nome} può cercare nella Memoria di JazzSocial; i contatti non escono mai da qui.</p>
      <form className="vassoio" onSubmit={m.manda}>
        <Campo etichetta="Nome dell'app" aiuto="Per esempio: JazzGrant."><input {...m.campo('nome', { required: true, maxLength: 100 })} /></Campo>
        <fieldset className="modulo"><legend className="campo__etichetta">Serve per</legend>
          {Object.entries(USI).map(([a, n]) => <label key={a} className="accesso__spunta"><input type="checkbox" checked={ambiti.includes(a)} onChange={e => setAmbiti(e.target.checked ? [...ambiti, a] : ambiti.filter(x => x !== a))} /> {n}</label>)}
        </fieldset>
        <Invia attesa={m.attesa}>Crea la chiave</Invia><Errore testo={m.errore} />
      </form>
      {nuova && <div className="utenti-link"><input readOnly value={nuova} onFocus={e => e.target.select()} aria-label="Chiave" />
        <Copia testo={nuova} />
        <span className="tabella__meta">Copiala ora: non si vedrà più.</span></div>}
      <Stati stato={k} righe={2} vuoto={<p>Nessuna chiave.</p>}>
        {lista => (
          <table className="tabella">
            <thead><tr><th>App</th><th>Serve per</th><th>Creata</th><th>Ultimo uso</th><th><span className="visually-hidden">Azioni</span></th></tr></thead>
            <tbody>{lista.map(x => <tr key={x.id}><td>{x.nome}</td><td>{x.ambiti.map(a => USI[a]).join(', ')}</td><td>{dataBreve(x.creata.slice(0, 10))}</td><td>{x.ultimo_uso ? dataBreve(x.ultimo_uso.slice(0, 10)) : 'Mai'}</td>
              <td className="azioni"><button type="button" className="btn btn--piccolo btn--pericolo" onClick={() => togli(x)}>Revoca</button></td></tr>)}</tbody>
          </table>)}
      </Stati>
    </section>);
}

// Chiaro di default, come tutte le app Jazz; la scelta resta sul server e vale su ogni computer.
function Aspetto() {
  const [tema, setTema] = useState(localStorage.getItem('jazz-tema') || 'chiaro');
  const admin = useIo()?.ruolo === 'admin', pref = useDati(admin ? '/io/preferenze' : null);
  const primi = async e => { await api('/io/preferenze', { metodo: 'PUT', dati: { primi_passi: e.target.checked } }); location.href = e.target.checked ? '/inizio' : location.href; };
  const scegli = t => { setTema(t); applicaTema(t); api('/io/preferenze', { metodo: 'PUT', dati: { tema: t } }).catch(() => {}); };
  return (
    <section className="foglio modulo"><h2 className="sezione__titolo">Aspetto</h2>
      <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Tema</legend>
        {[['chiaro', 'Chiaro'], ['scuro', 'Scuro'], ['sistema', 'Come il computer']].map(([k, n]) =>
          <label key={k} className="scelta"><input type="radio" name="tema" checked={tema === k} onChange={() => scegli(k)} /><span>{n}</span></label>)}
      </fieldset>
      {admin && pref.dati && <label className="scelta"><input type="checkbox" checked={pref.dati.primi_passi !== false} onChange={primi} /><span>Mostra i primi passi nel menu</span></label>}</section>);
}

// La propria password: serve quella attuale. Gli altri computer dove eri entrato escono.
function Password() {
  const [fatto, setFatto] = useState(false);
  const m = useModulo({ attuale: '', nuova: '', conferma: '' }, async v => {
    if (v.nuova !== v.conferma) throw new Error('Le due password nuove non sono uguali.');
    await api('/io/password', { metodo: 'PUT', dati: { attuale: v.attuale, nuova: v.nuova } });
    m.setV({ attuale: '', nuova: '', conferma: '' }); setFatto(true);
  });
  return (
    <form className="foglio modulo" onSubmit={m.manda}><h2 className="sezione__titolo">Password</h2>
      <CampoPassword etichetta="Password attuale" {...m.campo('attuale', { required: true, autoComplete: 'current-password' })} />
      <CampoPassword etichetta="Password nuova" aiuto="Almeno 12 caratteri. Gli altri computer dove sei entrato escono." {...m.campo('nuova', { required: true, minLength: 12, maxLength: 72, autoComplete: 'new-password' })} />
      <CampoPassword etichetta="Conferma la password nuova" {...m.campo('conferma', { required: true, autoComplete: 'new-password' })} />
      <Errore testo={m.errore} />
      <div className="modulo__azioni"><Invia attesa={m.attesa}>Cambia password</Invia>{fatto && <span className="tabella__meta" role="status">Password cambiata.</span>}</div>
    </form>);
}

function Organizzazioni() {
  const { elenco, scegli } = useOrg();
  return (
    <section className="sezione"><h2>Organizzazioni</h2>
      <ul className="brain__documenti">{(elenco.dati || []).map(o => <li key={o.id}><Logo org={o} /><button type="button" className="btn btn--testo" onClick={() => scegli(o.slug)}>{o.nome}</button></li>)}</ul>
      <Link a="/ente/nuovo" className="btn">Aggiungi un'organizzazione</Link>
    </section>);
}

function Fonti() {
  return (
    <section className="foglio"><h2>Fonti e licenze</h2>
      <ul>
        <li>JazzSocial: licenza MIT.</li>
        <li>Postiz (pubblicazione sui social) e listmonk (newsletter): licenza AGPL-3.0. Girano accanto a JazzSocial, ognuno nel suo contenitore; JazzSocial parla con loro solo dalle loro API e non contiene il loro codice.</li>
        <li>Font: Instrument Sans e IBM Plex Mono, licenza SIL Open Font License 1.1.</li>
        <li>Loghi dei servizi: disegni semplificati, solo per riconoscere il servizio; i marchi sono dei loro proprietari.</li>
      </ul>
    </section>);
}

const SEZIONI = [['tema', 'Tema e preferenze', 1], ['persone', 'Persone che entrano', 2], ['organizzazioni', 'Organizzazioni', 2], ['collegamenti', 'Collegamenti', 1], ['ai', 'AI', 2], ['app', 'App Jazz collegate', 2], ['fonti', 'Fonti e licenze', 1]];
export default function Impostazioni() {
  const admin = useIo()?.ruolo === 'admin';
  const sezioni = SEZIONI.filter(([, , chi]) => chi === 1 || admin);
  const p = usePercorso().parametri.get('sezione'), chiave = sezioni.some(([k]) => k === p) ? p : 'tema';
  return (<>
    <Testata titolo="Impostazioni" />
    <div className="schede" role="tablist" aria-label="Sezioni delle impostazioni">
      {sezioni.map(([k, n]) => <button key={k} type="button" role="tab" className="scheda" aria-selected={k === chiave} onClick={() => impostaParametro('sezione', k)}>{n}</button>)}
    </div>
    {chiave === 'tema' && <><Aspetto /><Password /></>}
    {chiave === 'persone' && <Utenti />}
    {chiave === 'organizzazioni' && <Organizzazioni />}
    {chiave === 'collegamenti' && <Connettori />}
    {chiave === 'ai' && <SceltaAi />}
    {chiave === 'app' && <><Collegamenti /><Chiavi /></>}
    {chiave === 'fonti' && <Fonti />}
  </>);
}
