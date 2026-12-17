import { BottomNav } from '@/components/BottomNav';
import { LiveRefresh } from '@/components/LiveRefresh';
import { createClient } from '@/lib/supabase/server';

export default async function GroupLayout({ children, params }: { children: React.ReactNode; params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { data: group } = await (await createClient()).from('groups').select('competitions').eq('id', id).maybeSingle();
  return (
    <>
      {children}
      {group && <LiveRefresh competitions={group.competitions as string[]} />}
      <BottomNav groupId={id} stamp={Date.now()} />
    </>
  );
}
