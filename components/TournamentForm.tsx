'use client';

import { useT } from '@/components/Lang';
import { saveTournament } from '@/app/gestore/actions';
import { useForm } from '@/app/gestore/impostazioni/forms';
import type { Tournament } from '@/lib/tournament';

/** Nuovo torneo (senza tournament) o modifica. Si paga al campo: la quota è solo un'informazione. */
export function TournamentForm({ pitch, tournament: x, today }: { pitch: string; tournament?: Tournament; today: string }) {
  const t = useT();
  const { pending, onSubmit, note } = useForm((f) => saveTournament(pitch, x?.id ?? null, f));
  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div><label className="label" htmlFor="t-nome">{t('Nome del torneo')}</label><input id="t-nome" name="nome" className="input" minLength={3} maxLength={60} required defaultValue={x?.name} placeholder={t('Per esempio Coppa d\'estate')} /></div>
      <div className="grid grid-cols-3 gap-2.5">
        <div><label className="label" htmlFor="t-inizio">{t('Inizia')}</label><input id="t-inizio" name="inizio" type="date" min={x ? undefined : today} className="input !px-2" required defaultValue={x?.starts_on} /></div>
        <div><label className="label" htmlFor="t-fine">{t('Finisce')}</label><input id="t-fine" name="fine" type="date" className="input !px-2" defaultValue={x?.ends_on} /></div>
        <div><label className="label" htmlFor="t-iscr">{t('Iscrizioni fino al')}</label><input id="t-iscr" name="iscrizioni" type="date" className="input !px-2" defaultValue={x?.signup_until} /></div>
      </div>
      <div className="grid grid-cols-3 gap-2.5">
        <div><label className="label" htmlFor="t-gioc">{t('Squadre da')}</label>
          <select id="t-gioc" name="giocatori" className="input !px-2" defaultValue={x?.team_size ?? 5}>{[5, 6, 7, 8, 11].map((n) => <option key={n} value={n}>{t('{n} giocatori', { n })}</option>)}</select></div>
        <div><label className="label" htmlFor="t-sq">{t('Quante squadre')}</label><input id="t-sq" name="squadre" type="number" inputMode="numeric" min={2} max={64} className="input" required defaultValue={x?.max_teams ?? 8} /></div>
        <div><label className="label" htmlFor="t-quota">{t('Quota, €')}</label><input id="t-quota" name="quota" type="number" inputMode="numeric" min={0} max={2000} className="input" defaultValue={x?.fee ?? 0} /></div>
      </div>
      <div><label className="label" htmlFor="t-premi">{t('Premi')} <span className="font-normal normal-case text-muted">{t('(se vuoi)')}</span></label><input id="t-premi" name="premi" className="input" maxLength={120} defaultValue={x?.prize ?? ''} /></div>
      <div><label className="label" htmlFor="t-desc">{t('Regole e informazioni')} <span className="font-normal normal-case text-muted">{t('(se vuoi)')}</span></label>
        <textarea id="t-desc" name="descrizione" rows={4} maxLength={600} className="input !h-auto py-3" defaultValue={x?.description ?? ''} placeholder={t('Formula, orari delle partite, cosa portare.')} /></div>
      <p className="text-sm text-muted">{t('La quota si paga al campo: l\'app non prende soldi.')}</p>
      <div className="flex gap-2.5">
        {x && !x.cancelled && <button name="annulla" value="1" disabled={pending} className="btn-ghost flex-1 !text-danger">{t('Annulla il torneo')}</button>}
        <button disabled={pending} className="btn-primary flex-1">{pending ? t('Un attimo…') : x ? t('Salva') : t('Crea il torneo')}</button>
      </div>
      {note}
    </form>
  );
}
