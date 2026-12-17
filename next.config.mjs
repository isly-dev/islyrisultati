/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  devIndicators: false, // in sviluppo il bottone di Next copriva "Home" nella barra in basso
  // le schede già viste restano pronte 5 minuti, come quelle precaricate da BottomNav;
  // salvataggi (revalidatePath) e nuovi risultati (LiveRefresh) le svuotano prima
  experimental: { staleTimes: { dynamic: 300 } },
};
