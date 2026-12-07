# Isly Risultati

Gioco di pronostici di calcio tra amici, in stile Kicktipp: gruppi privati, pronostici per giornata di Serie A, classifica, scontri diretti, coppa a eliminazione e panoramica dei pronostici. È una PWA: dal telefono si può installare con "Aggiungi a schermata Home".

Stack: Next.js 15 (App Router, Server Actions), Supabase (Postgres, Auth, RLS), Tailwind, dati partite da football-data.org.

## Cosa c'è oltre a Kicktipp

- **Jolly ★**: un pronostico a giornata vale doppio. Si sposta finché la partita non inizia.
- **Bonus controcorrente 🔥**: punti extra se indovini un esito scelto da pochi (soglia configurabile, di default ≤25% del gruppo con almeno 4 pronostici).
- **Domande bonus**: domande sulla stagione con scadenza (scudetto, capocannoniere…). Si possono accettare più risposte valide separate da `|`.
- **Scontri diretti**: un avversario ogni giornata. Vince chi fa più punti; vittoria 3, pareggio 1.
- **Coppa del gruppo**: tabellone con teste di serie prese dalla classifica, un turno per giornata.
- **Risultati live** con punti provvisori in tempo reale.

Le regole dei punti si configurano per ogni gruppo. Di default sono come Kicktipp: esatto 4, differenza 3, esito 2.

## Sicurezza

- I pronostici si bloccano al calcio d'inizio direttamente nel database (trigger). Non si aggirano neanche chiamando le API a mano.
- I pronostici degli altri diventano visibili solo dal calcio d'inizio (Row Level Security).
- Le risposte alle domande bonus restano nascoste fino alla scadenza.

## Installazione

1. **Supabase**: crea un progetto e in SQL Editor esegui `supabase/migrations/0001_init.sql`.
2. **Auth**: in Authentication → URL Configuration imposta Site URL e il redirect `https://TUO-DOMINIO/auth/callback`. Per far entrare con il codice di 6 cifre (comodo nella PWA) aggiungi `{{ .Token }}` al template email "Magic Link".
3. **football-data.org**: registrati gratis e prendi la chiave. Il piano gratuito include la Serie A.
4. **Variabili**: copia `.env.example` in `.env.local` e compilala.
5. Avvio in locale:
   ```bash
   npm install
   npm test          # test del motore punti/scontri/coppa
   npm run dev
   ```
6. **Primo caricamento partite**: `curl "http://localhost:3000/api/sync?secret=IL_TUO_CRON_SECRET"`
7. **Deploy su Vercel**: importa il repo e inserisci le stesse variabili.
   - Il cron in `vercel.json` gira una volta al giorno (limite del piano Hobby).
   - Per i risultati live ogni 5 minuti usa `supabase/cron_live.sql`.

## Struttura

```
app/
  page.tsx                 i miei gruppi, crea/entra
  login/                   accesso via email (link o codice)
  join/[code]/             link d'invito
  g/[id]/                  home del gruppo
  g/[id]/pronostici/       inserimento pronostici + Jolly
  g/[id]/panoramica/       tabella pronostici di tutti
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

- Gli stemmi delle squadre sono badge generici con la sigla. I loghi ufficiali di club e leghe sono marchi registrati: per usarli serve una licenza.
- Per aggiungere altre competizioni (Champions, Serie B…) basta chiamare `syncCompetition('CL')` e creare il gruppo con un altro `competition`. Il campo esiste già nello schema.
