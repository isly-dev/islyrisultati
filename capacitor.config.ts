import type { CapacitorConfig } from '@capacitor/cli';

// L'app nativa apre il sito online: gli aggiornamenti arrivano senza reinstallare l'APK.
const config: CapacitorConfig = {
  appId: 'dev.isly.risultati',
  appName: 'Isly Risultati',
  webDir: 'native/www',
  backgroundColor: '#fbf8f1',
  server: { url: 'https://islyrisultati.vercel.app', errorPath: 'index.html' },
  plugins: { PushNotifications: { presentationOptions: ['alert', 'sound'] } }, // avvisi anche con l'app aperta
};
export default config;
