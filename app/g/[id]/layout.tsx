import { BottomNav } from '@/components/BottomNav';
import { LiveRefresh } from '@/components/LiveRefresh';
import { getGroupData } from '@/lib/group';

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  // la stessa lettura della pagina (cache di React). Errori e lega mancante li mostra la pagina, che li ritrova uguali.
  const d = await getGroupData(id).catch(() => null);
  return (
    <>
      {children}
      {d && <LiveRefresh competitions={d.competition.codes} />}
      <BottomNav groupId={id} stamp={Date.now()} />
    </>
  );
}
