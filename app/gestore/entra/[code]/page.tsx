import { createAdminClient } from '@/lib/supabase/server';
import { enterPitch } from '../../actions';
import { Submit } from '@/app/partitella/nuova/Submit';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Gestisci il tuo campo', { robots: { index: false } });

export default async function EnterPitch({ params, searchParams }: { params: Promise<{ code: string }>; searchParams: Promise<{ errore?: string }> }) {
  const t = await getT();
  const [{ code }, { errore }] = await Promise.all([params, searchParams]);
  const { data: name } = /^[0-9a-f]{32}$/.test(code) ? await createAdminClient().rpc('manager_invite', { p_code: code }) : { data: null };
  return (
    <main className="pt-10">
      {name ? (
        <>
          <h1 className="display mb-4 text-[clamp(38px,11vw,48px)]">{t('Il calendario di {nome}', { nome: name })}</h1>
          <p className="mb-6 text-[17px]">{t('I ragazzi vedono gli orari liberi e prenotano. Tu confermi dal telefono e segni qui anche chi chiama.')}</p>
          <form action={enterPitch.bind(null, code)}><Submit>{t('Gestisco io questo campo')}</Submit></form>
        </>
      ) : <p className="text-[17px]">{t('Questo invito non è più valido. Chiedine uno nuovo a chi te l\'ha mandato.')}</p>}
      {errore && <p role="alert" className="mt-4 font-semibold text-danger">{errore}</p>}
    </main>
  );
}
