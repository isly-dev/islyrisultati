# Isly Risultati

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

## Sicurezza

- I pronostici si bloccano al calcio d'inizio direttamente nel database (trigger). Non si aggirano neanche chiamando le API a mano.
- I pronostici degli altri diventano visibili solo dal calcio d'inizio (Row Level Security).
- Le risposte alle domande bonus restano nascoste fino alla scadenza.

## Installazione

1. **Supabase**: crea un progetto e in SQL Editor esegui, in ordine, `supabase/migrations/0001_init.sql` e `0002_competitions.sql`.
2. **Auth**: in Authentication → URL Configuration imposta Site URL e il redirect `https://TUO-DOMINIO/auth/callback`. Per far entrare con il codice di 6 cifre (comodo nella PWA) aggiungi `{{ .Token }}` al template email "Magic Link".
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

- Accanto ai nomi delle squadre c'è una striscia con i colori sociali (`lib/kits.ts`), non i loghi: quelli ufficiali sono marchi registrati.
- Per aggiungere una competizione (per esempio con un piano a pagamento): una riga nella tabella `competitions` e una voce in `lib/competitions.ts`.
