// Primi passi, come JazzGrant: per l'amministratore, un passo per riga. Ogni passo porta dove si fa e si spunta da solo leggendo i dati che l'app ha già.
import { api } from '../api.js';
import { Link } from '../router.jsx';
import { useDati, useOrg, Stati, Testata } from '../ui.jsx';

const PASSI = [
  ['ai', "Collega un'AI", 'Una chiave di Claude, OpenAI o Gemini. Serve per scrivere i post e proporre il piano del mese; senza, tutto il resto funziona.', '/impostazioni?sezione=ai'],
  ['postiz', 'Collega Postiz', 'È il programma, installato accanto a JazzSocial, che pubblica davvero sui social. Basta copiarne la chiave.', '/impostazioni?sezione=collegamenti'],
  ['social', 'Collega i profili social', 'LinkedIn, Facebook, Instagram e gli altri si collegano dentro Postiz, anche più account per social.', '/impostazioni?sezione=collegamenti'],
  ['stile', "Scrivi lo stile dell'ente", "Tono, parole da usare e da evitare: l'AI scrive come voi.", '/ente'],
  ['persone', 'Invita chi approva', "Un post lo approva una persona diversa da chi lo manda in approvazione. Se siete in uno, approvi tu.", '/impostazioni?sezione=persone'],
  ['lista', 'Crea una lista di contatti', 'A mano, da un file o da JazzAsso e JazzDonor. Ricevono la newsletter solo le persone con il consenso.', '/contatti'],
  ['post', 'Prepara il primo post', 'Dal calendario, o fai proporre il piano del mese all\'AI.', '/piano'],
];

export default function PrimiPassi() {
  const { org } = useOrg(), s = `/org/${org.slug}`;
  const ai = useDati(`${s}/ai`, [org.slug]), conn = useDati(`${s}/connettori`, [org.slug]), stile = useDati(`${s}/stile`, [org.slug]);
  const persone = useDati(`${s}/persone-app`, [org.slug]), liste = useDati(`${s}/liste`, [org.slug]), post = useDati(`${s}/contenuti`, [org.slug]);
  const postiz = conn.dati?.some(c => c.tipo === 'postiz');
  const canali = useDati(postiz ? `${s}/postiz/canali` : null, [postiz]);
  const tutti = [ai, conn, stile, persone, liste, post];
  const fatto = {
    ai: ai.dati?.modelli?.length > 0, postiz, social: canali.dati?.length > 0, stile: !!stile.dati?.stile,
    persone: persone.dati?.length > 1, lista: liste.dati?.length > 0, post: post.dati?.length > 0,
  };
  const nascondi = async () => { await api('/io/preferenze', { metodo: 'PUT', dati: { primi_passi: false } }); location.href = '/piano'; };
  const stato = { errore: tutti.find(d => d.errore)?.errore, dati: tutti.every(d => d.dati) ? fatto : null, ricarica: () => tutti.forEach(d => d.ricarica()) };
  return (<>
    <Testata titolo="Primi passi" sotto={`Per ${org.nome}. Ogni passo si spunta da solo quando è fatto.`}
      azioni={<button type="button" className="btn btn--testo" onClick={nascondi}>Nascondi i primi passi</button>} />
    <Stati stato={stato} righe={6}>{d => {
      const n = PASSI.filter(([k]) => d[k]).length;
      return <>
        <p className="conta" role="status">{n === PASSI.length ? 'Tutto pronto. Puoi nascondere questa pagina: resta in Impostazioni, Tema e preferenze.' : `${n} di ${PASSI.length} fatti`}</p>
        <ol className="primi-passi">{PASSI.map(([k, titolo, testo, a], i) =>
          <li key={k} className={'primo-passo' + (d[k] ? ' primo-passo--fatto' : '')}>
            <span className="primo-passo__n" aria-hidden="true">{d[k] ? '✓' : i + 1}</span>
            <div><h2 className="primo-passo__titolo">{d[k] && <span className="visually-hidden">Fatto: </span>}{titolo}</h2><p>{testo}</p></div>
            {k === 'social' && !postiz ? <span className="tabella__meta">Prima collega Postiz</span>
              : <Link className={'btn btn--piccolo' + (d[k] ? '' : ' btn--primario')} a={a}>{d[k] ? 'Rivedi' : 'Vai'}<span className="visually-hidden">: {titolo}</span></Link>}
          </li>)}</ol>
      </>;
    }}</Stati>
  </>);
}
