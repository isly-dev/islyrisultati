import { getGroupData } from '@/lib/group';
import { answerBonus, createBonusQuestion, deleteBonusQuestion, setBonusCorrect } from '@/app/actions';
import { fmtKickoff } from '@/lib/format';
import { normAnswer } from '@/lib/engine';
import { Avatar, Header } from '@/components/ui';

export default async function Bonus({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const d = await getGroupData(id);
  const now = new Date();

  return (
    <main>
      <Header title="Domande bonus" subtitle="Pronostici sulla stagione" back={`/g/${id}`} />

      <div className="space-y-3">
        {d.bonusQuestions.map((q) => {
          const open = new Date(q.deadline) > now;
          const mine = d.bonusAnswers.find((a) => a.question_id === q.id && a.user_id === d.me.userId);
          const all = d.bonusAnswers.filter((a) => a.question_id === q.id);
          const accepted = (q.correct_answer ?? '').split('|').map(normAnswer);
          return (
            <div key={q.id} className="card space-y-3">
              <div className="flex items-start gap-2">
                <p className="flex-1 font-bold">{q.question}</p>
                <span className="rounded-lg bg-accent/15 px-2 py-0.5 text-xs font-bold text-accent">+{q.points}</span>
              </div>
              <p className="text-xs text-muted">{open ? `Risposte entro ${fmtKickoff(q.deadline)}` : 'Risposte chiuse'}{q.correct_answer && ` · Soluzione: ${q.correct_answer.split('|')[0]}`}</p>

              {open ? (
                <form action={answerBonus.bind(null, id, q.id)} className="flex gap-2">
                  <input name="answer" className="input" defaultValue={mine?.answer} placeholder="La tua risposta" maxLength={80} required />
                  <button className="btn-primary">{mine ? 'Cambia' : 'Invia'}</button>
                </form>
              ) : (
                <div className="space-y-1">
                  {all.map((a) => {
                    const m = d.memberById.get(a.user_id);
                    const ok = q.correct_answer && accepted.includes(normAnswer(a.answer));
                    return (
                      <div key={a.user_id} className="flex items-center gap-2 text-sm">
                        <Avatar name={m?.username ?? '?'} size={22} />
                        <span className="flex-1 truncate text-muted">{m?.username}</span>
                        <span className={ok ? 'font-bold text-accent' : ''}>{a.answer}{ok && ' ✓'}</span>
                      </div>
                    );
                  })}
                  {!all.length && <p className="text-sm text-muted">Nessuna risposta.</p>}
                </div>
              )}

              {d.isAdmin && (
                <div className="flex gap-2 border-t border-line pt-3">
                  <form action={setBonusCorrect.bind(null, id, q.id)} className="flex flex-1 gap-2">
                    <input name="correct" className="input py-2 text-sm" defaultValue={q.correct_answer ?? ''} placeholder="Soluzione (alternative con |)" />
                    <button className="btn-ghost py-2 text-sm">OK</button>
                  </form>
                  <form action={deleteBonusQuestion.bind(null, id, q.id)}>
                    <button className="btn-ghost py-2 text-sm text-danger" aria-label="Elimina">✕</button>
                  </form>
                </div>
              )}
            </div>
          );
        })}
        {!d.bonusQuestions.length && <p className="card text-center text-sm text-muted">Nessuna domanda bonus per ora.</p>}
      </div>

      {d.isAdmin && (
        <form action={createBonusQuestion.bind(null, id)} className="card mt-5 space-y-3">
          <p className="label">Nuova domanda (admin)</p>
          <input name="question" className="input" placeholder="Chi vince lo scudetto?" required />
          <div className="grid grid-cols-2 gap-2">
            <div><label className="label">Punti</label><input name="points" type="number" min={1} max={50} defaultValue={10} className="input" /></div>
            <div><label className="label">Scadenza</label><input name="deadline" type="datetime-local" className="input" required /></div>
          </div>
          <button className="btn-primary w-full">Aggiungi domanda</button>
        </form>
      )}
    </main>
  );
}
