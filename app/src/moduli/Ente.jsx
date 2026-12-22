// L'organizzazione, come la pagina Organizzazione di JazzGrant: cambio rapido, testata con logo, schede.
// Schede comuni (Anagrafica, Documenti e memoria, Collegamenti) e poi quelle di JazzSocial: Stile dell'ente e Firme.
import { useState } from 'react';
import { api } from '../api.js';
import { vai, usePercorso, impostaParametro, Link } from '../router.jsx';
import { Carica, Documenti } from './Memoria.jsx';
import { useOrg, useIo, useDati, Stati, Testata, Campo, useModulo, Errore, Invia, usePuoScrivere, Logo, caricaFile } from '../ui.jsx';
import { Logo as LogoCanale } from '../Loghi.jsx';

function ModuloEnte({ iniziali, invia, bottone, titolo }) {
  const m = useModulo({ nome: '', sito: '', ...iniziali }, invia);
  const puo = usePuoScrivere();
  return (
    <form className="foglio modulo" onSubmit={m.manda}>
      {titolo && <h2 className="sezione__titolo">{titolo}</h2>}
      <fieldset disabled={!puo} className="modulo">
        <Campo etichetta="Nome dell'organizzazione"><input {...m.campo('nome', { required: true, maxLength: 200 })} /></Campo>
        <Campo etichetta="Sito" aiuto="Facoltativo. Serve all'AI e ai link delle campagne."><input type="url" {...m.campo('sito', { maxLength: 200 })} /></Campo>
        <Errore testo={m.errore} />
        {puo && <div className="modulo__azioni"><Invia attesa={m.attesa}>{bottone}</Invia></div>}
      </fieldset>
    </form>);
}

const VISTE = [['anagrafica', 'Anagrafica'], ['documenti', 'Documenti e memoria'], ['collegamenti', 'Collegamenti'], ['stile', "Stile dell'ente"], ['firme', 'Firme']];
export default function Ente() {
  const { org, elenco, scegli } = useOrg();
  const admin = useIo()?.ruolo === 'admin';
  const p = usePercorso().parametri.get('vista');
  const vista = VISTE.some(([k]) => k === p) ? p : 'anagrafica';
  const tutte = elenco.dati || [];
  return (<>
    {tutte.length > 1 && <nav className="cambia-ente" aria-label="Cambia organizzazione">{tutte.map(x =>
      <a key={x.id} href={`/ente${vista === 'anagrafica' ? '' : '?vista=' + vista}`} aria-current={x.slug === org.slug ? 'page' : undefined} onClick={e => { e.preventDefault(); scegli(x.slug); }}><Logo org={x} />{x.nome}</a>)}</nav>}
    <Testata titolo={<><Logo org={org} className="logo--titolo" />{org.nome}</>} sotto={org.sito || ''}
      azioni={admin && <Link a="/ente/nuovo" className="btn">Aggiungi un'altra organizzazione</Link>} />
    <div className="schede" role="tablist" aria-label="Viste dell'organizzazione">
      {VISTE.map(([k, n]) => <button key={k} type="button" role="tab" className="scheda" aria-selected={vista === k} onClick={() => impostaParametro('vista', k === 'anagrafica' ? '' : k)}>{n}</button>)}
    </div>
    {vista === 'anagrafica' && <>
      <section className="foglio modulo"><h2 className="sezione__titolo">Logo</h2><CaricaLogo /></section>
      <ModuloEnte key={org.slug} iniziali={org} titolo="Dati dell'organizzazione" bottone="Salva" invia={async v => { await api(`/org/${org.slug}`, { metodo: 'PUT', dati: v }); elenco.ricarica(); }} />
    </>}
    {vista === 'documenti' && <><Carica /><Documenti /><p className="tabella__meta">Per fare domande ai documenti apri <Link a="/memoria">Memoria</Link>.</p></>}
    {vista === 'collegamenti' && <CollegamentiEnte />}
    {vista === 'stile' && <Stile />}
    {vista === 'firme' && <Firme />}
  </>);
}

// In sola lettura: cosa è collegato. Si gestisce in Impostazioni.
function CollegamentiEnte() {
  const { org } = useOrg();
  const c = useDati(`/org/${org.slug}/connettori`, [org.slug]), canali = useDati(`/org/${org.slug}/postiz/canali`, [org.slug]);
  return (
    <section className="foglio"><h2>Collegamenti</h2>
      <Stati stato={c} vuoto={<p>Niente di collegato.</p>}>{l => <ul className="connettori">{l.map(x => <li key={x.tipo} className="connettore"><div className="connettore__testa">
        <LogoCanale di={x.tipo.startsWith('google:') ? 'google' : x.tipo.startsWith('ai_') ? 'ai' : x.tipo} /><strong>{x.email || x.nome}</strong><span className="tag tag--fatto">Collegato</span></div></li>)}
        {(canali.dati || []).map(x => <li key={x.id} className="connettore"><div className="connettore__testa"><LogoCanale di={x.tipo} /><strong>{x.nome}</strong>
          {x.da_ricollegare ? <span className="tag tag--giallo">Da controllare</span> : <span className="tag tag--fatto">Collegato</span>}</div></li>)}</ul>}</Stati>
      <Link a="/impostazioni?sezione=collegamenti" className="btn">Gestisci i collegamenti</Link>
    </section>);
}

// Stile dell'ente: uno pronto o il proprio. L'AI lo usa per ogni testo.
function Stile() {
  const { org, elenco } = useOrg(), puo = usePuoScrivere();
  const s = useDati(`/org/${org.slug}/stile`, [org.slug]);
  return <Stati stato={s} vuoto={null}>{d => <ModuloStile key={org.slug} d={d} puo={puo} salva={async v => { await api(`/org/${org.slug}/stile`, { metodo: 'PUT', dati: v }); elenco.ricarica(); }} />}</Stati>;
}
function ModuloStile({ d, puo, salva }) {
  const st = d.stile || {};
  const [salvato, setSalvato] = useState(false);
  const m = useModulo({ pronto: st.pronto || '', tono: st.tono || '', evitare: st.evitare || '', font: st.font || 'sans', colori: (st.colori || []).join(' '), esempi: (st.esempi || []).join('\n---\n') },
    async v => { setSalvato(false); await salva({ ...v, pronto: v.pronto || undefined, colori: v.colori.split(/[\s,]+/).filter(Boolean), esempi: v.esempi.split(/\n---\n/).map(x => x.trim()).filter(Boolean) }); setSalvato(true); });
  const usaPronto = k => { const p = d.pronti[k]; m.setV(v => ({ ...v, pronto: k, tono: p.tono, colori: p.colori.join(' '), font: p.font })); };
  const colori = m.v.colori.split(/[\s,]+/).filter(c => /^#[0-9a-f]{6}$/i.test(c));
  return (
    <form className="foglio modulo" onSubmit={m.manda}>
      <h2 className="sezione__titolo">Stile dell'ente</h2>
      <p className="tabella__meta">Uno per organizzazione. L'AI lo segue per ogni post e newsletter; i colori e il font servono a chi prepara la grafica.</p>
      <fieldset disabled={!puo} className="modulo">
        <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Parti da uno stile pronto</legend>
          {Object.entries(d.pronti).map(([k, p]) => <label key={k} className="scelta"><input type="radio" checked={m.v.pronto === k} onChange={() => usaPronto(k)} />
            <span><strong>{p.nome}</strong><span className="tabella__meta">{p.tono}</span></span></label>)}
          <label className="scelta"><input type="radio" checked={!m.v.pronto} onChange={() => m.cambia('pronto', '')} /><span><strong>Il nostro</strong></span></label></fieldset>
        <Campo etichetta="Tono di voce" aiuto="Come parlate: del tu o del voi, caldo o formale, con o senza emoji."><textarea rows={3} maxLength={1000} {...m.campo('tono')} /></Campo>
        <Campo etichetta="Parole da evitare"><input maxLength={500} {...m.campo('evitare')} /></Campo>
        <div className="griglia-campi">
          <Campo etichetta="Colori" aiuto="Fino a 6, come #1a5c4a separati da spazi."><input {...m.campo('colori')} /></Campo>
          <Campo etichetta="Font"><select {...m.campo('font')}>{Object.entries(d.font).map(([k, n]) => <option key={k} value={k}>{n}</option>)}</select></Campo>
        </div>
        {colori.length > 0 && <p className="campioni">{colori.map(c => <span key={c} className="campione" style={{ background: c }} title={c} />)}</p>}
        <Campo etichetta="Post di esempio" aiuto="Fino a 5 post vostri che vi piacciono, separati da una riga con ---. L'AI ne prende il modo, non le parole."><textarea rows={6} {...m.campo('esempi')} /></Campo>
        <Errore testo={m.errore} />
        {puo && <div className="modulo__azioni"><Invia attesa={m.attesa}>Salva lo stile</Invia>{salvato && <span className="tabella__meta" role="status">Salvato</span>}</div>}
      </fieldset>
    </form>);
}

// Firme della newsletter: una predefinita, scelta in ogni newsletter.
function Firme() {
  const { org } = useOrg(), puo = usePuoScrivere();
  const f = useDati(`/org/${org.slug}/firme`, [org.slug]);
  const m = useModulo({ nome: '', testo: '', predefinita: false }, async v => { await api(`/org/${org.slug}/firme`, { metodo: 'POST', dati: v }); m.setV({ nome: '', testo: '', predefinita: false }); f.ricarica(); });
  const predefinita = async x => { await api(`/org/${org.slug}/firme/${x.id}`, { metodo: 'PUT', dati: { ...x, predefinita: true } }); f.ricarica(); };
  const togli = async x => { if (!confirm(`Togliere la firma «${x.nome}»?`)) return; await api(`/org/${org.slug}/firme/${x.id}`, { metodo: 'DELETE' }); f.ricarica(); };
  return (
    <section className="foglio"><h2>Firme della newsletter</h2>
      <Stati stato={f} vuoto={<p>Nessuna firma.</p>}>{l => <ul className="firme">{l.map(x => <li key={x.id}><div><strong>{x.nome}</strong> {x.predefinita ? <span className="tag tag--fatto">Predefinita</span> : null}</div>
        <pre className="bozza">{x.testo}</pre>
        {puo && <span className="azioni">{!x.predefinita && <button type="button" className="btn btn--piccolo" onClick={() => predefinita(x)}>Rendi predefinita</button>}
          <button type="button" className="btn btn--piccolo btn--testo btn--pericolo" onClick={() => togli(x)}>Togli</button></span>}</li>)}</ul>}</Stati>
      {puo && <form className="modulo" onSubmit={m.manda}><h3>Nuova firma</h3>
        <Campo etichetta="Nome" aiuto="Solo per sceglierla: per esempio Presidenza o Segreteria."><input required maxLength={100} {...m.campo('nome')} /></Campo>
        <Campo etichetta="Testo" aiuto="Per esempio: «Un saluto, la segreteria», con indirizzo e telefono."><textarea rows={4} required maxLength={2000} {...m.campo('testo')} /></Campo>
        <label className="scelta"><input {...m.spunta('predefinita')} />Predefinita</label>
        <Errore testo={m.errore} /><div className="modulo__azioni"><Invia attesa={m.attesa}>Aggiungi la firma</Invia></div></form>}
    </section>);
}

// Il logo come in JazzGrant: PNG, JPG, WebP o SVG fino a 2 MB, con lo sfondo chiaro o scuro.
function CaricaLogo() {
  const { org, elenco } = useOrg();
  const puo = usePuoScrivere();
  const [errore, setErrore] = useState(''), [fondo, setFondo] = useState(org.logo_fondo || 'chiaro');
  const carica = async f => { setErrore(''); try { await caricaFile(`/org/${org.slug}/logo?fondo=${fondo}`, f); elenco.ricarica(); } catch (e) { setErrore(e.message); } };
  const togli = async () => { await api(`/org/${org.slug}/logo`, { metodo: 'DELETE' }); elenco.ricarica(); };
  return (<>
    {org.logo ? <Logo org={org} className="logo--grande" /> : <p className="tabella__meta">Nessun logo. Compare nella barra a sinistra.</p>}
    {puo && <div className="azioni">
      <label className="campo campo--riga"><span className="campo__etichetta">Sfondo</span>
        <select value={fondo} onChange={e => setFondo(e.target.value)}><option value="chiaro">Chiaro</option><option value="scuro">Scuro</option></select></label>
      <label className="btn">{org.logo ? 'Cambia logo' : 'Carica il logo'}<input type="file" hidden accept=".png,.jpg,.jpeg,.webp,.svg" onChange={e => { e.target.files[0] && carica(e.target.files[0]); e.target.value = ''; }} /></label>
      {org.logo && <button type="button" className="btn btn--testo" onClick={togli}>Togli</button>}</div>}
    <Errore testo={errore} /></>);
}

export function NuovoEnte({ primo }) {
  const { scegli, elenco } = useOrg();
  return (<>
    <Testata titolo={primo ? 'La tua prima organizzazione' : 'Nuova organizzazione'} sotto="Associazione, comitato, cooperativa: potrai cambiare tutto dopo." />
    <ModuloEnte bottone="Crea l'organizzazione" invia={async v => { const o = await api('/org', { metodo: 'POST', dati: v }); scegli(o.slug); elenco.ricarica(); vai('/piano'); }} />
  </>);
}
