# JazzSocial

Social e newsletter per associazioni, open source.

Con JazzSocial fai il piano editoriale del mese, scrivi i post (anche con l'AI, nello stile dell'ente) e li pubblichi su Facebook, Instagram, LinkedIn, X e TikTok. Mandi le newsletter alle tue liste di contatti, nel rispetto dei consensi, e guardi i risultati delle campagne con i link UTM.

Fa parte di [Jazz42](https://jazz42.org). Licenza MIT.

## Cosa fa

| Sezione | In breve |
|---|---|
| Piano editoriale | calendario del mese o tabella; ogni post ha canali, data, stato (idea, bozza, da approvare, programmato, pubblicato), testo, immagini, link e responsabile. L'AI propone il piano del mese |
| Immagini | la galleria dell'ente: carica dal computer o da Google Drive, rinomina, usa nei post |
| Newsletter | scritte come i post, con oggetto, lista e firma; partono da listmonk |
| Contatti | liste da JazzAsso, JazzDonor, Google Sheet, file (CSV, Excel, ODS), a mano o da un modulo d'iscrizione |
| Risultati | generatore di link con UTM; clic per campagna e per canale; aperture e clic delle newsletter |
| Memoria | documenti e immagini dell'ente: l'AI ci prende spunto |
| Ente | logo, stile (tono, colori, font, post di esempio), firme della newsletter |

Una persona può seguire più organizzazioni con lo stesso account.

## Come è fatto

JazzSocial gira accanto a due programmi open source, ognuno nel suo contenitore Docker:

- **[Postiz](https://github.com/gitroomhq/postiz-app)** pubblica sui social;
- **[listmonk](https://github.com/knadh/listmonk)** manda le newsletter.

Tutti e due hanno licenza AGPL-3.0. Usiamo le loro immagini ufficiali, senza modifiche, e JazzSocial parla con loro solo dalle loro API.

## Installare

Serve un computer o un server con Docker e Docker Compose. Bastano 4 GB di memoria (6 sono meglio) e 15 GB di disco. Va bene anche un server gratuito, per esempio Oracle Cloud Always Free (ARM).

1. Scarica JazzSocial e crea i segreti:

   ```sh
   git clone https://github.com/jazz42-org/jazz-social.git
   cd jazz-social
   ./prepara.sh
   ```

   `prepara.sh` crea il file `.env` con le password, generate a caso.

2. Avvia tutto:

   ```sh
   docker compose up -d
   ```

   La prima volta scarica circa 8 GB e ci vogliono 5–15 minuti. Il lavoro è finito quando `docker compose ps` mostra tutto `running` o `healthy`. Postiz parte per ultimo e ci mette un paio di minuti.

3. **listmonk**: apri <http://localhost:9000>.
   1. Entra con l'utente `admin` e la password che trovi nel file `.env`, alla riga `LISTMONK_ADMIN_PASSWORD`.
   2. Vai in **Users** (menu a sinistra), poi **+ New**.
   3. Scegli il tipo **API**, scrivi il nome `jazzsocial`, lascia il ruolo **Super Admin** e salva.
   4. Copia il token che compare (si vede una volta sola) e incollalo nel file `.env`, alla riga `LISTMONK_TOKEN=`.
   5. Per mandare davvero le email, imposta il server di posta (SMTP) in **Settings → SMTP**.

4. **Postiz**: apri <http://localhost:4007>.
   1. Crea il tuo account.
   2. Vai in **Settings → Agents / Dev** e copia la **API Key** (tasto Copy).
   3. Dopo il tuo, Postiz non lascia creare altri account (`POSTIZ_REGISTRAZIONE_CHIUSA=true` nel `.env`). Per aggiungere un'altra persona a Postiz metti `false`, riavvia, falla registrare e rimetti `true`.

5. Riavvia per leggere il `.env` aggiornato:

   ```sh
   docker compose up -d
   ```

6. **JazzSocial**: apri <http://localhost:5200>.
   1. Crea il primo account: sarai l'amministratore. Se JazzSocial è già online ti chiede il codice di installazione: è nel file `.env`, alla riga `CODICE_INSTALLAZIONE`.
   2. Crea l'organizzazione.
   3. In **Impostazioni → Collegamenti → Postiz** incolla la chiave copiata al punto 4.

Ora puoi creare liste in Contatti, scrivere newsletter e preparare il piano editoriale. I post sui social partono quando colleghi i canali (vedi sotto).

## Collegare i social

Ogni social vuole un'"app" registrata dall'ente sul suo sito per sviluppatori. Le sue chiavi vanno nel file `.env`; poi riavvia con `docker compose up -d`. Dopo, in JazzSocial, **Impostazioni → Collegamenti → Social** ha un **Collega** per ogni canale.

| Social | Cosa serve | Da sapere |
|---|---|---|
| Facebook e Instagram | un'app su developers.facebook.com (`FACEBOOK_APP_ID`, `FACEBOOK_APP_SECRET`) | Funziona subito per chi ha un ruolo nell'app. Per altri account servono la revisione dell'app e la verifica dell'attività di Meta. Instagram vuole un account professionale e immagini JPEG |
| LinkedIn | un'app su linkedin.com/developers (`LINKEDIN_CLIENT_ID`, `LINKEDIN_CLIENT_SECRET`) | Il profilo personale funziona subito. Le pagine aziendali richiedono che LinkedIn approvi l'accesso |
| X | un'app su developer.x.com (`X_API_KEY`, `X_API_SECRET`) | A pagamento: X fa pagare ogni post al proprietario dell'app |
| TikTok | un'app su developers.tiktok.com (`TIKTOK_CLIENT_ID`, `TIKTOK_CLIENT_SECRET`) | Finché TikTok non approva l'app, i post restano privati |

Gli indirizzi di ritorno da dare a ogni social e gli altri dettagli sono nella [documentazione di Postiz](https://docs.postiz.com/providers).

## Google: Drive e Sheets

Facoltativo. Serve per prendere immagini da Drive e liste di contatti da Google Sheets, in sola lettura.

1. Crea un progetto in Google Cloud Console.
2. Crea un ID client OAuth di tipo "applicazione web".
3. Come URI di reindirizzamento metti `PUBBLICO/api/google/ritorno`.
4. Copia l'ID e il segreto nel `.env`, alle righe `GOOGLE_ID` e `GOOGLE_SEGRETO`.

## AI

Facoltativa. Ogni organizzazione mette la sua chiave in **Impostazioni → AI**: Claude, OpenAI, Gemini, OpenRouter o un servizio compatibile. La chiave resta cifrata nel database.

## Metterlo online

Tutte le porte ascoltano solo su `127.0.0.1`. Per aprirle agli altri metti davanti un proxy con https, per esempio Caddy:

```
social.tuoente.it  { reverse_proxy 127.0.0.1:5200 }
postiz.tuoente.it  { reverse_proxy 127.0.0.1:4007 }
```

Poi scrivi gli indirizzi veri nel `.env`: `PUBBLICO=https://social.tuoente.it` e `POSTIZ_PUBBLICO=https://postiz.tuoente.it`. Infine `docker compose up -d`.

Il primo account di JazzSocial, da fuori, chiede il codice di installazione: è il valore di `CODICE_INSTALLAZIONE` nel `.env`.

Se cambi le porte e apri JazzSocial senza proxy davanti, metti `PROXY=0` nel `.env`: così il limite dei tentativi di accesso usa l'indirizzo vero e non quello che il browser dichiara.

listmonk resta interno. Per entrarci usa un tunnel SSH: `ssh -L 9000:127.0.0.1:9000 server`.

## Copie di sicurezza e aggiornamenti

- I dati stanno nei volumi Docker (`docker volume ls`). Per copiarli: `docker compose stop`, poi salva i volumi, poi `docker compose start`.
- Per aggiornare JazzSocial: `git pull` e poi `docker compose up -d --build`.
- Postiz e listmonk hanno versioni fissate in `docker-compose.yml`. Prima di cambiarle leggi le loro note di rilascio.

## Sviluppo

Senza Docker serve Node 24:

```sh
npm install
npm test          # prove automatiche, con Postiz e listmonk finti
npm run dev       # interfaccia e server su http://localhost:5200
```

Per collegare un Postiz o un listmonk già acceso, scrivi `POSTIZ_URL`, `LISTMONK_URL` e `LISTMONK_TOKEN` nel `.env`.

## Consulenza

Se preferisci non installarlo da solo, Jazz42 lo installa sul suo server o sul tuo e ti aiuta a collegare i social. Scrivi a info@jazz42.org.

## Licenze

- JazzSocial: MIT.
- Postiz e listmonk: AGPL-3.0, nei loro contenitori, senza modifiche.
- Font Instrument Sans e IBM Plex Mono: SIL Open Font License, in `app/public/fonts/`.
- I loghi dei servizi sono disegni semplificati, solo per riconoscerli. I marchi sono dei loro proprietari.
