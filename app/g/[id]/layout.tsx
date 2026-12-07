import { BottomNav } from '@/components/BottomNav';

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <>
      {children}
      <BottomNav groupId={id} />
    </>
  );
}
