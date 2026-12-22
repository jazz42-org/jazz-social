-- JazzSocial, schema iniziale. Accesso, enti, chiavi e collegamenti come in JazzAsso; poi piano editoriale, newsletter, contatti, link.

-- Accesso
CREATE TABLE utenti (id INTEGER PRIMARY KEY, email TEXT UNIQUE NOT NULL, nome TEXT NOT NULL, ruolo TEXT NOT NULL DEFAULT 'membro' CHECK (ruolo IN ('admin', 'membro', 'lettore')),
  hash TEXT NOT NULL, attivo INTEGER NOT NULL DEFAULT 1, creato TEXT NOT NULL DEFAULT (datetime('now')), ultimo_accesso TEXT);
CREATE TABLE sessioni (hash TEXT PRIMARY KEY, utente_id INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, scade INTEGER NOT NULL);
CREATE TABLE inviti (id INTEGER PRIMARY KEY, hash TEXT UNIQUE NOT NULL, email TEXT NOT NULL, ruolo TEXT NOT NULL, org TEXT NOT NULL DEFAULT '[]', creato TEXT NOT NULL DEFAULT (datetime('now')), scade INTEGER NOT NULL, usato TEXT);
CREATE TABLE tentativi (chiave TEXT NOT NULL, quando INTEGER NOT NULL);
CREATE INDEX tentativi_chiave ON tentativi (chiave);
CREATE TABLE preferenze (utente_id INTEGER PRIMARY KEY REFERENCES utenti(id) ON DELETE CASCADE, dati TEXT NOT NULL DEFAULT '{}');

-- Enti: opzioni tiene modello AI e stile dell'ente (JSON)
CREATE TABLE organizzazioni (id INTEGER PRIMARY KEY, slug TEXT UNIQUE NOT NULL, nome TEXT NOT NULL, sito TEXT, logo TEXT, logo_fondo TEXT,
  opzioni TEXT NOT NULL DEFAULT '{}', creata TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE utenti_org (utente_id INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, PRIMARY KEY (utente_id, org_id));
CREATE TABLE chiavi_app (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, nome TEXT NOT NULL, hash TEXT UNIQUE NOT NULL,
  ambiti TEXT NOT NULL DEFAULT '["memoria"]', creata TEXT NOT NULL DEFAULT (datetime('now')), ultimo_uso TEXT);

-- Collegamenti: segreti cifrati in dati, ciò che si può mostrare in pubblico
CREATE TABLE connettori (org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, tipo TEXT NOT NULL, dati TEXT NOT NULL, pubblico TEXT NOT NULL DEFAULT '{}',
  creato TEXT NOT NULL DEFAULT (datetime('now')), PRIMARY KEY (org_id, tipo));
CREATE TABLE stati_oauth (hash TEXT PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, utente_id INTEGER NOT NULL REFERENCES utenti(id) ON DELETE CASCADE, scade TEXT NOT NULL);
CREATE TABLE collegamenti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, nome TEXT NOT NULL, url TEXT NOT NULL, chiave TEXT NOT NULL,
  creato TEXT NOT NULL DEFAULT (datetime('now')));

-- File: memoria (documenti e immagini), galleria (immagine), ente (logo e altro). Il nome si può cambiare.
CREATE TABLE documenti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, ambito TEXT NOT NULL, rif_id INTEGER, nome TEXT NOT NULL,
  mime TEXT NOT NULL, byte INTEGER NOT NULL, chiave TEXT NOT NULL UNIQUE, testo TEXT, fonte TEXT NOT NULL DEFAULT 'caricato', creato TEXT NOT NULL DEFAULT (datetime('now')),
  utente_id INTEGER REFERENCES utenti(id) ON DELETE SET NULL);
CREATE INDEX documenti_dove ON documenti (org_id, ambito, rif_id);

-- Firme della newsletter
CREATE TABLE firme (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, nome TEXT NOT NULL, testo TEXT NOT NULL,
  predefinita INTEGER NOT NULL DEFAULT 0, creata TEXT NOT NULL DEFAULT (datetime('now')));

-- Liste di contatti e persone dentro. La fonte dice da dove arrivano; stato: attivo, in attesa di conferma, disiscritto.
CREATE TABLE liste (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, nome TEXT NOT NULL,
  fonte TEXT NOT NULL CHECK (fonte IN ('jazzasso', 'jazzdonor', 'sheets', 'file', 'mano', 'modulo')), config TEXT NOT NULL DEFAULT '{}',
  listmonk_id INTEGER, letta TEXT, esito TEXT, creata TEXT NOT NULL DEFAULT (datetime('now')));
CREATE TABLE contatti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, lista_id INTEGER NOT NULL REFERENCES liste(id) ON DELETE CASCADE,
  email TEXT NOT NULL, nome TEXT, esterno_id TEXT, consenso_data TEXT, consenso_fonte TEXT,
  stato TEXT NOT NULL DEFAULT 'attivo' CHECK (stato IN ('attivo', 'in_attesa', 'disiscritto')), creato TEXT NOT NULL DEFAULT (datetime('now')), aggiornato TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE (lista_id, email));
CREATE INDEX contatti_org ON contatti (org_id, email);

-- Piano editoriale: post sui social e newsletter nello stesso calendario.
CREATE TABLE contenuti (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE,
  tipo TEXT NOT NULL DEFAULT 'post' CHECK (tipo IN ('post', 'newsletter')), titolo TEXT NOT NULL, testo TEXT NOT NULL DEFAULT '',
  canali TEXT NOT NULL DEFAULT '[]', quando TEXT, link TEXT, immagini TEXT NOT NULL DEFAULT '[]',
  stato TEXT NOT NULL DEFAULT 'idea' CHECK (stato IN ('idea', 'bozza', 'approvare', 'programmato', 'pubblicato', 'errore')),
  responsabile_id INTEGER REFERENCES utenti(id) ON DELETE SET NULL, oggetto TEXT, anteprima TEXT, lista_id INTEGER REFERENCES liste(id) ON DELETE SET NULL,
  firma_id INTEGER REFERENCES firme(id) ON DELETE SET NULL, campagna TEXT, esterno TEXT NOT NULL DEFAULT '{}', esito TEXT NOT NULL DEFAULT '{}', errore TEXT,
  creato TEXT NOT NULL DEFAULT (datetime('now')), aggiornato TEXT NOT NULL DEFAULT (datetime('now')), utente_id INTEGER REFERENCES utenti(id) ON DELETE SET NULL);
CREATE INDEX contenuti_quando ON contenuti (org_id, quando);
CREATE TABLE note (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, contenuto_id INTEGER NOT NULL REFERENCES contenuti(id) ON DELETE CASCADE,
  utente_id INTEGER REFERENCES utenti(id) ON DELETE SET NULL, testo TEXT NOT NULL, creata TEXT NOT NULL DEFAULT (datetime('now')));

-- Link brevi con UTM: /l/codice conta il clic e rimanda alla pagina.
CREATE TABLE link (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, codice TEXT UNIQUE NOT NULL, url TEXT NOT NULL,
  campagna TEXT NOT NULL, sorgente TEXT NOT NULL, mezzo TEXT NOT NULL, contenuto_id INTEGER REFERENCES contenuti(id) ON DELETE SET NULL,
  clic INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL DEFAULT (datetime('now')));
CREATE INDEX link_campagna ON link (org_id, campagna);

-- Messaggi di Jazz alla persona (menzioni nelle note, esiti, collegamenti da sistemare)
CREATE TABLE avvisi (id INTEGER PRIMARY KEY, org_id INTEGER NOT NULL REFERENCES organizzazioni(id) ON DELETE CASCADE, utente_id INTEGER REFERENCES utenti(id) ON DELETE CASCADE,
  testo TEXT NOT NULL, a TEXT, letto INTEGER NOT NULL DEFAULT 0, creato TEXT NOT NULL DEFAULT (datetime('now')));
