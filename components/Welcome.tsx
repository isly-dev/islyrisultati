import Link from 'next/link';
import { Shirt } from '@/components/Turf';
import { getT } from '@/lib/lang';

/** Primo ingresso: risultati o calcetto, alla pari. */
export async function Welcome() {
  const t = await getT();
  const tile = 'score !h-[84px] !w-[76px] !text-[56px]';
  const box = 'lift block overflow-hidden border border-line shadow-lift';
  const foot = 'flex items-center justify-between gap-3 bg-paper px-4 py-3.5';
  return (
    <>
      <h1 className="display mb-5 mt-5 text-[clamp(40px,12vw,50px)]">{t('Come vuoi')}<br />{t('giocare?')}</h1>
      <Link href="/nuovo" className={box}>
        <span aria-hidden className="flex h-[150px] items-center justify-center gap-6 bg-tint"><span className={`${tile} -rotate-[5deg]`}>2</span><span className={`${tile} rotate-[4deg]`}>1</span></span>
        <span className={foot}><span><b className="block text-xl">{t('Ai risultati')}</b><span className="text-[15px] text-muted">{t('Indovina le partite e sfida gli amici')}</span></span><span aria-hidden className="font-cond text-3xl text-accent">›</span></span>
      </Link>
      <Link href="/partitella" className={`${box} mt-4`}>
        <span aria-hidden className="turf flex h-[150px] flex-col justify-center gap-3">
          <span className="mx-auto flex w-[180px]"><Shirt look="chiari" width={44} /><Shirt look="chiari" width={44} /></span>
          <span className="mx-auto flex w-[270px]"><Shirt look="scuri" width={52} /><Shirt look="tu" width={52} /><Shirt look="scuri" width={52} /></span>
        </span>
        <span className={foot}><span><b className="block text-xl">{t('A calcetto')}</b><span className="text-[15px] text-muted">{t('Trova il campo e chi viene')}</span></span><span aria-hidden className="font-cond text-3xl text-accent">›</span></span>
      </Link>
      <p className="mt-5 text-center text-[15px]">{t('Puoi fare anche tutte e due, quando vuoi.')}</p>
    </>
  );
}
