# Isly Calcio

App per il telefono, in italiano: pronostici sul calcio tra amici, calcetto e prenotazione dei campi. Next.js 15 (App Router, Server Actions), Supabase (Postgres, Auth, RLS), Tailwind 3, Capacitor per Android. Come funziona e come si configura: `README.md`. `docs/PROMPT_CLAUDE_CODE.md` è vecchio: non seguirlo.

## A che punto siamo (16 dicembre 2026)

Sul branch `claude/partitella`, non ancora in `main` né online:

- **Scelta iniziale:** risultati o calcetto. Si può fare solo uno dei due, o entrambi.
- **Partitella** (`app/p`, `app/partitella`): chi riceve il link risponde senza account.
- **Campi** (`app/campi`, `app/gestore`): orari liberi per chi gioca, calendario per il gestore.
- **In piedi** (`panoramica/[match]`, `panoramica/in-piedi`): ogni gol elimina chi non può più prendere l'esatto; chi è fuori può gufare.
- **Panoramica** (`panoramica/Board.tsx`): partita in evidenza, classifica che si muove, schedine di tutti, conto di esatti, a punti e sbagliati.
- **Stili:** cinque, si scelgono in Impostazioni. Notte (blu e rosso) e Giorno (lo stesso, chiaro) sono nuovi.

Provato con Supabase locale: `tests/e2e/giro.spec.ts` e `tests/e2e/partitella.spec.ts` (ospite, prenotazione, gestore) passano. In piedi e gufi solo con test di logica.

Prima di pubblicare: eseguire su Supabase `0011`, `0012`, `0013` in quest'ordine, poi `supabase/campi_termoli.sql` dopo aver controllato telefoni e prezzi. Il 16 dicembre i push su GitHub non facevano partire Vercel.

## Decisioni prese

- **Si parte solo da Termoli.** Lì i campi si prenotano ancora per telefono. Un campo senza gestore iscritto mostra Chiama, non Prenota.
- **Chi riceve un invito non deve scaricare niente** per rispondere.
- **L'app si usa in qualsiasi modo:** una partitella non ha bisogno di una lega, e viceversa.
- **Si paga al campo.** L'app non prende soldi.
- **Panoramica:** le partite entrano al fischio d'inizio, quelle in corso stanno in alto. Niente griglia con tutte le partite.
- **I pronostici degli altri restano coperti** fino al fischio d'inizio. Lo garantisce il database, non solo l'interfaccia.

## Da fare

- Notifiche di In piedi, al massimo due a partita: "Sei fuori" e "Sei rimasto solo tu". Proposte, da confermare.
- Fischio finale della partitella: risultato, voti, squadre pari. Oggi le squadre sono a caso.
- Nome: dal 16 dicembre è "Isly Calcio". Indirizzo (`islyrisultati.vercel.app`) e ID Android (`dev.isly.risultati`) restano quelli. Il nome sotto l'icona cambia col prossimo APK.
- Immagine "Ultimo in piedi" dentro l'app Android: oggi parte solo il testo.
- Nuovo APK, perché i link `/p/` si aprano nell'app.

## Regole

- Testi in italiano semplice, frasi corte, niente emoji.
- Gli stili sono in `lib/style.ts` e `app/globals.css` (Stadio 3D è il predefinito). Usa le variabili (`bg-paper`, `text-ink`, `text-accent`; per la Panoramica `--hero`, `--hot`, `--exact`…), mai colori fissi, e prova ogni schermata in tutti gli stili, a 390 px.
- Niente stemmi dei club né loghi di altre app: sigle e colori.
- La logica sta in `lib/`, pura e con test in `tests/`. Partitelle, prenotazioni e gufi passano solo dal server: tabelle e funzioni sono chiuse alle API pubbliche.
- Le migrazioni già scritte non si modificano: se ne aggiunge una nuova.
- Non usare `loading.tsx`: il motivo è in `components/BottomNav.tsx`.
- Prima di ogni commit: `npm run typecheck && npm test && npm run build`. `npm test` usa un Postgres in memoria, senza Docker.
