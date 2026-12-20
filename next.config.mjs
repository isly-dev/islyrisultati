/** @type {import('next').NextConfig} */
export default {
  reactStrictMode: true,
  devIndicators: false, // in sviluppo il bottone di Next copriva "Home" nella barra in basso
  // le schede già viste restano pronte 5 minuti, come Pronostici e Classifica precaricate da BottomNav;
  // salvataggi (revalidatePath) e nuovi risultati (LiveRefresh) le svuotano prima
  // foto dei campi: il telefono le rimpicciolisce, ma una png può arrivare a 2 MB
  experimental: { staleTimes: { dynamic: 300 }, serverActions: { bodySizeLimit: '3mb' } },
};
