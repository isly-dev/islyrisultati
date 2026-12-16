import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { getT } from '@/lib/lang';

export default async function JoinPage({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const supabase = await createClient();
  const { data, error } = await supabase.rpc('join_group', { code });
  if (error) redirect(`/?errore=${encodeURIComponent((await getT())('Invito non valido'))}`);
  redirect(`/g/${data}`);
}
