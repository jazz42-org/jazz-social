// Newsletter: le stesse schede del piano, solo quelle che partono (con listmonk) verso una lista di contatti.
import { useRef, useState } from 'react';
import { usePercorso, impostaParametro, Link } from '../router.jsx';
import { useOrg, useDati, Stati, Testata, Finestra, Scrive } from '../ui.jsx';
import { Scheda, Stato } from './Piano.jsx';

const quando = q => q ? new Date(q).toLocaleString('it-IT', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : 'Senza data';
export default function Newsletter() {
  const { org } = useOrg();
  const d = useDati(`/org/${org.slug}/contenuti`, [org.slug]);
  const aperto = usePercorso().parametri.get('apri'), [nuova, setNuova] = useState(null), [nome, setNome] = useState('');
  const chiudi = () => { setNuova(null); setNome(''); impostaParametro('apri', ''); d.ricarica(); };
  const guardia = useRef('');
  return (<>
    <Testata titolo="Newsletter" sotto="Partono verso una lista di Contatti. Ricevono solo le persone con il consenso; le altre ricevono prima la richiesta di conferma."
      azioni={<Scrive><button type="button" className="btn btn--primario" onClick={() => setNuova({ tipo: 'newsletter' })}>Nuova newsletter</button></Scrive>} />
    <Stati stato={d} vuoto={null}>{tutte => {
      const lista = tutte.filter(c => c.tipo === 'newsletter');
      return lista.length ? <table className="tabella">
        <thead><tr><th>Quando</th><th>Oggetto</th><th>Stato</th><th>Responsabile</th></tr></thead>
        <tbody>{lista.map(c => <tr key={c.id}><td>{quando(c.quando)}</td>
          <td><button type="button" className="btn btn--testo" onClick={() => impostaParametro('apri', c.id)}>{c.oggetto || c.titolo}</button></td>
          <td><Stato s={c.stato} /></td><td>{c.responsabile || '—'}</td></tr>)}</tbody></table>
        : <div className="vuoto"><p>Nessuna newsletter. Prima crea una lista in <Link a="/contatti">Contatti</Link>, poi scrivi la newsletter.</p></div>;
    }}</Stati>
    <Finestra aperta={!!aperto || !!nuova} chiudi={chiudi} titolo={nuova ? 'Nuova newsletter' : nome || 'Newsletter'} larga guardia={guardia}>
      <Scheda id={aperto} iniziali={nuova} chiudi={chiudi} nome={setNome} guardia={guardia} creato={id => { setNuova(null); impostaParametro('apri', id); }} />
    </Finestra>
  </>);
}
