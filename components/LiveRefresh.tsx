'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';

/**
 * Tiene aggiornata la pagina senza ricaricarla: quando il server salva un risultato
 * delle competizioni del gioco, e quando si torna all'app dopo un po'.
 */
export function LiveRefresh({ competitions }: { competitions: string[] }) {
  const router = useRouter();
  const list = competitions.join(',');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // più partite cambiano insieme: un solo aggiornamento
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 800); };

    const supabase = createClient();
    const channel = supabase
      .channel(`partite-${list}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `competition=in.(${list})` }, refresh);
    // senza la sessione la diretta entra da anonima e le partite non le arrivano
    supabase.auth.getSession()
      .then(({ data }) => supabase.realtime.setAuth(data.session?.access_token ?? null))
      .then(() => channel.subscribe());

    let hiddenAt = 0;
    const onVisible = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (Date.now() - hiddenAt > 30_000) refresh();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', onVisible);
      supabase.removeChannel(channel);
    };
  }, [list, router]);
  return null;
}
