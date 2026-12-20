'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { setMinute } from '@/components/Minute';
import { matchStamp } from '@/lib/board';
import { createClient } from '@/lib/supabase/client';

/**
 * Tiene aggiornata la pagina senza ricaricarla: quando il server salva un risultato
 * delle competizioni del gioco, e quando si torna all'app dopo un po'. Se cambia solo il minuto
 * si aggiorna quel numero: ricaricare svuota le schede già pronte e ogni tocco aspetta il server.
 */
export function LiveRefresh({ competitions }: { competitions: string[] }) {
  const router = useRouter();
  const list = competitions.join(',');
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    // più partite cambiano insieme (il sync le scrive una dopo l'altra): un solo aggiornamento
    const refresh = () => { clearTimeout(timer); timer = setTimeout(() => router.refresh(), 3000); };

    const seen = new Map<number, string>();
    const onMatch = ({ new: row }: { new: Record<string, unknown> }) => {
      const id = row.id as number, stamp = matchStamp(row);
      if (row.live_minute) setMinute(id, row.live_minute as string);
      if (seen.get(id) !== stamp) refresh(); // la prima volta non si sa cosa è cambiato: si ricarica
      seen.set(id, stamp);
    };

    const supabase = createClient();
    const channel = list ? supabase
      .channel(`partite-${list}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'matches', filter: `competition=in.(${list})` }, onMatch) : null;
    // senza la sessione la diretta entra da anonima e le partite non le arrivano
    if (channel) supabase.auth.getSession()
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
      if (channel) supabase.removeChannel(channel);
    };
  }, [list, router]);
  return null;
}
