import 'server-only';
import { createAdminClient, createClient } from '@/lib/supabase/server';

// chi controlla i campi iscritti: email separate da virgole, solo nelle variabili d'ambiente (mai nel repo)
const emails = () => (process.env.ADMIN_EMAILS ?? '').split(',').map((e) => e.trim().toLowerCase()).filter(Boolean);

/** Chi sei per la pagina /admin: la tua email, e se il server ha l'elenco degli amministratori. */
export async function whoAdmin() {
  const list = emails();
  const { data } = await (await createClient()).auth.getClaims();
  const email = (data?.claims?.email as string | undefined)?.toLowerCase() ?? null;
  return { email, admin: !!email && list.includes(email), configured: list.length > 0 };
}

export const isAdmin = async () => (await whoAdmin()).admin;

/** Gli id degli amministratori, per avvisarli. */
export async function adminIds(): Promise<string[]> {
  const list = emails();
  if (!list.length) return [];
  const { data } = await createAdminClient().rpc('admin_ids', { p_emails: list });
  return (data ?? []) as string[];
}
