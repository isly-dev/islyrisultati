import { getGroupData } from '@/lib/group';
import { DEFAULT_RULES, largestPowerOfTwo } from '@/lib/engine';
import { leaveGroup, removeMember, resetCompetition, startCup, startH2H, updateRules } from '@/app/actions';
import { Avatar, Header } from '@/components/ui';
import { InviteCard } from './InviteCard';

export default async function Gruppo({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getGroupData(id);
  const rules = { ...DEFAULT_RULES, ...d.group.rules };
  const upcoming = d.matchdays.filter((md) => md >= d.current && d.statusOf(md) === 'future');
  const maxCup = largestPowerOfTwo(d.members.length);
  const cupSizes = [2, 4, 8, 16, 32, 64].filter((n) => n <= maxCup);

  return (
    <main>
      <Header title="Il nostro gruppo" subtitle={`${d.members.length} partecipanti · Serie A`} back={`/g/${id}`} />

      <div className="card mb-3 bg-gradient-to-br from-accent/15 to-card text-center">
        <p className="text-xl font-extrabold">{d.group.name}</p>
        <div className="mt-3 flex justify-center -space-x-2">
          {d.members.slice(0, 6).map((m) => <Avatar key={m.userId} name={m.username} url={m.avatarUrl} size={36} ring="ring-2 ring-card" />)}
          {d.members.length > 6 && <span className="grid h-9 w-9 place-items-center rounded-full bg-card2 text-xs ring-2 ring-card">+{d.members.length - 6}</span>}
        </div>
      </div>

      <InviteCard code={d.group.invite_code} groupName={d.group.name} />

      <section className="card mb-3 p-0">
        <p className="label px-4 pt-3">Partecipanti</p>
        {d.members.map((m) => (
          <div key={m.userId} className="flex items-center gap-3 border-t border-line/60 px-4 py-2.5">
            <Avatar name={m.username} url={m.avatarUrl} size={30} />
            <span className="flex-1 truncate">{m.username}{m.userId === d.me.userId && <span className="text-muted"> (tu)</span>}</span>
            {m.role === 'admin' && <span className="chip">Admin</span>}
            {d.isAdmin && m.userId !== d.me.userId && (
              <form action={removeMember.bind(null, id, m.userId)}><button className="text-xs text-danger">Rimuovi</button></form>
            )}
          </div>
        ))}
      </section>

      <section className="card mb-3 text-sm">
        <p className="label">Regole punti</p>
        <ul className="space-y-1 text-muted">
          <li>Risultato esatto: <b className="text-white">{rules.exact}</b></li>
          <li>Differenza reti giusta: <b className="text-white">{rules.diff}</b></li>
          <li>Solo esito (1/X/2): <b className="text-white">{rules.tendency}</b></li>
          {rules.joker && <li>★ Jolly: punti ×2 su una partita a giornata</li>}
          {rules.contrarian > 0 && <li>🔥 Controcorrente: +{rules.contrarian} se indovini un esito scelto da ≤{Math.round(rules.contrarianThreshold * 100)}% del gruppo (min. 4 pronostici)</li>}
        </ul>
      </section>

      {d.isAdmin && (
        <>
          <form action={updateRules.bind(null, id)} className="card mb-3 space-y-3">
            <p className="label">Impostazioni (admin)</p>
            <input name="name" className="input" defaultValue={d.group.name} />
            <div className="grid grid-cols-3 gap-2">
              <Num name="exact" label="Esatto" v={rules.exact} />
              <Num name="diff" label="Differenza" v={rules.diff} />
              <Num name="tendency" label="Esito" v={rules.tendency} />
              <Num name="contrarian" label="Controc." v={rules.contrarian} />
              <Num name="contrarianThreshold" label="Soglia %" v={Math.round(rules.contrarianThreshold * 100)} />
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="joker" defaultChecked={rules.joker} className="h-4 w-4 accent-[#3ddc5a]" /> Jolly ×2 attivo</label>
            <button className="btn-primary w-full">Salva impostazioni</button>
          </form>

          <section className="card mb-3 space-y-3">
            <p className="label">Scontri diretti</p>
            {d.h2h ? (
              <form action={resetCompetition.bind(null, id, 'h2h')} className="flex items-center justify-between text-sm">
                <span>Attivi dalla giornata {d.group.h2h_start_matchday}</span>
                <button className="text-danger">Annulla</button>
              </form>
            ) : (
              <form action={startH2H.bind(null, id)} className="flex gap-2">
                <MdSelect list={upcoming} />
                <button className="btn-ghost whitespace-nowrap" disabled={d.members.length < 2}>Avvia</button>
              </form>
            )}
            <p className="text-xs text-muted">Calendario tutti contro tutti tra i membri attuali, ripetuto fino a fine stagione.</p>
          </section>

          <section className="card mb-3 space-y-3">
            <p className="label">Coppa del gruppo</p>
            {d.cup ? (
              <form action={resetCompetition.bind(null, id, 'cup')} className="flex items-center justify-between text-sm">
                <span>Iniziata alla giornata {d.group.cup_start_matchday}</span>
                <button className="text-danger">Annulla</button>
              </form>
            ) : cupSizes.length ? (
              <form action={startCup.bind(null, id)} className="flex gap-2">
                <MdSelect list={upcoming} />
                <select name="size" className="input" defaultValue={cupSizes[cupSizes.length - 1]}>
                  {cupSizes.map((n) => <option key={n} value={n}>{n} giocatori</option>)}
                </select>
                <button className="btn-ghost">Avvia</button>
              </form>
            ) : <p className="text-sm text-muted">Servono almeno 2 partecipanti.</p>}
            <p className="text-xs text-muted">Entrano i primi in classifica. Un turno per giornata, a parità passa la testa di serie.</p>
          </section>
        </>
      )}

      <div className="mt-6 flex gap-2">
        {d.group.owner_id !== d.me.userId && (
          <form action={leaveGroup.bind(null, id)} className="flex-1"><button className="btn-ghost w-full text-danger">Esci dal gruppo</button></form>
        )}
        <form action="/logout" method="post" className="flex-1"><button className="btn-ghost w-full">Log-out</button></form>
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

function MdSelect({ list }: { list: number[] }) {
  return (
    <select name="start" className="input" required>
      {list.map((md) => <option key={md} value={md}>Dalla giornata {md}</option>)}
    </select>
  );
}
