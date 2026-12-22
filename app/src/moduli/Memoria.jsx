// Memoria dell'ente, come in JazzGrant: documenti e immagini caricati, domande con le fonti, app Jazz collegate.
import { useState } from 'react';
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Campo, CampoPassword, Errore, Invia, useModulo, dataBreve, Allegati } from '../ui.jsx';

function Chiedi() {
  const { org } = useOrg();
  const [esito, setEsito] = useState(null);
  const m = useModulo({ domanda: '' }, async v => { setEsito(null); setEsito(await api(`/org/${org.slug}/brain/chiedi`, { metodo: 'POST', dati: v })); });
  return (
    <section className="foglio">
      <h2>Chiedi ai documenti</h2>
      <form className="modulo" onSubmit={m.manda}>
        <Campo etichetta="Domanda" aiuto="Per esempio: quando abbiamo fatto la festa di primavera? Chi sono i nostri partner?"><textarea rows={2} required maxLength={1000} {...m.campo('domanda')} /></Campo>
        <Errore testo={m.errore} />
        <div className="modulo__azioni"><Invia attesa={m.attesa}>Chiedi</Invia></div>
      </form>
      {esito && <div className="brain__risposta" aria-live="polite">
        {esito.risposta ? <p className="brain__testo">{esito.risposta}</p> : <p className="tabella__meta">{esito.nota}</p>}
        {esito.fonti.length > 0 && <><h3>Fonti</h3><ol className="brain__fonti">{esito.fonti.map(f => (
          <li key={f.n}>{f.id ? <Link a={`/documento/${f.id}`}>{f.nome}</Link> : <strong>{f.nome}</strong>}{f.app && <span className="tag">{f.app}</span>}
            <span className="tabella__meta">{f.estratto}…</span></li>))}</ol></>}
        {esito.modello && <p className="tabella__meta">Risposta di {esito.modello}. Controlla sempre le fonti.</p>}
      </div>}
    </section>);
}

export function Documenti() {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/documenti`, [org.slug]);
  return (
    <section className="foglio">
      <h2>Cosa c'è in memoria</h2>
      <p className="tabella__meta">Entrano qui i file caricati sopra. Le foto e le scansioni restano in memoria ma senza testo: l'AI le trova dal nome, quindi dai un nome che dice cosa c'è.</p>
      <Stati stato={d} vuoto={<p>Nessun documento. Caricane uno qui sopra.</p>}>{lista => {
        const letti = lista.filter(x => x.letto).length;
        return <><p><strong>{letti} di {lista.length}</strong> documenti hanno il testo leggibile.</p>
          <ul className="brain__documenti">{lista.slice(0, 30).map(x => <li key={x.id}><Link a={`/documento/${x.id}`}>{x.nome}</Link> <span className="tabella__meta">{x.ambito}, {dataBreve(x.creato.slice(0, 10))}</span>{!x.letto && <span className="tag tag--giallo">senza testo</span>}</li>)}</ul></>;
      }}</Stati>
    </section>);
}

export function Collegamenti() {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/collegamenti`, [org.slug]);
  const m = useModulo({ nome: '', url: '', chiave: '' }, async v => { await api(`/org/${org.slug}/collegamenti`, { metodo: 'POST', dati: v }); m.setV({ nome: '', url: '', chiave: '' }); d.ricarica(); });
  const togli = async c => { if (!confirm(`Scollegare «${c.nome}»?`)) return; await api(`/org/${org.slug}/collegamenti/${c.id}`, { metodo: 'DELETE' }); d.ricarica(); };
  return (
    <section className="foglio">
      <h2>App Jazz collegate</h2>
      <p className="tabella__meta">La Memoria chiede anche a loro, e le liste di contatti possono leggere la rubrica di JazzAsso e i contatti di JazzDonor. Serve l'indirizzo dell'app e una chiave creata lì, con l'uso «rubrica» per i contatti.</p>
      <Stati stato={d} vuoto={<p>Nessuna app collegata.</p>}>{l => <ul className="brain__documenti">{l.map(c => <li key={c.id}><strong>{c.nome}</strong> <span className="tabella__meta">{c.url}</span><button type="button" className="btn btn--piccolo btn--testo" onClick={() => togli(c)}>Scollega</button></li>)}</ul>}</Stati>
      <form className="modulo" onSubmit={m.manda}>
        <div className="griglia-campi">
          <Campo etichetta="Nome" aiuto="Per esempio: JazzGrant."><input required maxLength={60} {...m.campo('nome')} /></Campo>
          <Campo etichetta="Indirizzo" aiuto="Inizia con https://"><input required type="url" {...m.campo('url')} /></Campo>
          <CampoPassword etichetta="Chiave" required autoComplete="off" {...m.campo('chiave')} />
        </div>
        <Errore testo={m.errore} />
        <div className="modulo__azioni"><Invia attesa={m.attesa}>Collega</Invia></div>
      </form>
    </section>);
}


export function Carica() {
  return (
    <section className="foglio">
      <h2>Carica in memoria</h2>
      <p className="tabella__meta">Presentazione dell'ente, progetti, comunicati, foto (JPEG o PNG): l'AI ci prende spunto per i post. Il testo dei documenti si legge e diventa cercabile.</p>
      <Allegati ambito="memoria" titolo="In memoria" vuoto="Nessun documento caricato qui." />
    </section>);
}

export default function Memoria() {
  return (
    <>
      <Testata titolo="Memoria" sotto="Documenti, immagini e informazioni dell'ente: l'AI le usa per scrivere i post." />
      <Chiedi />
      <Carica />
      <Documenti />
      <p className="tabella__meta">Logo, stile e firme sono in <Link a="/ente">Ente</Link>.</p>
    </>);
}
