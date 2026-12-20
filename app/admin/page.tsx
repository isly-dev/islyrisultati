import { Header } from '@/components/ui';
import { PitchInfo } from '@/components/PitchInfo';
import { whoAdmin } from '@/lib/admin';
import { telHref } from '@/lib/booking';
import { waitingPitches } from '@/lib/bookingServer';
import { euro, fmtKickoff } from '@/lib/format';
import { getT, pageTitle } from '@/lib/lang';
import { Review } from './Review';

export const generateMetadata = pageTitle('Campi da controllare');

/** Solo per gli amministratori (ADMIN_EMAILS): i campi iscritti che aspettano il sì. */
export default async function Admin() {
  const [t, me] = await Promise.all([getT(), whoAdmin()]);
  if (!me.admin) return (
    <main>
      <Header title={t('Campi da controllare')} back="/" />
      <p className="mt-4">{t('Questa pagina è solo per chi amministra Isly Calcio.')}</p>
      {/* la tua email la vedi solo tu: serve a capire perché non entri */}
      <p className="mt-2 text-[15px] text-muted">{me.email ? t('Sei entrato come {email}.', { email: me.email }) : t('Non abbiamo la tua email.')} {!me.configured && t('Nessun amministratore impostato sul server.')}</p>
    </main>
  );
  const list = await waitingPitches();
  return (
    <main>
      <Header title={t('Campi da controllare')} back="/" />
      {!list.length && <p className="mt-4 text-muted">{t('Nessun campo da controllare.')}</p>}
      {list.map((p) => (
        <article key={p.id} className="card my-4">
          <h2 className="text-lg font-semibold">{p.name}</h2>
          <p className="mb-2 text-sm text-muted">{[p.address, p.city].filter(Boolean).join(', ')} · {fmtKickoff(p.created_at, t.lang)}</p>
          <PitchInfo photos={p.photos} features={p.features} description={p.description} />
          <ul className="mb-2 text-[15px]">{p.courts.map((c, i) => <li key={i}>{c.name}: {t('{n} contro {n}', { n: c.size / 2 })}, {euro(c.price, t.lang)}</li>)}</ul>
          <p className="text-[15px]">{p.managers.map((m) => [m.name, m.email].filter(Boolean).join(', ')).join('; ')}</p>
          <div className="mt-2 flex flex-wrap gap-x-4 text-[15px] font-semibold">
            {p.phone && <a href={telHref(p.phone)} className="text-accent underline">{p.phone}</a>}
            {p.lat != null && <a href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lng}#map=18/${p.lat}/${p.lng}`} target="_blank" rel="noreferrer" className="text-accent underline">{t('Vedi sulla mappa')}</a>}
          </div>
          <Review pitch={p.id} />
        </article>
      ))}
    </main>
  );
}
