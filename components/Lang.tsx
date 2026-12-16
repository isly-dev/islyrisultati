'use client';

import { createContext, useContext, type ReactNode } from 'react';
import { setLang } from '@/app/actions';
import { translator, type Lang } from '@/lib/i18n';

const Current = createContext<Lang>('it');
export const LangProvider = ({ lang, children }: { lang: Lang; children: ReactNode }) => <Current.Provider value={lang}>{children}</Current.Provider>;
export const useT = () => translator(useContext(Current));

/** Per chi non è entrato e non arriva alle Impostazioni: passa all'altra lingua. */
export function LangSwitch() {
  const other = useContext(Current) === 'it' ? 'en' : 'it';
  return (
    <form action={setLang} className="mt-4 text-center">
      <button name="lingua" value={other} lang={other} className="min-h-[44px] px-3 text-sm text-muted underline">{other === 'en' ? 'English' : 'Italiano'}</button>
    </form>
  );
}
