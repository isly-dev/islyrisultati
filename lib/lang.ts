import 'server-only';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { langOf, translator, type Key } from '@/lib/i18n';

/** Le traduzioni per chi sta guardando. Nei componenti del telefono c'è useT (components/Lang.tsx). */
export const getT = cache(async () => translator(langOf((await cookies()).get('lingua')?.value, (await headers()).get('accept-language'))));

/** Titolo della pagina: `export const generateMetadata = pageTitle('Partite')`. */
export const pageTitle = (title: Key, more: object = {}) => async () => ({ title: (await getT())(title), ...more });
