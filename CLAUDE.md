# Isly Calcio

App per il telefono, in italiano e in inglese: pronostici sul calcio tra amici, calcetto e prenotazione dei campi. Next.js 15 (App Router, Server Actions), Supabase (Postgres, Auth, RLS), Tailwind 3, Capacitor per Android. Come funziona e come si configura: `README.md`. `docs/PROMPT_CLAUDE_CODE.md` è vecchio: non seguirlo.

## A che punto siamo (20 dicembre 2026)

Pubblicato il 20 dicembre 2026 (migrazioni fino a `0023`, tutte applicate in produzione):

- **Scelta iniziale:** risultati o calcetto. Si può fare solo uno dei due, o entrambi.
- **Pagina iniziale** (`app/page.tsx`, ridisegnata il 20 dicembre sul modello fornito, con sigle e colori al posto degli stemmi e solo dati veri): in alto a destra Cerca (`app/cerca`), Notifiche e Impostazioni; due riquadri affiancati "Prenota un campo" e "Crea una partita" (`components/Shortcuts.tsx`); "Risultati in diretta" (`LiveStrip`); poi Le mie partite (riquadro verde), Ultimi risultati, Pronostici e i campi da scorrere di lato (`components/PitchStrip.tsx`): "Campi a Termoli", e con "Usa la mia posizione" i "Campi vicini" con la distanza (`lib/geo.ts`). La posizione resta sul telefono: in `localStorage` c'è solo il permesso, per non chiederla di nuovo.
- **Barra in basso** (`components/AppNav.tsx`, nel layout, solo per chi è entrato): Home, Partite, Pronostici (`app/pronostici`), Campi, Profilo. Non c'è nelle leghe (hanno la loro), nelle pagine d'invito, al login, nei campi e nei moduli della partitella (lì c'è il modulo di prenotazione fisso in basso).
- **Fischio finale** (`0019`): chi organizza segna il risultato, Chiari contro Scuri, dopo l'inizio (`pickup_score`); in home gli ultimi 5 dei 30 giorni (`pickup_results`). In ognuna il primo gioco è in grande e gli altri dello stesso tipo stanno sotto, chiusi in una riga sola che si apre con un tocco (uno solo si vede subito). Le date vicine sono "Stasera", "Oggi" e "Domani" (`nearDay`), mai nei messaggi da mandare. Di ogni lega si vede la partita in corso o la prima da pronosticare, e si salva da lì (`lib/home.ts`, `lib/homeServer.ts`, `components/LeagueCard.tsx`). Ogni sezione ha il suo tasto per iniziare ("+ Nuova partita", "+ Nuovo gioco"); il codice invito sta sotto i giochi. Legge solo le partite dei prossimi 15 giorni: mai caricare la stagione intera qui. Ogni partitella mostra una maglia per posto, anche quelle chiuse nella riga (`Shirts` in `components/PickupCard.tsx`).
- **Voti dopo la partitella** (`0023`): da un'ora dopo l'inizio, per 2 giorni, chi era in campo (anche senza account) vota gli altri da 4 a 10. I voti dei singoli non escono dal database (`pickup_votes` dà solo i propri e le medie); le medie ("Pagelle", "Migliore in campo", `best` in `lib/pickup.ts`) si vedono quando hanno votato tutti, a 2 giorni, o quando chi organizza tocca "Mostra i voti adesso"; da lì non si vota più. I giocatori aggiunti a mano non possono votare. Il giro orario `/api/reminders` avvisa chi ha l'account.
- **Partitella** (`app/p`, `app/partitella`): chi riceve il link risponde senza account. Si crea e si modifica con lo stesso modulo (`components/PickupForm.tsx`); se il campo è prenotato dall'app, per cambiare bisogna prima disdirlo. Il prezzo non si chiede: arriva dal campo. Se il campo si prenota dall'app, nel modulo ci sono i suoi orari liberi al posto dell'ora. Inviti per nome (`pickup_invites`, link `?per=`): chi organizza vede chi ha risposto anche con un altro nome, e chi è in sospeso; gli altri quei nomi non li vedono. Rigioca (`?rigioca=`) apre il modulo già compilato, una settimana dopo; in home compare un'ora dopo l'inizio, per 14 giorni, finché non si crea un'altra partita. Il campo si vede sempre, anche con un solo giocatore. Chi organizza tocca una maglia vuota e aggiunge qualcuno a mano o con un invito: resta in quel posto (`seats` in `lib/pickup.ts`, colonna `spot`), e Rifai squadre azzera i posti.
- **Campi** (`app/campi`, `app/gestore`): si sceglie la città e si vedono sulla mappa (Leaflet e OpenStreetMap); orari liberi per chi gioca, calendario per il gestore.
- **Proprietari** (`0020`, stile Airbnb, stessa app per chi gioca e chi gestisce): chiunque iscrive un campo da `/gestore/nuovo` (nome del centro, città, posizione sulla mappa, servizi, descrizione e tutti i suoi campi, fino a 8, ognuno con giocatori e prezzo; diventa prenotabile con orari 17-24 da cambiare). Resta in attesa (`pitches.review`, `active = false`) finché un amministratore (`ADMIN_EMAILS`) non lo approva da `/admin`; rifiutato, si corregge e torna in attesa. Al massimo 3 in attesa per persona. Foto facoltative, fino a 5, rimpicciolite sul telefono, nel bucket pubblico `campi` (`components/Listing.tsx`).
- **Calendario del gestore** (`0021`, stile Airbnb): `/gestore` è "Oggi" (richieste, partite di oggi e dei prossimi 7 giorni, incasso); `/gestore/calendario` il mese (presi su orari, richieste, giorni chiusi); `/gestore/giorno` un orario per riga e i campi come pulsanti, senza tabelle da scorrere: un orario libero si segna, si chiude o cambia prezzo. `/gestore/regole` (Prezzi e chiusure): regole su date, giorni della settimana e orari, per tutti i campi o uno (`slot_rules`: `chiuso`, `aperto`, `prezzo`; vale la più recente; una regola uguale la sostituisce, riaprire una chiusura uguale la toglie). Gli orari chiusi spariscono per chi gioca (`booking_slots` legge `slot_list`); il prezzo dell'orario (`slot_price`) va in prenotazione e partita. Le prenotazioni già fatte restano.
- **Tornei** (`app/tornei`, `app/gestore/tornei`): li crea il gestore per il suo campo (giorni, chiusura iscrizioni, giocatori, squadre, quota pagata al campo, premi). Le squadre si iscrivono con nome, capitano e telefono; il telefono lo vede solo il gestore. In home i primi 3. Formula scelta dal gestore (`0022`): eliminazione diretta (chi è in più passa il primo turno), campionato o gironi e fase finale, con andata e ritorno se vuole. Il sorteggio e il calendario li fa il server (`schedule` in `lib/tournament.ts`), poi nessuno si iscrive o si ritira più. Il gestore tocca una partita per giorno, ora e risultato; nella fase finale un pari vuole i rigori e chi vince passa da solo al turno dopo (`tournament_match_save`). Finiti i gironi, "Manda le prime alla fase finale" (`groupSeeds`). Classifica come in Serie A: 3 punti, poi scontri diretti tra le pari (punti, differenza reti), differenza reti, gol fatti. I capitani ricevono una notifica a sorteggio fatto, partita fissata o spostata, avversario deciso (`matchNews`, `tellTeams` in `app/gestore/actions.ts`); "Tra poco giochi" nelle 3 ore prima, dal giro orario `/api/reminders` (lo chiama Supabase, `supabase/cron_live.sql`).
- **Partite** (`app/partite`): tutte le partite di una competizione; `g/[id]/partite` solo quelle della lega. L'elenco (`components/MatchList.tsx`) parte dalla diretta o dall'ultima finita: sopra le passate, sotto le future. Toccando una partita iniziata si aprono possesso palla, tiri in porta, gol, rigori, cartellini e VAR (`lib/matchDetails.ts`, letti da ESPN al momento, non salvati).
- **In piedi** (`panoramica/[match]`, `panoramica/in-piedi`): ogni gol elimina chi non può più prendere l'esatto; chi è fuori può gufare.
- **Panoramica** (`panoramica/Board.tsx`): partita in evidenza, classifica che si muove, schedine di tutti, conto di esatti, a punti e sbagliati.
- **Lingue:** italiano e inglese. Vale la scelta in Impostazioni (cookie `lingua`), se no la lingua del telefono: italiano se è la prima, inglese per tutte le altre. Per notifiche ed email la lingua sta in `profiles.push_prefs.lang`.
- **Stili:** solo tre, si scelgono in Impostazioni: Giorno, Notte (predefinito) e Tabellone. Stadio 3D e Schedina sono stati tolti.
- **Velocità** (20 dicembre, `0018`): le schede della lega passano da circa 2,3 s a 25 ms.
  - `getGroupData` (`lib/group.ts`) tiene in `unstable_cache` solo quello che è uguale per tutti i membri: lega, membri, partite, domande bonus, e i pronostici e le risposte già visibili a tutti (partita iniziata, domanda scaduta). I propri pronostici e risposte si leggono a parte, con la RLS: quelli coperti non entrano mai nella cache.
  - La chiave è `group_stamp` (SQL): cambia da sola con partite, partite iniziate, domande scadute, lega, membri (nome e foto) e domande. Non ci sono tag da svuotare. Se `getGroupData` legge un dato nuovo, `group_stamp` deve cambiare quando cambia quel dato.
  - Il trigger `matches_touch` aggiorna `updated_at` a ogni modifica di una partita, anche i gol in diretta: senza, la cache mostrerebbe punteggi vecchi.
  - Più di 1000 righe: `readAll` (`lib/groupMatches.ts`), pagine in parallelo.
  - RLS con `(select auth.uid())`; "vedi pronostici" usa `my_groups()`, calcolato una volta per query invece di `is_member()` per riga.
  - `BottomNav` riprepara solo Pronostici e Classifica dopo un gol o un salvataggio; `LiveRefresh` fa al massimo un refresh ogni 3 s.
  - Dove basta l'id si usa `getClaims()`, non `getUser()`: il progetto firma i token con ES256 e la verifica resta in locale.

Provato con Supabase locale: `npm run test:e2e`, 20 su 20 (fa `supabase db reset`: cancella il database locale; i test durano circa 3 minuti). In piedi e gufi solo con test di logica. La privacy dei pronostici prima e dopo `0018` sta in `tests/predictionsDb.test.ts`.

Da fare sui campi di Termoli: confermare telefoni e posizioni (fonti in `supabase/campi_termoli.sql`); a Via Pertini e Via Asia manca il telefono.

## Decisioni prese

- **Grafica:** il ridisegno con le maglie (branch locale `ridisegno`) è stato provato e scartato il 16 dicembre 2026: non riproporlo.
- **"Isly Calcio" sta in alto in ogni pagina** (`components/Brand.tsx`) e porta alla pagina iniziale. Un nuovo gioco si crea solo da lì.
- **Si parte solo da Termoli.** Lì i campi si prenotano ancora per telefono. Un campo senza gestore iscritto mostra Chiama, non Prenota. Al lancio vero il database si azzera: per questo i campi già in elenco non si possono reclamare.
- **Un campo nuovo si vede solo dopo il sì di un amministratore.**
- **Chi riceve un invito non deve scaricare niente** per rispondere.
- **Dal browser si invita a scaricare l'app** (`components/GetApp.tsx`), con una striscia che si chiude per 7 giorni. Mai sulle pagine di invito.
- **L'app si usa in qualsiasi modo:** una partitella non ha bisogno di una lega, e viceversa. Si può usare anche solo per prenotare un campo.
- **Si paga al campo, in contanti.** L'app non prende soldi.
- **Panoramica:** le partite entrano al fischio d'inizio, quelle in corso stanno in alto. Niente griglia con tutte le partite.
- **I pronostici degli altri restano coperti** fino al fischio d'inizio. Lo garantisce il database, non solo l'interfaccia.

## Da fare

Ultimo lavoro (20 dicembre, PR #28-#34, tutto online): calendario del gestore, tornei con formula, calendario, risultati, notifiche, promemoria e scontri diretti, voti dopo la partitella. Da qui si riparte.

- Controllare in Supabase (SQL Editor: `select jobname from cron.job;`) che ci sia `islyrisultati-reminders`. Senza, non partono i promemoria orari: pronostici, partite dei tornei, voti della partitella. Se manca, eseguire `supabase/cron_live.sql` con indirizzo e segreto veri.
- Errore di React #418 (la pagina del server e quella del telefono non coincidono) visto una volta su circa 7 giri dell'e2e della partitella, mai riprodotto. Ora il test scrive in quale pagina nasce: se ricapita, aprire quella pagina con `next dev` per vedere il testo diverso.
- Partitella finita: in alto resta "Si gioca… Mancano N giocatori". Andrebbe mostrato il risultato, o "Finita".
- Squadre pari con le medie dei voti (vedi sotto).
- Provare dal vivo, con account veri: calendario del gestore, un torneo intero con notifiche, i voti di una partitella.
- Notifiche di In piedi, al massimo due a partita: "Sei fuori" e "Sei rimasto solo tu". Proposte, da confermare.
- Fischio finale della partitella: risultato (`0019`) e voti (`0023`) ci sono, mancano le squadre pari (si possono fare con le medie dei voti). Oggi le squadre sono a caso.
- Nome: dal 16 dicembre è "Isly Calcio". Indirizzo (`islyrisultati.vercel.app`) e ID Android (`dev.isly.risultati`) restano quelli. Il nome sotto l'icona cambia col prossimo APK.
- Email col codice: il testo in due lingue (`supabase/templates/accesso.html`) non è ancora online, serve `supabase config push`.
- Immagine "Ultimo in piedi" dentro l'app Android: oggi parte solo il testo.
- Nuovo APK, perché i link `/p/` si aprano nell'app e perché nell'app funzioni "Usa la mia posizione" (permesso nuovo in `AndroidManifest.xml`).

## Regole

- Testi in italiano semplice, frasi corte, niente emoji.
- Ogni testo passa da `t('testo italiano')`: `await getT()` sul server (`lib/lang.ts`), `useT()` nei componenti client (`components/Lang.tsx`). L'inglese va in `lib/en.ts`; se manca, il typecheck si ferma. Nel database turni ed errori restano in italiano e si traducono quando si mostrano.
- Gli stili sono in `lib/style.ts` e `app/globals.css` (Notte è il predefinito). Usa le variabili (`bg-paper`, `text-ink`, `text-accent`; per la Panoramica `--hero`, `--hot`, `--exact`…), mai colori fissi, e prova ogni schermata in tutti gli stili, a 390 px.
- Niente stemmi dei club né loghi di altre app: sigle e colori.
- La logica sta in `lib/`, pura e con test in `tests/`. Partitelle, prenotazioni e gufi passano solo dal server: tabelle e funzioni sono chiuse alle API pubbliche.
- Le migrazioni già scritte non si modificano: se ne aggiunge una nuova.
- Non usare `loading.tsx`: il motivo è in `components/BottomNav.tsx`.
- Prima di ogni commit: `npm run typecheck && npm test && npm run build`. `npm test` usa un Postgres in memoria, senza Docker.
- Pubblicare: prima le migrazioni (`npx supabase@3 db push --remote`, prova con `--dry-run`), poi il codice. Vercel non è collegato a GitHub: dopo il merge in `main` si pubblica a mano con `npx vercel@latest deploy --prod` (`.vercelignore` tiene fuori `.env*`).
- Mai pronostici o risposte coperti in una cache condivisa fra utenti.
