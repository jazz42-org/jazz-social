// Risultati: generatore di link con UTM e la data room delle campagne (clic per canale) e delle newsletter (aperture e clic).
import { Fragment, useState } from 'react';
import { api } from '../api.js';
import { useOrg, useDati, Stati, Testata, Campo, useModulo, Errore, Invia, Scrive } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';

const CANALI = { newsletter: 'Newsletter', facebook: 'Facebook', instagram: 'Instagram', linkedin: 'LinkedIn', x: 'X', tiktok: 'TikTok' };
const Copia = ({ testo }) => <button type="button" className="btn btn--piccolo" onClick={() => navigator.clipboard.writeText(testo)}>Copia</button>;

function Generatore({ fatto }) {
  const { org } = useOrg();
  const [creati, setCreati] = useState([]);
  const m = useModulo({ url: '', campagna: '', canali: ['newsletter', 'facebook', 'instagram'] }, async v => { setCreati(await api(`/org/${org.slug}/link`, { metodo: 'POST', dati: v })); fatto(); });
  return (
    <section className="foglio modulo"><h2 className="sezione__titolo">Crea i link con UTM</h2>
      <p className="tabella__meta">Una pagina, una campagna: un link breve per canale. Ogni link porta alla pagina con utm_source, utm_medium e utm_campaign già scritti, e conta i clic qui sotto.</p>
      <form className="modulo" onSubmit={m.manda}>
        <div className="griglia-campi">
          <Campo etichetta="Pagina"><input type="url" required placeholder="https://…" {...m.campo('url')} /></Campo>
          <Campo etichetta="Campagna" aiuto="Per esempio: tesseramento 2027."><input required maxLength={100} {...m.campo('campagna')} /></Campo>
        </div>
        <fieldset className="scelte scelte--riga"><legend className="campo__etichetta">Canali</legend>
          {Object.entries(CANALI).map(([k, n]) => <label key={k} className="scelta"><input type="checkbox" checked={m.v.canali.includes(k)} onChange={e => m.cambia('canali', e.target.checked ? [...m.v.canali, k] : m.v.canali.filter(x => x !== k))} /><Logo di={k} muto />{n}</label>)}</fieldset>
        <Errore testo={m.errore} />
        <div className="modulo__azioni"><Invia attesa={m.attesa}>Crea i link</Invia></div>
      </form>
      {creati.length > 0 && <table className="tabella"><tbody>{creati.map(l => <tr key={l.id}><td><Logo di={l.canale} />{CANALI[l.canale]}</td><td><code>{l.breve}</code></td><td className="azioni"><Copia testo={l.breve} /></td></tr>)}</tbody></table>}
    </section>);
}

export default function Risultati() {
  const { org } = useOrg();
  const r = useDati(`/org/${org.slug}/risultati`, [org.slug]);
  const [aperta, setAperta] = useState(null);
  return (<>
    <Testata titolo="Risultati" sotto="Come vanno le campagne: clic sui link per canale, aperture e clic delle newsletter. Numeri anonimi: nessuno è seguito per nome." />
    <Scrive><Generatore fatto={r.ricarica} /></Scrive>
    <Stati stato={r} vuoto={null}>{d => <>
      <section className="foglio"><h2>Campagne</h2>
        {!d.campagne.length ? <p className="tabella__meta">Nessun link ancora. Creane uno qui sopra, o metti un link in un post: si crea da solo.</p> :
          <table className="tabella"><thead><tr><th>Campagna</th><th>Clic</th><th>Per canale</th></tr></thead>
            <tbody>{d.campagne.map(c => <Fragment key={c.campagna}><tr><td><button type="button" className="btn btn--testo" aria-expanded={aperta === c.campagna} onClick={() => setAperta(aperta === c.campagna ? null : c.campagna)}>{c.campagna}</button></td>
              <td><strong>{c.clic}</strong></td><td>{Object.entries(c.canali).map(([k, n]) => <span key={k} className="tag"><Logo di={k} />{n}</span>)}</td></tr>
              {aperta === c.campagna && c.link.map(l => <tr key={l.id} className="riga--dettaglio"><td colSpan={2}><code>{l.breve}</code><span className="tabella__meta">{l.url}</span></td><td>{l.clic} clic <Copia testo={l.breve} /></td></tr>)}</Fragment>)}</tbody></table>}
      </section>
      <section className="foglio"><h2>Newsletter</h2>
        {!d.newsletter.length ? <p className="tabella__meta">Nessuna newsletter inviata.</p> :
          <table className="tabella"><thead><tr><th>Newsletter</th><th>Inviate</th><th>Aperture</th><th>Clic</th></tr></thead>
            <tbody>{d.newsletter.map(n => <tr key={n.id}><td>{n.oggetto || n.titolo}<span className="tabella__meta">{n.quando?.slice(0, 10)}</span></td>
              {n.nonDisponibile ? <td colSpan={3} className="tabella__meta">listmonk non risponde</td> : <><td>{n.inviate ?? '—'}</td><td>{n.aperture ?? '—'}</td><td>{n.clic ?? '—'}</td></>}</tr>)}</tbody></table>}
        <p className="tabella__meta">Le aperture si contano con un'immagine invisibile: chi blocca le immagini non viene contato, quindi sono un minimo.</p>
      </section>
    </>}</Stati>
  </>);
}
