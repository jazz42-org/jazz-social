// Impostazioni, Collegamenti e AI: chiavi AI, Google (Drive e Sheets), Postiz e i canali social, strumenti di grafica.
// I segreti vanno al server e lì restano cifrati: qui si vede solo cosa è collegato.
import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { usePercorso } from '../router.jsx';
import { useOrg, useIo, useDati, Campo, CampoPassword, Errore } from '../ui.jsx';
import { Logo } from '../Loghi.jsx';

const AI = [['claude', 'Claude', 'console.anthropic.com'], ['openai', 'OpenAI', 'platform.openai.com'], ['gemini', 'Gemini', 'aistudio.google.com'], ['openrouter', 'OpenRouter', 'openrouter.ai'], ['altro', 'Servizio compatibile con OpenAI', 'Ollama, Mistral, LM Studio…']];

function Collega({ tipo, campi, aiuto, fatto }) {
  const { org } = useOrg();
  const [v, setV] = useState({}), [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false);
  const manda = async e => {
    e.preventDefault(); setErrore(''); setAttesa(true);
    try { await api(`/org/${org.slug}/connettori/${tipo}`, { metodo: 'PUT', dati: v }); setV({}); fatto(); } catch (x) { setErrore(x.message); } finally { setAttesa(false); }
  };
  return (
    <form className="modulo" onSubmit={manda}>
      {aiuto && <p className="tabella__meta">{aiuto}</p>}
      <div className="griglia-campi">{campi.map(([k, nome, tipoCampo]) => tipoCampo === 'spunta'
        ? <label key={k} className="scelta"><input type="checkbox" checked={!!v[k]} onChange={e => setV({ ...v, [k]: e.target.checked })} />{nome}</label>
        : tipoCampo === 'segreto' ? <CampoPassword key={k} etichetta={nome} value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} autoComplete="off" />
          : <Campo key={k} etichetta={nome}><input value={v[k] || ''} onChange={e => setV({ ...v, [k]: e.target.value })} autoComplete="off" /></Campo>)}</div>
      <Errore testo={errore} />
      <div className="modulo__azioni"><button className="btn btn--primario" disabled={attesa}>{attesa ? 'Controllo…' : 'Collega'}</button></div>
    </form>);
}

function Voce({ logo, titolo, collegato, dettaglio, togli, children, admin }) {
  const [aperta, setAperta] = useState(false);
  return (
    <li className="connettore">
      <div className="connettore__testa"><Logo di={logo} /><strong>{titolo}</strong>
        {collegato ? <span className="tag tag--fatto">Collegato</span> : <span className="tag tag--grigio">{children ? 'Da collegare' : 'In arrivo'}</span>}
        {dettaglio && <span className="tabella__meta">{dettaglio}</span>}
        {admin && <span className="connettore__azioni">{collegato ? <button type="button" className="btn btn--piccolo btn--testo" onClick={togli}>Scollega</button>
          : children && <button type="button" className="btn btn--piccolo" aria-expanded={aperta} onClick={() => setAperta(!aperta)}>{aperta ? 'Chiudi' : 'Collega'}</button>}</span>}
      </div>
      {aperta && !collegato && children}
    </li>);
}

function SceltaModello({ c }) {
  const { org } = useOrg();
  const ai = useDati(`/org/${org.slug}/ai`, [c.dati?.length]);
  const [richiesta, setRichiesta] = useState('Un post breve per invitare alla festa di primavera della nostra associazione.'), [bozza, setBozza] = useState(''), [errore, setErrore] = useState(''), [attesa, setAttesa] = useState(false);
  if (!ai.dati?.modelli.length) return <p className="tabella__meta">Collega almeno un fornitore AI per scegliere il modello e scrivere bozze.</p>;
  const scegli = async m => { await api(`/org/${org.slug}/ai`, { metodo: 'PUT', dati: { modello: m } }); ai.ricarica(); };
  const prova = async () => { setErrore(''); setAttesa(true); try { setBozza((await api(`/org/${org.slug}/ai/bozza`, { metodo: 'POST', dati: { richiesta } })).testo); } catch (x) { setErrore(x.message); } finally { setAttesa(false); } };
  return (
    <div className="modulo">
      <Campo etichetta="Modello" aiuto="«Automatico» sceglie ogni volta il più economico tra quelli collegati; se uno non risponde passa al prossimo.">
        <select value={ai.dati.scelto} onChange={e => scegli(e.target.value)}>
          <option value="auto">Automatico, il più economico</option>
          {ai.dati.modelli.map(m => <option key={m.id} value={m.id}>{m.nome} ({m.fornitore}){m.prezzo ? `, ${m.prezzo[0]}/${m.prezzo[1]} $ per milione di token` : ''}</option>)}
        </select></Campo>
      <Campo etichetta="Prova: chiedi una bozza"><textarea rows={2} value={richiesta} onChange={e => setRichiesta(e.target.value)} /></Campo>
      <div className="modulo__azioni"><button type="button" className="btn" onClick={prova} disabled={attesa}>{attesa ? 'Scrivo…' : 'Scrivi la bozza'}</button></div>
      <Errore testo={errore} />
      {bozza && <pre className="bozza">{bozza}</pre>}
    </div>);
}

export function SceltaAi() {
  const { org } = useOrg();
  const admin = useIo()?.ruolo === 'admin';
  const c = useDati(`/org/${org.slug}/connettori`, [org.slug]);
  const di = t => (c.dati || []).find(x => x.tipo === t);
  const togli = async t => { if (!confirm('Scollegare? La chiave viene cancellata.')) return; await api(`/org/${org.slug}/connettori/${t}`, { metodo: 'DELETE' }); c.ricarica(); };
  return (
    <section className="foglio modulo"><h2 className="sezione__titolo">AI</h2>
      <p className="tabella__meta">Scrive i post, propone il piano del mese, risponde dalla Memoria. Ogni organizzazione usa le sue chiavi, pagate da lei al fornitore.</p>
      <ul className="connettori">{AI.map(([f, nome, dove]) => {
        const x = di('ai_' + f);
        return <Voce key={f} logo={{ claude: 'claude', openai: 'openai', gemini: 'gemini' }[f] || 'ai'} titolo={nome} admin={admin} collegato={!!x} dettaglio={x ? (x.url ? `${x.modello} su ${x.url}` : `chiave ${x.fine}${x.gratuita ? ', piano gratuito' : ''}`) : dove} togli={() => togli('ai_' + f)}>
          <Collega tipo={'ai_' + f} fatto={c.ricarica} campi={f === 'altro' ? [['url', 'Indirizzo (https://…/v1)'], ['modello', 'Nome del modello'], ['chiave', 'Chiave, se serve', 'segreto']]
            : [['chiave', 'Chiave', 'segreto'], ...(f === 'gemini' ? [['gratuita', 'È una chiave del piano gratuito', 'spunta']] : [])]}
            aiuto={f === 'gemini' ? 'Nell\x27Unione europea il piano gratuito di Gemini non vale per le app: serve il piano a pagamento.' : null} />
        </Voce>; })}</ul>
      <SceltaModello c={c} />
    </section>);
}

// Canali social: si collegano in Postiz con il loro accesso; qui si vede lo stato e si apre il collegamento.
const SOCIAL = [['facebook', 'Facebook', 'Pagina Facebook'], ['instagram', 'Instagram', 'Account professionale, collegato alla pagina Facebook'], ['linkedin', 'LinkedIn, profilo', 'Pubblica come persona'],
  ['linkedin-page', 'LinkedIn, pagina', 'Serve l\x27accesso approvato da LinkedIn'], ['x', 'X', 'A pagamento: X fa pagare ogni post al proprietario dell\x27app'], ['tiktok', 'TikTok', 'I post restano privati finché TikTok non approva l\x27app']];
function Social({ c, admin }) {
  const { org } = useOrg();
  const pz = c.dati?.find(x => x.tipo === 'postiz');
  const canali = useDati(pz ? `/org/${org.slug}/postiz/canali` : null, [!!pz]);
  const [errore, setErrore] = useState('');
  const collega = async k => { setErrore(''); try { open((await api(`/org/${org.slug}/postiz/collega`, { metodo: 'POST', dati: { canale: k } })).url, '_blank', 'noopener'); } catch (e) { setErrore(e.message); } };
  const togli = async () => { if (!confirm('Scollegare Postiz? I post programmati restano in Postiz.')) return; await api(`/org/${org.slug}/connettori/postiz`, { metodo: 'DELETE' }); c.ricarica(); };
  return (<>
    <h3>Social</h3>
    <p className="tabella__meta">I post partono da Postiz, installato accanto a JazzSocial. Postiz è in inglese: i nomi dei menu restano i suoi.</p>
    {!pz && <ol className="passi-postiz tabella__meta"><li>Apri Postiz ed entra con il tuo account.</li><li>Nel menu apri <strong>Settings</strong>, poi la scheda <strong>Agents / Dev</strong>.</li><li>Accanto ad <strong>API Key</strong> premi <strong>Copy</strong>.</li><li>Torna qui, premi Collega accanto a Postiz e incolla la chiave.</li></ol>}
    <ul className="connettori">
      <Voce logo="postiz" titolo="Postiz" admin={admin} collegato={!!pz} dettaglio={pz ? `chiave ${pz.fine}` : 'la chiave di Postiz'} togli={togli}>
        <Collega tipo="postiz" fatto={c.ricarica} campi={[['chiave', 'Chiave di Postiz', 'segreto']]} />
      </Voce>
      {pz && SOCIAL.map(([k, nome, nota]) => {
        const x = (canali.dati || []).filter(i => i.tipo === k || (k === 'instagram' && i.tipo === 'instagram-standalone'));
        return <li key={k} className="connettore"><div className="connettore__testa"><Logo di={k} /><strong>{nome}</strong>
          {x.length ? (x.some(i => i.da_ricollegare) ? <span className="tag tag--rosso">Da controllare</span> : <span className="tag tag--fatto">Collegato</span>) : <span className="tag tag--grigio">Da collegare</span>}
          <span className="tabella__meta">{x.length ? `${x.length} account` : nota}</span>
          {admin && <span className="connettore__azioni"><button type="button" className="btn btn--piccolo" onClick={() => collega(k)}>{x.some(i => i.da_ricollegare) ? 'Ricollega' : x.length ? 'Aggiungi un account' : 'Collega'}</button></span>}</div>
          {x.length > 0 && <ul className="connettore__account">{x.map(i => <li key={i.id}>{i.nome}{i.da_ricollegare && <> <span className="tag tag--rosso">Da ricollegare</span></>}{!i.attivo && <> <span className="tag">Spento in Postiz</span></>}</li>)}</ul>}</li>;
      })}
    </ul>
    {pz && <p className="tabella__meta">Il collegamento si apre in Postiz in una scheda nuova. Fatto lì, torna qui: <button type="button" className="btn btn--piccolo btn--testo" onClick={canali.ricarica}>aggiorna</button></p>}
    <Errore testo={errore} />
  </>);
}

export default function Connettori() {
  const { org } = useOrg();
  const admin = useIo()?.ruolo === 'admin';
  const { parametri } = usePercorso();
  const c = useDati(`/org/${org.slug}/connettori`, [org.slug]);
  const [errore, setErrore] = useState(''), [esito, setEsito] = useState('');
  const di = t => (c.dati || []).find(x => x.tipo === t);
  const google = (c.dati || []).filter(x => x.tipo.startsWith('google:'));
  const togli = async t => { if (!confirm('Scollegare? Le chiavi vengono cancellate.')) return; await api(`/org/${org.slug}/connettori/${encodeURIComponent(t)}`, { metodo: 'DELETE' }); c.ricarica(); };
  const collegaGoogle = async () => { setErrore(''); try { location.href = (await api(`/org/${org.slug}/google/collega`, { metodo: 'POST' })).url; } catch (x) { setErrore(x.message); } };
  useEffect(() => { const g = parametri.get('google'); if (g) setEsito({ ok: 'Account Google collegato.', annullato: 'Collegamento a Google annullato.', errore: 'Google non ha dato il permesso: riprova.' }[g] || ''); }, []);
  const figma = di('figma'), hf = di('higgsfield');
  return (
    <section className="foglio modulo">
      <h2 className="sezione__titolo">Collegamenti</h2>
      <p className="tabella__meta">Ogni organizzazione usa i suoi account e le sue chiavi. Le chiavi restano cifrate sul server e non si rivedono più.{!admin && ' Solo l\x27amministratore li collega.'} Le chiavi AI sono nella scheda AI.</p>
      {esito && <p className="nastro" role="status">{esito}</p>}
      <Errore testo={errore} />
      <h3>Posta e documenti</h3>
      <ul className="connettori">
        {google.map(g => <Voce key={g.tipo} logo="drive" titolo={g.email} admin={admin} collegato dettaglio="immagini da Drive, liste di contatti da Google Sheets, in sola lettura" togli={() => togli(g.tipo)} />)}
      </ul>
      {admin && <div className="modulo__azioni"><button type="button" className="btn" onClick={collegaGoogle}><Logo di="google" />{google.length ? 'Collega un altro account Google' : 'Collega Google Drive'}</button></div>}
      <Social c={c} admin={admin} />
      <h3>Grafica</h3>
      <ul className="connettori">
        <Voce logo="figma" titolo="Figma" admin={admin} collegato={!!figma} dettaglio={figma ? figma.email : 'un token personale, da Impostazioni, Sicurezza'} togli={() => togli('figma')}>
          <Collega tipo="figma" fatto={c.ricarica} campi={[['chiave', 'Token personale', 'segreto']]} />
        </Voce>
        <Voce logo="higgsfield" titolo="Higgsfield" admin={admin} collegato={!!hf} dettaglio={hf ? `chiave ${hf.fine}` : 'immagini e video con l\x27AI, a crediti prepagati'} togli={() => togli('higgsfield')}>
          <Collega tipo="higgsfield" fatto={c.ricarica} campi={[['chiave', 'Chiave', 'segreto'], ['segreto', 'Segreto', 'segreto']]} aiuto="Dal pannello API di Higgsfield. Ogni immagine o video consuma crediti." />
        </Voce>
        <Voce logo="canva" titolo="Canva" admin={admin} dettaglio="Canva apre la sua API solo alle app approvate: intanto le grafiche si caricano in Immagini." />
        <Voce logo="claudedesign" titolo="Claude Design" admin={admin} dettaglio="Non ha ancora un'API: le grafiche si caricano in Immagini." />
      </ul>
    </section>);
}
