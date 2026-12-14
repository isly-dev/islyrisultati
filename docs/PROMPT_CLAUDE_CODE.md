# Prompt per Claude Code

Apri Claude Code nella cartella di questo repo e incolla il testo qui sotto (oppure scrivi: "Segui docs/PROMPT_CLAUDE_CODE.md").

```text
Sei nel repo isly-dev/islyrisultati: "Isly Risultati", app di pronostici sul calcio
tra amici in stile Kicktipp. Next.js 15 (App Router, Server Actions) + Supabase
(Postgres, Auth, RLS) + Tailwind 3, dati da football-data.org. Leggi prima README.md,
supabase/migrations/*.sql, lib/engine.ts e lib/competitions.ts.

IMPORTANTE: il codice è stato scritto senza mai essere avviato. La logica in lib/ ha
test (npm test), ma build, stile e flussi reali non sono mai stati provati.

REGOLE
- Interfaccia sempre in italiano. Mantieni lo stile "schedina": carta crema, inchiostro
  nero, un solo rosso, Barlow Condensed, profondità con ombre nette, niente emoji,
  niente bagliori, niente sfumature viola. Tema scuro automatico.
- Non cambiare la logica di gioco (lib/engine.ts, lib/competitions.ts, lib/reminders.ts,
  lib/notifyText.ts) senza aggiungere o aggiornare i test.
- La sicurezza sta nel database (trigger + RLS): non spostarla nel client.
- Fai un commit per ogni fase, con messaggi in italiano. Chiedimi prima di qualsiasi
  azione che costa soldi o che pubblica qualcosa.

FASE 1 — Farla girare
1. npm install, npm test, npm run typecheck, npm run build: correggi tutti gli errori.
2. Verifica la config Tailwind 3 (colori come variabili rgb, @apply in globals.css).
3. Avvia npm run dev con un progetto Supabase di sviluppo, esegui le 4 migrazioni,
   carica le partite con /api/sync e prova a mano tutto il giro:
   login con codice email → crea gioco → invito → pronostici col tastierino e Jolly →
   panoramica → classifica, scontri diretti, coppa → domande bonus → statistiche.
4. Aggiungi test end-to-end con Playwright per questo giro, su viewport da telefono.

FASE 2 — Online
1. Deploy su Vercel collegato a GitHub. Variabili d'ambiente come da .env.example.
2. pg_cron su Supabase per /api/sync ogni 5 minuti e /api/reminders ogni ora
   (supabase/cron_live.sql).
3. Dominio: risultati.isly.dev (DNS su Cloudflare).
4. Controlla che la PWA si installi da Chrome Android e da Safari iPhone, e che le
   notifiche web arrivino.

FASE 3 — App scaricabile (Capacitor)
1. Aggiungi Capacitor (cartelle android/ e ios/). L'app nativa carica il sito online
   (server.url = https://risultati.isly.dev) con schermata di avvio e icona in stile
   schedina. Se il sito non risponde, mostra una schermata offline in stile.
2. Notifiche native: @capacitor/push-notifications con Firebase Cloud Messaging
   (Android) e APNs tramite FCM (iPhone). Estendi push_subscriptions con una colonna
   platform ('web' | 'android' | 'ios') e il token FCM. In lib/push.ts invia via
   web-push per il web e via firebase-admin per le app native: stessa deduplica,
   stesse preferenze. Nel componente PushSettings, dentro l'app nativa usa il plugin
   nativo al posto del service worker.
3. Funzioni native che danno valore (servono anche per l'approvazione di Apple):
   vibrazione al tocco dei tasti del tastierino e del Jolly, condivisione nativa del
   codice invito, apertura dei link /join/CODICE direttamente nell'app (deep link).
4. Android, download diretto: build release firmata (keystore fuori dal repo, nei
   secrets di GitHub). GitHub Action che a ogni tag vX.Y.Z costruisce l'APK e lo
   allega a una GitHub Release.
5. Pagina /scarica sul sito, in stile schedina: pulsante "Scarica per Android" (link
   all'APK dell'ultima release), istruzioni per "installa app sconosciute", QR code
   da inquadrare. Per iPhone: "Aggiungi alla schermata Home" (PWA) e, quando ci sarà,
   il link all'App Store o a TestFlight.
6. Prepara la pubblicazione sugli store senza inviare nulla: icone, screenshot da
   telefono, descrizione in italiano, privacy policy (pagina /privacy), schede per
   Google Play Console e App Store Connect. Elencami cosa devo fare io (account,
   pagamenti, verifiche).

FASE 4 — Controllo finale
- Tutti i test verdi, build pulita, Lighthouse PWA ok.
- Prova su un Android vero: installazione dall'APK, login, pronostico, notifica.
- Aggiorna il README con le istruzioni di build delle app e di rilascio.

Alla fine di ogni fase dimmi cosa hai fatto, cosa hai provato davvero e cosa resta.
```

## Costi da sapere

- Android: APK scaricabile dal sito, gratis. Google Play: 25 $ una tantum; con un account personale nuovo serve prima un test chiuso con almeno 12 tester per 14 giorni.
- iPhone: nessun download diretto. PWA gratis ("Aggiungi alla schermata Home"), oppure App Store/TestFlight con l'Apple Developer Program a 99 $ l'anno.
