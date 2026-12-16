import { Header } from '@/components/ui';
import { getPitches, viewer } from '@/lib/pickupServer';
import { cleanName } from '@/lib/pickup';
import { romeDate } from '@/lib/format';
import { createPickup } from '../actions';
import { PlaceFields } from './PlaceFields';
import { Submit } from './Submit';
import { getT, pageTitle } from '@/lib/lang';

export const generateMetadata = pageTitle('Nuova partita');

export default async function NewPickup({ searchParams }: { searchParams: Promise<{ errore?: string; campo?: string }> }) {
  const { errore, campo } = await searchParams;
  const t = await getT();
  const [pitches, who] = await Promise.all([getPitches(), viewer()]);
  return (
    <main>
      <Header title={t('Nuova partita')} back="/partitella" />
      <form action={createPickup} className="space-y-5 pt-2">
        {errore && <p role="alert" className="text-sm font-semibold text-danger">{errore}</p>}
        <div className="grid grid-cols-2 gap-3">
          <div><label className="label" htmlFor="giorno">{t('Giorno')}</label><input id="giorno" name="giorno" type="date" className="input" min={romeDate()} defaultValue={romeDate(1)} required /></div>
          <div><label className="label" htmlFor="ora">{t('Ora')}</label><input id="ora" name="ora" type="time" className="input" defaultValue="20:30" required /></div>
        </div>
        <fieldset>
          <legend className="label">{t('In quanti per squadra')}</legend>
          <div className="grid grid-cols-4 gap-2">
            {[5, 7, 8, 11].map((n) => (
              <label key={n} className="chip grid min-h-[52px] cursor-pointer place-items-center text-xl has-[:checked]:border-accent has-[:checked]:bg-accent has-[:checked]:text-[rgb(var(--on))] has-[:focus-visible]:outline has-[:focus-visible]:outline-2">
                <input type="radio" name="giocatori" value={n * 2} defaultChecked={n === 5} className="sr-only" />{n}
              </label>
            ))}
          </div>
        </fieldset>
        <PlaceFields pitches={pitches} initial={pitches.some((p) => p.id === campo) ? campo! : ''} />
        <div><label className="label" htmlFor="nome">{t('Il tuo nome')}</label><input id="nome" name="nome" className="input" maxLength={20} defaultValue={cleanName(who.username)} autoComplete="given-name" required /></div>
        <Submit>{t('Crea e invita')}</Submit>
      </form>
    </main>
  );
}
