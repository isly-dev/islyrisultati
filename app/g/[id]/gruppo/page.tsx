import { getGroupData } from '@/lib/group';
import { createClient } from '@/lib/supabase/server';
import { CompetitionPicker, type PickComp } from '@/components/CompetitionPicker';
import { DEFAULT_RULES, largestPowerOfTwo } from '@/lib/engine';
import { deleteGroup, leaveGroup, removeMember, resetCompetition, startCup, startH2H, updateCompetitions, updateRules } from '@/app/actions';
import { Avatar, Header, Section } from '@/components/ui';
import { InviteCard } from './InviteCard';
import { getT } from '@/lib/lang';

export default async function Gruppo({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ errore?: string; ok?: string }> }) {
  const { id } = await params;
  const { errore, ok } = await searchParams;
  const t = await getT();
  const d = await getGroupData(id);
  const { data: comps } = d.isAdmin
    ? await (await createClient()).from('competitions_open').select('code, name, kind, has_upcoming').order('sort')
    : { data: [] };
  const isOwner = d.group.owner_id === d.me.userId;
  const rules = { ...DEFAULT_RULES, ...d.group.rules };
  const upcoming = d.matchdays.filter((md) => md >= d.current && d.statusOf(md) === 'future');
  const maxCup = largestPowerOfTwo(d.members.length);
  const cupSizes = [2, 4, 8, 16, 32, 64].filter((n) => n <= maxCup);

  return (
    <main>
      <Header title={t('Il nostro gruppo')} subtitle={`${t('{n} giocatori', { n: d.members.length })} · ${d.competition.name}`} back={`/g/${id}`} />

      <h2 className="display mb-3 mt-4 text-[44px]">{d.group.name}</h2>

      {errore && <p role="alert" className="my-3 border border-danger p-3 text-sm text-danger">{errore}</p>}
      {ok === 'competizioni' && <p role="status" className="my-3 border border-line p-3 text-sm">{t('Competizioni aggiornate.')}</p>}

      <InviteCard code={d.group.invite_code} groupName={d.group.name} />

      <Section right={`${d.members.length}`}>{t('Giocatori')}</Section>
      <section className="mb-3">
        {d.members.map((m) => (
          <div key={m.userId} className="flex items-center gap-3 border-b border-line py-2">
            <Avatar name={m.username} url={m.avatarUrl} size={30} />
            <span className="flex-1 truncate">{m.username}{m.userId === d.me.userId && <span className="text-muted"> {t('(tu)')}</span>}</span>
            {m.role === 'admin' && <span className="text-[13px] text-muted">{t('Admin')}</span>}
            {d.isAdmin && m.userId !== d.me.userId && (
              <form action={removeMember.bind(null, id, m.userId)}><button className="min-h-[36px] text-xs text-accent">{t('Rimuovi')}</button></form>
            )}
          </div>
        ))}
      </section>

      <Section right={d.competition.weekly ? t('A settimane') : t('A giornate')}>{t('Competizioni')}</Section>
      <p className="mb-3 text-sm">
        {d.competition.codes.map(d.competition.nameOf).join(' · ')}
        {d.competition.onlyTeamsOf && <span className="block text-muted">{t('Solo le partite delle squadre di {lega}', { lega: d.competition.nameOf(d.competition.onlyTeamsOf) })}</span>}
      </p>

      <Section>{t('Regole punti')}</Section>
      <table className="mb-3 w-full border-collapse">
        <tbody>
          {([
            [t('Risultato esatto'), String(rules.exact)],
            [t('Differenza reti giusta'), String(rules.diff)],
            [t('Solo esito 1 X 2'), String(rules.tendency)],
            ...(rules.joker ? [[t(d.competition.weekly ? 'Jolly su una partita a settimana' : 'Jolly su una partita a giornata'), '×2']] : []),
            ...(rules.contrarian > 0 ? [[t('Controcorrente, esito scelto da ≤{n}% (min. 4 pronostici)', { n: Math.round(rules.contrarianThreshold * 100) }), `+${rules.contrarian}`]] : []),
          ] as string[][]).map(([l, v]) => (
            <tr key={l}><td className="border-b border-line py-2 text-sm">{l}</td><td className="border-b border-line py-2 text-right font-cond text-xl font-bold">{v}</td></tr>
          ))}
        </tbody>
      </table>

      {d.isAdmin && (
        <>
          <form action={updateRules.bind(null, id)} className="card mb-3 space-y-3">
            <p className="label">{t('Impostazioni (admin)')}</p>
            <label className="label" htmlFor="nome-lega">{t('Nome della lega')}</label>
            <input id="nome-lega" name="name" className="input" defaultValue={d.group.name} required minLength={2} maxLength={60} />
            <div className="grid grid-cols-3 gap-2">
              <Num name="exact" label={t('Esatto')} v={rules.exact} />
              <Num name="diff" label={t('Differenza')} v={rules.diff} />
              <Num name="tendency" label={t('Esito')} v={rules.tendency} />
              <Num name="contrarian" label={t('Controc.')} v={rules.contrarian} />
              <Num name="contrarianThreshold" label={t('Soglia %')} v={Math.round(rules.contrarianThreshold * 100)} />
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="joker" defaultChecked={rules.joker} className="h-4 w-4 accent-[rgb(var(--red))]" /> {t('Jolly ×2 attivo')}</label>
            <button className="btn-primary w-full">{t('Salva impostazioni')}</button>
          </form>

          <form action={updateCompetitions.bind(null, id)} className="card mb-3 space-y-3">
            <p className="label">{t('Competizioni della lega (admin)')}</p>
            <CompetitionPicker competitions={(comps ?? []) as PickComp[]} selected={d.competition.codes} onlyTeamsOf={d.competition.onlyTeamsOf} />
            <p className="text-xs text-muted">
              {t('I pronostici già giocati restano. Per le partite ancora da giocare il Jolly va rimesso.')}
              {(d.h2h || d.cup) && ` ${t('Se la lega passa da giornate a settimane (o al contrario), scontri diretti e coppa ripartono da capo.')}`}
            </p>
            <button className="btn-ghost w-full">{t('Salva competizioni')}</button>
          </form>

          <section className="card mb-3 space-y-3">
            <p className="label">{t('Scontri diretti')}</p>
            {d.h2h ? (
              <form action={resetCompetition.bind(null, id, 'h2h')} className="flex items-center justify-between text-sm">
                <span>{t('Attivi da: {turno}', { turno: d.roundLabel(d.group.h2h_start_matchday!) })}</span>
                <button className="text-danger">{t('Annulla')}</button>
              </form>
            ) : (
              <form action={startH2H.bind(null, id)} className="flex gap-2">
                <MdSelect list={upcoming} label={(md) => t('Da: {turno}', { turno: d.roundLabel(md) })} />
                <button className="btn-ghost whitespace-nowrap" disabled={d.members.length < 2}>{t('Avvia')}</button>
              </form>
            )}
            <p className="text-xs text-muted">{t('Calendario tutti contro tutti tra i membri attuali, ripetuto fino a fine stagione.')}</p>
          </section>

          <section className="card mb-3 space-y-3">
            <p className="label">{t('Coppa del gruppo')}</p>
            {d.cup ? (
              <form action={resetCompetition.bind(null, id, 'cup')} className="flex items-center justify-between text-sm">
                <span>{t('Iniziata da: {turno}', { turno: d.roundLabel(d.group.cup_start_matchday!) })}</span>
                <button className="text-danger">{t('Annulla')}</button>
              </form>
            ) : cupSizes.length ? (
              <form action={startCup.bind(null, id)} className="flex gap-2">
                <MdSelect list={upcoming} label={(md) => t('Da: {turno}', { turno: d.roundLabel(md) })} />
                <select name="size" className="input" defaultValue={cupSizes[cupSizes.length - 1]}>
                  {cupSizes.map((n) => <option key={n} value={n}>{t('{n} giocatori', { n })}</option>)}
                </select>
                <button className="btn-ghost">{t('Avvia')}</button>
              </form>
            ) : <p className="text-sm text-muted">{t('Servono almeno 2 partecipanti.')}</p>}
            <p className="text-xs text-muted">{t(d.competition.weekly ? 'Entrano i primi in classifica. Un turno per settimana, a parità passa la testa di serie.' : 'Entrano i primi in classifica. Un turno per giornata, a parità passa la testa di serie.')}</p>
          </section>
        </>
      )}

      {isOwner && (
        <form action={deleteGroup.bind(null, id)} className="card mb-3 space-y-3 border-danger">
          <p className="label text-danger">{t('Elimina la lega')}</p>
          <p className="text-sm">{t('Spariscono per tutti pronostici, classifiche e domande bonus. Non si torna indietro.')}</p>
          <label className="label" htmlFor="conferma">{t('Scrivi ELIMINA per confermare')}</label>
          <input id="conferma" name="conferma" className="input" autoComplete="off" required />
          <button className="btn-ghost w-full text-danger">{t('Elimina per sempre')}</button>
        </form>
      )}

      <div className="mt-6 flex gap-2">
        {d.group.owner_id !== d.me.userId && (
          <form action={leaveGroup.bind(null, id)} className="flex-1"><button className="btn-ghost w-full text-danger">{t('Esci dal gruppo')}</button></form>
        )}
        <form action="/logout" method="post" className="flex-1"><button className="btn-ghost w-full">{t('Esci dall\'account')}</button></form>
      </div>
    </main>
  );
}

function Num({ name, label, v }: { name: string; label: string; v: number }) {
  return (
    <div>
      <label className="label">{label}</label>
      <input name={name} type="number" defaultValue={v} className="input px-3 py-2" />
    </div>
  );
}

function MdSelect({ list, label }: { list: number[]; label: (md: number) => string }) {
  return (
    <select name="start" className="input" required>
      {list.map((md) => <option key={md} value={md}>{label(md)}</option>)}
    </select>
  );
}
