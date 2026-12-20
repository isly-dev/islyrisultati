# Isly Calcio

Gioco di pronostici di calcio tra amici, in stile Kicktipp: gruppi privati, pronostici per giornata, classifica, scontri diretti, coppa a eliminazione e panoramica dei pronostici. È una PWA: dal telefono si può installare con "Aggiungi a schermata Home".

Stack: Next.js 15 (App Router, Server Actions), Supabase (Postgres, Auth, RLS), Tailwind, dati partite da football-data.org.

## Competizioni

Ogni gioco segue una competizione, scelta quando lo crei: Serie A, Premier League, LaLiga, Bundesliga, Ligue 1, Eredivisie, Primeira Liga, Championship, Champions League, Europei e Mondiali (il piano gratuito di football-data.org, senza Brasileirão).

- Le fasi a eliminazione diretta diventano turni da pronosticare, per esempio "Ottavi · andata" o "Finale".
- Europei e Mondiali si possono scegliere appena esce il calendario della prossima edizione.
- Nel piano gratuito risultati e calendari arrivano con qualche minuto di ritardo. Per il vero live serve un piano a pagamento di football-data.org: il codice resta lo stesso.

## Cosa c'è oltre a Kicktipp

- **Jolly ★**: un pronostico a giornata vale doppio. Si sposta finché la partita non inizia.
- **Bonus controcorrente 🔥**: punti extra se indovini un esito scelto da pochi (soglia configurabile, di default ≤25% del gruppo con almeno 4 pronostici).
- **Domande bonus**: domande sulla stagione con scadenza (scudetto, capocannoniere…). Si possono accettare più risposte valide separate da `|`.
- **Scontri diretti**: un avversario ogni giornata. Vince chi fa più punti; vittoria 3, pareggio 1.
- **Coppa del gruppo**: tabellone con teste di serie prese dalla classifica, un turno per giornata.
- **Punti provvisori** durante le partite in corso.

Le regole dei punti si configurano per ogni gruppo. Di default sono come Kicktipp: esatto 4, differenza 3, esito 2.

## Panoramica

In alto la partita in corso, sotto la classifica di giornata o generale con il pronostico di ognuno su quella partita. Le partite entrano nella striscia al fischio d'inizio.

- Le frecce ▲▼ dicono quanto quella partita sta spostando la classifica.
- Al gol va in evidenza la partita che ha segnato, se non ne hai scelta una tu.
- Toccando una partita della striscia si vede cosa avevano detto tutti; toccando un nome la sua schedina accanto alla tua; con ‹ › le altre giornate.

## In piedi

Si apre toccando la partita grande nella Panoramica. Trasforma i risultati esatti in un gioco a eliminazione: a ogni gol cade chi non può più prendere l'esatto. I punti della lega non cambiano.

- Si ricalcola sempre dal punteggio attuale: se il VAR toglie un gol, chi era caduto si rialza.
- Chi è fuori può gufare uno ancora in piedi: un gufo a testa per partita, senza ripensamenti.
- Se l'esatto lo prende uno solo (con almeno 3 pronostici), si può condividere l'immagine "Ultimo in piedi". Dentro l'app Android per ora parte solo il testo.

Per modificare le partitelle e invitare per nome vanno eseguite `0015_modifica_partitella.sql` e `0016_inviti_per_nome.sql`, prima di pubblicare.

Per i gufi va eseguita `supabase/migrations/0013_in_piedi.sql`; senza, tutto il resto funziona.

## Partitella e campi

Chi entra per la prima volta sceglie se giocare ai risultati, a calcetto o a tutti e due. Una partitella non ha bisogno di un gruppo.

- Chi organizza sceglie giorno, campo e numero di giocatori, poi manda il link `/p/CODICE`.
- Chi riceve il link risponde "Ci sono" o "Non posso" **senza account**: lo riconosce un cookie nel suo browser. Se poi entra con l'account, la risposta diventa sua.
- Gioca chi risponde prima, gli altri vanno in lista d'attesa ed entrano da soli se qualcuno rinuncia.
- I nomi li vede chiunque abbia il link. Tabelle e funzioni delle partitelle sono chiuse alle API pubbliche: passano solo dal server.

Per attivarla, **prima** di mettere online il codice:

1. Esegui `supabase/migrations/0011_partitella.sql` e poi `supabase/migrations/0012_prenotazioni.sql`.
2. Controlla telefoni e prezzi in `supabase/campi_termoli.sql`, poi eseguilo. Gli altri campi si aggiungono nella tabella `pitches`.
3. I link `/p/` si aprono nell'app Android solo con un APK nuovo. Con quello vecchio si aprono nel browser.

### Prenotazione con il gestore

Un campo con un gestore iscritto mostra gli orari liberi e il tasto Prenota; gli altri restano con Chiama.

1. Nell'SQL Editor di Supabase: `select pitch_invite('Termoli', 'Via Pertini');`. Torna un percorso `/gestore/entra/...`.
2. Manda al gestore il link completo (`https://islyrisultati.vercel.app/gestore/entra/...`). Vale una volta sola, per 30 giorni.
3. Il gestore entra con la sua email, aggiunge campi e prezzi, sceglie gli orari e salva.

Una richiesta tiene occupato l'orario finché il gestore non risponde. Con "Conferma da sola" il campo è preso subito. Due prenotazioni sovrapposte sullo stesso campo le vieta il database. Il telefono di chi prenota lo vede solo il gestore. L'app non prende pagamenti.

`npm test` prova anche queste regole su un Postgres in memoria, senza Docker.

## Notifiche sul telefono

Dalla pagina iniziale ognuno tocca "Attiva notifiche su questo telefono" e sceglie cosa ricevere:

- **Pronostici mancanti:** 3 ore prima della prima partita del turno.
- **Punti a fine partita:** per esempio "Finale Milan–Lazio 2–1 · +9 punti col Jolly". Se finiscono più partite insieme arriva un solo messaggio.
- **Fine turno:** punti, posizione in classifica e risultato dello scontro diretto.
- **Domande bonus** che scadono entro 6 ore senza risposta.

Su Android funzionano da Chrome. Su iPhone funzionano solo dall'app aggiunta alla schermata Home (iOS 16.4 o successivo): l'app lo spiega da sola.

Per attivarle:

1. Genera le chiavi con `npx web-push generate-vapid-keys`.
2. Su Vercel metti la chiave pubblica in `NEXT_PUBLIC_VAPID_PUBLIC_KEY` e quella privata in `VAPID_PRIVATE_KEY`. La privata non va condivisa con nessuno.
3. Imposta `VAPID_SUBJECT` con una tua email, nel formato `mailto:...`.

Le notifiche dei risultati partono dall'aggiornamento delle partite, quelle dei promemoria dal job orario `/api/reminders`. La stessa notifica non viene mai mandata due volte.

## Campi iscritti dai proprietari

Chi ha un campo lo iscrive da solo da `/gestore/nuovo` (anche da Campi e da Impostazioni). Il campo resta in attesa, e lo vede solo chi lo gestisce, finché un amministratore non lo approva da `/admin`.

Chi è amministratore si decide su Vercel, con `ADMIN_EMAILS`: le email separate da virgole. Senza, `/admin` non si apre per nessuno. Gli amministratori ricevono una notifica per ogni campo nuovo, il gestore una quando il campo è approvato o rifiutato.

Le foto dei campi stanno nel bucket pubblico `campi` di Supabase Storage (lo crea la migrazione `0020`).

## Promemoria email

Il giorno prima di ogni turno, chi ha ancora pronostici mancanti riceve un'email con l'elenco delle partite e un pulsante per compilarle. Arriva una sola email per turno, e ognuno può disattivarle dalla pagina iniziale.

Per attivarli:

1. Crea un account su resend.com e verifica un dominio, per esempio `isly.dev`, aggiungendo i record DNS che ti indica.
2. Inserisci `RESEND_API_KEY`, `REMINDER_FROM` e `APP_URL` nelle variabili su Vercel.
3. Esegui `supabase/cron_live.sql`, che pianifica anche `/api/reminders` ogni ora.

## Sicurezza

- I pronostici si bloccano al calcio d'inizio direttamente nel database (trigger) e non si possono spostare su un'altra partita. Non si aggirano neanche chiamando le API a mano.
- I pronostici degli altri diventano visibili solo dal calcio d'inizio (Row Level Security).
- Le risposte alle domande bonus restano nascoste fino alla scadenza.
- Nomi e profili sono visibili solo a chi gioca nello stesso gruppo.
- L'admin non può cambiare competizione, stagione, proprietario o codice invito di un gioco già creato.
- I turni già salvati non cambiano numero anche se il calendario delle coppe viene aggiornato, così scontri diretti e coppa non si spostano.

## Installazione

1. **Supabase**: crea un progetto e in SQL Editor esegui, in ordine, i sei file di `supabase/migrations` (da 0001 a 0006).
2. **Auth**: in Authentication → URL Configuration imposta Site URL e il redirect `https://TUO-DOMINIO/auth/callback`. Per far entrare con il codice di 6 cifre incolla `supabase/templates/accesso.html` in **entrambi** i template email "Confirm signup" (primo accesso) e "Magic Link" (accessi successivi), e imposta a 6 la lunghezza del codice.
3. **football-data.org**: registrati gratis e prendi la chiave. Il piano gratuito include la Serie A.
4. **Variabili**: copia `.env.example` in `.env.local` e compilala.
5. Avvio in locale:
   ```bash
   npm install
   npm test          # test del motore punti/scontri/coppa
   npm run dev
   ```
6. **Primo caricamento partite**: chiama `curl "http://localhost:3000/api/sync?secret=IL_TUO_CRON_SECRET"` due volte, a un minuto di distanza.
   - Ogni chiamata aggiorna fino a 8 competizioni, per stare nel limite di 10 chiamate al minuto del piano gratuito.
   - La priorità va alle competizioni con partite in corso, poi a quelle usate dai gruppi, poi alle aggiornate da più tempo.
   - Per una sola competizione: aggiungi `&code=PL`.
7. **Deploy su Vercel**: importa il repo e inserisci le stesse variabili.
   - Il cron in `vercel.json` gira una volta al giorno (limite del piano Hobby).
   - Per aggiornare i risultati ogni 5 minuti usa `supabase/cron_live.sql`.

## Provare tutto in locale

Serve Docker. Non tocca mai il progetto online.

```bash
npx supabase start     # database, login e posta finta (http://127.0.0.1:54324)
npm run test:e2e       # giro completo con due giocatori, su schermo da telefono
```

- I test usano Google Chrome e un finto football-data.org. La porta 3000 deve essere libera.
- **Attenzione:** `test:e2e` svuota il database locale prima di partire.
- Per `npm run dev` metti in `.env.local` le chiavi stampate da `npx supabase start`.

## App Android

L'APK apre il sito online (`capacitor.config.ts`): le modifiche al sito arrivano senza reinstallarlo. Va ricostruito solo se cambia qualcosa in `android/`, `native/` o nei plugin Capacitor.

```bash
npm run apk            # costruisce l'APK firmato
npm run apk pubblica   # lo costruisce e lo mette in download su /scarica
```

- Servono Java 21, Android SDK e `.env.produzione.local` (solo per pubblicare).
- Prima di ogni rilascio aumenta `versionCode` e `versionName` in `android/app/build.gradle`.
- La firma sta in `~/.isly`, fuori dal repo. **Fanne una copia:** se la perdi, chi ha già l'app non potrà più aggiornarla.
- Gli inviti si aprono nell'app grazie a `public/.well-known/assetlinks.json`, che contiene l'impronta della firma.
- Notifiche (Firebase): per costruire l'APK serve `android/app/google-services.json`, scaricato dalla console Firebase. Per inviarle serve la variabile `FIREBASE_SERVICE_ACCOUNT` su Vercel, con la chiave dell'account di servizio.

## Prossimi passi con Claude Code

In `docs/PROMPT_CLAUDE_CODE.md` c'è il prompt per far girare l'app, metterla online e trasformarla in app scaricabile (APK Android e iPhone).

## Struttura

```
app/
  page.tsx                 i miei gruppi, crea/entra
  login/                   accesso via email (link o codice)
  join/[code]/             link d'invito
  g/[id]/                  home del gruppo
  g/[id]/pronostici/       inserimento pronostici + Jolly
  g/[id]/panoramica/       partita in diretta e classifica che si muove; [match] e in-piedi: il gioco a eliminazione
  g/[id]/classifica/       generale · scontri diretti · coppa
  g/[id]/statistiche/      le tue statistiche e grafico
  g/[id]/bonus/            domande bonus
  g/[id]/gruppo/           membri, invito, impostazioni admin
  api/sync/                import calendario e risultati
  actions.ts               server actions
lib/engine.ts              logica pura del gioco (testata)
lib/group.ts               caricamento dati del gruppo
supabase/migrations/       schema, trigger, RLS
```

## Note

- Accanto ai nomi delle squadre c'è una striscia con i colori sociali (`lib/kits.ts`), non i loghi: quelli ufficiali sono marchi registrati.
- Per aggiungere una competizione (per esempio con un piano a pagamento): una riga nella tabella `competitions` e una voce in `lib/competitions.ts`.
