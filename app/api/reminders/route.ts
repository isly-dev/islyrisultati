import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { dueReminders } from '@/lib/reminders';
import { fmtKickoff } from '@/lib/format';
import { bonusText, reminderText } from '@/lib/notifyText';
import { sendPush, type PushItem } from '@/lib/push';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * GET /api/reminders — da chiamare ogni ora.
 * - Email il giorno prima (24 ore) a chi ha pronostici mancanti nel turno.
 * - Notifica sul telefono 3 ore prima, sempre solo a chi ha pronostici mancanti.
 * - Notifica per le domande bonus che scadono entro 6 ore senza risposta.
 */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const auth = req.headers.get('authorization');
  if (!secret || (auth !== `Bearer ${secret}` && req.nextUrl.searchParams.get('secret') !== secret)) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
  }
  const emailOn = !!(process.env.RESEND_API_KEY && process.env.REMINDER_FROM);

  const db = createAdminClient();
  const now = Date.now();
  const appUrl = (process.env.APP_URL ?? req.nextUrl.origin).replace(/\/$/, '');

  const { data: groups } = await db.from('groups').select('id, name, competition, season');
  if (!groups?.length) return NextResponse.json({ ok: true, emails: 0, push: 0 });

  // partite dei prossimi 7 giorni per ogni competizione/stagione usata
  const keys: string[] = [...new Set<string>(groups.map((g) => `${g.competition}:${g.season}`))];
  const matchesByKey = new Map<string, any[]>();
  for (const k of keys) {
    const [competition, season] = k.split(':');
    const { data } = await db.from('matches')
      .select('id, matchday, round_name, kickoff, status, home:teams!matches_home_team_id_fkey(short_name), away:teams!matches_away_team_id_fkey(short_name)')
      .eq('competition', competition).eq('season', Number(season))
      .gt('kickoff', new Date(now).toISOString())
      .lt('kickoff', new Date(now + 7 * 86_400_000).toISOString());
    matchesByKey.set(k, data ?? []);
  }

  let emails = 0;
  const errors: string[] = [];
  const push: PushItem[] = [];

  for (const g of groups) {
    const [{ data: members }, { data: questions }] = await Promise.all([
      db.from('group_members').select('user_id, profiles(username, email_reminders)').eq('group_id', g.id),
      db.from('bonus_questions').select('id, question, points, deadline').eq('group_id', g.id)
        .gt('deadline', new Date(now).toISOString())
        .lt('deadline', new Date(now + 6 * 3600_000).toISOString()),
    ]);
    const all = (members ?? []) as any[];
    const memberIds = all.map((m) => m.user_id as string);

    // domande bonus in scadenza senza risposta
    if (questions?.length) {
      const { data: answers } = await db.from('bonus_answers').select('question_id, user_id').in('question_id', questions.map((q) => q.id));
      const answered = new Set((answers ?? []).map((a) => `${a.question_id}:${a.user_id}`));
      for (const q of questions) for (const u of memberIds) {
        if (answered.has(`${q.id}:${u}`)) continue;
        push.push({
          userId: u, kind: 'bonus', ref: q.id,
          msg: bonusText(q.question, q.points, (+new Date(q.deadline) - now) / 3600_000, g.name),
          url: `${appUrl}/g/${g.id}/bonus`,
        });
      }
    }

    const matches = matchesByKey.get(`${g.competition}:${g.season}`) ?? [];
    if (!matches.length) continue;
    const { data: preds } = await db.from('predictions').select('user_id, match_id').eq('group_id', g.id).in('match_id', matches.map((m) => m.id));
    const labelOf = (md: number) => matches.find((m) => m.matchday === md && m.round_name)?.round_name ?? `Giornata ${md}`;

    // notifica sul telefono 3 ore prima (la deduplica la fa sendPush)
    for (const d of dueReminders({ now, matches, memberIds, predictions: preds ?? [], alreadySent: new Set(), hours: 3 })) {
      push.push({
        userId: d.userId, kind: 'reminders', ref: `${g.id}:${d.matchday}`,
        msg: reminderText(d.missing.length, labelOf(d.matchday), (+new Date(d.deadline) - now) / 60_000, g.name),
        url: `${appUrl}/g/${g.id}/pronostici?g=${d.matchday}`,
      });
    }

    // email il giorno prima
    if (!emailOn) continue;
    const wanting = all.filter((m) => m.profiles?.email_reminders !== false);
    const { data: log } = await db.from('reminder_log').select('user_id, matchday').eq('group_id', g.id);
    const due = dueReminders({
      now, matches, memberIds: wanting.map((m) => m.user_id), predictions: preds ?? [],
      alreadySent: new Set((log ?? []).map((l) => `${l.user_id}:${l.matchday}`)),
    });
    for (const d of due) {
      const { data: u } = await db.auth.admin.getUserById(d.userId);
      const email = u?.user?.email;
      if (!email) continue;
      const name = wanting.find((m) => m.user_id === d.userId)?.profiles?.username ?? '';
      const ms = matches.filter((m) => d.missing.includes(m.id));
      const round = labelOf(d.matchday);
      const link = `${appUrl}/g/${g.id}/pronostici?g=${d.matchday}`;
      const rows = ms.map((m) => `<tr><td style="padding:6px 0;border-bottom:1px solid #d9d2c3">${esc(m.home?.short_name ?? '?')} – ${esc(m.away?.short_name ?? '?')}</td><td style="padding:6px 0;border-bottom:1px solid #d9d2c3;text-align:right;color:#6d675c">${esc(fmtKickoff(m.kickoff))}</td></tr>`).join('');
      const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#fbf8f1;color:#141414;padding:24px;border:1px solid #d9d2c3">
<p style="margin:0;font-size:22px;font-weight:800;text-transform:uppercase">Isly <span style="color:#c8231b">Risultati</span></p>
<p>Ciao ${esc(name)}, nel gioco <b>${esc(g.name)}</b> ti mancano ${ms.length} pronostic${ms.length === 1 ? 'o' : 'i'} per <b>${esc(round)}</b>. La prima partita inizia ${esc(fmtKickoff(d.deadline))}.</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>
<p style="margin:24px 0"><a href="${link}" style="background:#141414;color:#fbf8f1;padding:12px 20px;text-decoration:none;font-weight:700;text-transform:uppercase">Inserisci i pronostici</a></p>
<p style="font-size:12px;color:#6d675c">Non vuoi più questi promemoria? Disattivali dalla pagina iniziale dell'app: ${esc(appUrl)}</p></div>`;

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.REMINDER_FROM, to: email, subject: `Mancano ${ms.length} pronostici · ${round} · ${g.name}`, html }),
      });
      if (!res.ok) { errors.push(`email ${g.id}/${d.userId}: ${res.status}`); continue; }
      await db.from('reminder_log').insert({ group_id: g.id, user_id: d.userId, matchday: d.matchday });
      emails++;
    }
  }

  let pushed = 0;
  try { pushed = (await sendPush(push)).sent; } catch (e) { errors.push(`push: ${String(e)}`); }
  return NextResponse.json({ ok: errors.length === 0, emails, push: pushed, errors, emailEnabled: emailOn });
}
