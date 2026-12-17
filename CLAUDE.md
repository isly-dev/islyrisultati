# Isly Calcio

App per il telefono, in italiano e in inglese: pronostici sul calcio tra amici, calcetto e prenotazione dei campi. Next.js 15 (App Router, Server Actions), Supabase (Postgres, Auth, RLS), Tailwind 3, Capacitor per Android. Come funziona e come si configura: `README.md`. `docs/PROMPT_CLAUDE_CODE.md` è vecchio: non seguirlo.

## A che punto siamo (16 dicembre 2026)

Pubblicato il 16 dicembre 2026 (migrazioni fino a `0014`):

- **Scelta iniziale:** risultati o calcetto. Si può fare solo uno dei due, o entrambi.
- **Pagina iniziale** (`app/page.tsx`): in cima i riquadri colorati "Prenota un campo", "Calcetto con gli amici" e "Partite e risultati" (`components/Shortcuts.tsx`); chi ha già un calcetto vede solo il primo e l'ultimo, affiancati, poi due sezioni separate: Calcetto, in un riquadro verde, e Pronostici. In ognuna il primo gioco è in grande e gli altri dello stesso tipo stanno sotto, chiusi in una riga sola che si apre con un tocco (uno solo si vede subito). Le date vicine sono "Stasera", "Oggi" e "Domani" (`nearDay`), mai nei messaggi da mandare. Di ogni lega si vede la partita in corso o la prima da pronosticare, e si salva da lì (`lib/home.ts`, `lib/homeServer.ts`, `components/LeagueCard.tsx`). Ogni sezione ha il suo tasto per iniziare ("+ Nuova partita", "+ Nuovo gioco"); il codice invito sta sotto i giochi. Legge solo le partite dei prossimi 15 giorni: mai caricare la stagione intera qui.
- **Partitella** (`app/p`, `app/partitella`): chi riceve il link risponde senza account. Si crea e si modifica con lo stesso modulo (`components/PickupForm.tsx`); se il campo è prenotato dall'app, per cambiare bisogna prima disdirlo. Il prezzo non si chiede: arriva dal campo. Se il campo si prenota dall'app, nel modulo ci sono i suoi orari liberi al posto dell'ora. Inviti per nome (`pickup_invites`, link `?per=`): chi organizza vede chi ha risposto anche con un altro nome, e chi è in sospeso; gli altri quei nomi non li vedono. Rigioca (`?rigioca=`) apre il modulo già compilato, una settimana dopo; in home compare un'ora dopo l'inizio, per 14 giorni, finché non si crea un'altra partita. Il campo si vede sempre, anche con un solo giocatore. Chi organizza tocca una maglia vuota e aggiunge qualcuno a mano o con un invito: resta in quel posto (`seats` in `lib/pickup.ts`, colonna `spot`), e Rifai squadre azzera i posti.
- **Campi** (`app/campi`, `app/gestore`): si sceglie la città e si vedono sulla mappa (Leaflet e OpenStreetMap); orari liberi per chi gioca, calendario per il gestore.
- **Partite** (`app/partite`): tutte le partite di una competizione; `g/[id]/partite` solo quelle della lega. L'elenco (`components/MatchList.tsx`) parte dalla diretta o dall'ultima finita: sopra le passate, sotto le future. Toccando una partita iniziata si aprono possesso palla, tiri in porta, gol, rigori, cartellini e VAR (`lib/matchDetails.ts`, letti da ESPN al momento, non salvati).
- **In piedi** (`panoramica/[match]`, `panoramica/in-piedi`): ogni gol elimina chi non può più prendere l'esatto; chi è fuori può gufare.
- **Panoramica** (`panoramica/Board.tsx`): partita in evidenza, classifica che si muove, schedine di tutti, conto di esatti, a punti e sbagliati.
- **Lingue:** italiano e inglese. Vale la scelta in Impostazioni (cookie `lingua`), se no la lingua del telefono: italiano se è la prima, inglese per tutte le altre. Per notifiche ed email la lingua sta in `profiles.push_prefs.lang`.
- **Stili:** solo tre, si scelgono in Impostazioni: Giorno, Notte (predefinito) e Tabellone. Stadio 3D e Schedina sono stati tolti.

Provato con Supabase locale: `tests/e2e/giro.spec.ts` e `tests/e2e/partitella.spec.ts` (ospite, prenotazione, gestore) passano. In piedi e gufi solo con test di logica.

Da fare sui campi di Termoli: confermare telefoni e posizioni (fonti in `supabase/campi_termoli.sql`); a Via Pertini e Via Asia manca il telefono.

## Decisioni prese

- **Grafica:** il ridisegno con le maglie (branch locale `ridisegno`) è stato provato e scartato il 16 dicembre 2026: non riproporlo.
- **"Isly Calcio" sta in alto in ogni pagina** (`components/Brand.tsx`) e porta alla pagina iniziale. Un nuovo gioco si crea solo da lì.
- **Si parte solo da Termoli.** Lì i campi si prenotano ancora per telefono. Un campo senza gestore iscritto mostra Chiama, non Prenota.
- **Chi riceve un invito non deve scaricare niente** per rispondere.
- **Dal browser si invita a scaricare l'app** (`components/GetApp.tsx`), con una striscia che si chiude per 7 giorni. Mai sulle pagine di invito.
- **L'app si usa in qualsiasi modo:** una partitella non ha bisogno di una lega, e viceversa. Si può usare anche solo per prenotare un campo.
- **Si paga al campo, in contanti.** L'app non prende soldi.
- **Panoramica:** le partite entrano al fischio d'inizio, quelle in corso stanno in alto. Niente griglia con tutte le partite.
- **I pronostici degli altri restano coperti** fino al fischio d'inizio. Lo garantisce il database, non solo l'interfaccia.

## Da fare

- Notifiche di In piedi, al massimo due a partita: "Sei fuori" e "Sei rimasto solo tu". Proposte, da confermare.
- Fischio finale della partitella: risultato, voti, squadre pari. Oggi le squadre sono a caso.
- Nome: dal 16 dicembre è "Isly Calcio". Indirizzo (`islyrisultati.vercel.app`) e ID Android (`dev.isly.risultati`) restano quelli. Il nome sotto l'icona cambia col prossimo APK.
- Email col codice: il testo in due lingue (`supabase/templates/accesso.html`) non è ancora online, serve `supabase config push`.
- Immagine "Ultimo in piedi" dentro l'app Android: oggi parte solo il testo.
- Nuovo APK, perché i link `/p/` si aprano nell'app.

## Regole

- Testi in italiano semplice, frasi corte, niente emoji.
- Ogni testo passa da `t('testo italiano')`: `await getT()` sul server (`lib/lang.ts`), `useT()` nei componenti client (`components/Lang.tsx`). L'inglese va in `lib/en.ts`; se manca, il typecheck si ferma. Nel database turni ed errori restano in italiano e si traducono quando si mostrano.
- Gli stili sono in `lib/style.ts` e `app/globals.css` (Notte è il predefinito). Usa le variabili (`bg-paper`, `text-ink`, `text-accent`; per la Panoramica `--hero`, `--hot`, `--exact`…), mai colori fissi, e prova ogni schermata in tutti gli stili, a 390 px.
- Niente stemmi dei club né loghi di altre app: sigle e colori.
- La logica sta in `lib/`, pura e con test in `tests/`. Partitelle, prenotazioni e gufi passano solo dal server: tabelle e funzioni sono chiuse alle API pubbliche.
- Le migrazioni già scritte non si modificano: se ne aggiunge una nuova.
- Non usare `loading.tsx`: il motivo è in `components/BottomNav.tsx`.
- Prima di ogni commit: `npm run typecheck && npm test && npm run build`. `npm test` usa un Postgres in memoria, senza Docker.
