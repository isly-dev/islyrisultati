import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/server';
import { dueReminders } from '@/lib/reminders';
import { fmtKickoff } from '@/lib/format';
import { bonusText, reminderText } from '@/lib/notifyText';
import { sendPush, type PushItem } from '@/lib/push';
import { translator, type T } from '@/lib/i18n';
import { roundText } from '@/lib/weeks';
import { loadGroupMatches } from '@/lib/groupMatches';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/**
 * GET /api/reminders — da chiamare ogni ora.
 * - Email il giorno prima (24 ore) a chi ha pronostici mancanti nel turno.
 * - Notifica sul telefono 3 ore prima, sempre solo a chi ha pronostici mancanti.
 * - Notifica per le domande bonus che scadono entro 6 ore senza risposta.
 * - Tornei: notifica ai capitani nelle 3 ore prima della partita.
 * - Partitelle: un'ora dopo l'inizio, a chi era in campo, si aprono i voti.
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

  let emails = 0;
  const errors: string[] = [];
  const push: PushItem[] = [];

  // tornei: ai capitani, nelle 3 ore prima della partita (una volta sola: la deduplica la fa sendPush)
  const { data: soon, error: soonError } = await db.from('tournament_matches')
    .select('id, tournament_id, starts_at, home_team:tournament_teams!tournament_matches_home_fkey(name, captain), away_team:tournament_teams!tournament_matches_away_fkey(name, captain), tournaments!inner(name, cancelled)')
    .gt('starts_at', new Date(now).toISOString()).lt('starts_at', new Date(now + 3 * 3600_000).toISOString())
    .is('home_goals', null).eq('tournaments.cancelled', false);
  if (soonError) errors.push(`tornei: ${soonError.message}`);
  for (const m of (soon ?? []) as any[]) {
    if (!m.home_team || !m.away_team) continue;
    for (const team of [m.home_team, m.away_team]) push.push({
      userId: team.captain, kind: 'reminders', ref: `torneo:${m.id}:${m.starts_at}`,
      msg: (t) => ({ title: t('Tra poco giochi'), body: `${m.tournaments.name}: ${m.home_team.name} – ${m.away_team.name}, ${fmtKickoff(m.starts_at, t.lang)}` }),
      url: `${appUrl}/tornei/${m.tournament_id}`,
    });
  }

  // partitelle: un'ora dopo l'inizio si aprono i voti; lo sa chi era in campo e ha l'account
  const { data: played, error: playedError } = await db.from('pickups')
    .select('id, code, size, place, pitches(name), pickup_players(user_id, going, answered_at)')
    .eq('cancelled', false).gt('kickoff', new Date(now - 3 * 3600_000).toISOString()).lte('kickoff', new Date(now - 3600_000).toISOString())
    .order('answered_at', { referencedTable: 'pickup_players' });
  if (playedError) errors.push(`voti: ${playedError.message}`);
  for (const g of (played ?? []) as any[]) {
    const field = (g.pickup_players as { user_id: string | null; going: boolean }[]).filter((x) => x.going).slice(0, g.size);
    for (const x of field) if (x.user_id) push.push({
      userId: x.user_id, kind: 'reminders', ref: `voti:${g.id}`, url: `${appUrl}/p/${g.code}`,
      msg: (t) => ({ title: t('Dai i voti ai compagni'), body: t('Com\'è andata? {posto}: dai un voto a chi ha giocato.', { posto: g.pitches?.name ?? g.place ?? t('Calcetto') }) }),
    });
  }

  const { data: groups } = await db.from('groups').select('id, name, competitions, season, weekly, only_teams_of');

  for (const g of groups ?? []) {
    const [{ data: members }, { data: questions }] = await Promise.all([
      db.from('group_members').select('user_id, profiles(username, email_reminders, push_prefs)').eq('group_id', g.id),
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
          msg: (t) => bonusText(q.question, q.points, (+new Date(q.deadline) - now) / 3600_000, g.name, t),
          url: `${appUrl}/g/${g.id}/bonus`,
        });
      }
    }

    // partite della lega nei prossimi 7 giorni, con i turni della lega (giornate o settimane)
    const matches = (await loadGroupMatches<any>(db, g as any))
      .filter((m) => +new Date(m.kickoff) > now && +new Date(m.kickoff) < now + 7 * 86_400_000);
    if (!matches.length) continue;
    const { data: preds } = await db.from('predictions').select('user_id, match_id').eq('group_id', g.id).in('match_id', matches.map((m) => m.id));
    const labelOf = (md: number, t: T) => roundText(matches.find((m) => m.matchday === md && m.round_name)?.round_name, md, t);

    // notifica sul telefono 3 ore prima (la deduplica la fa sendPush)
    for (const d of dueReminders({ now, matches, memberIds, predictions: preds ?? [], alreadySent: new Set(), hours: 3 })) {
      push.push({
        userId: d.userId, kind: 'reminders', ref: `${g.id}:${d.matchday}`,
        msg: (t) => reminderText(d.missing.length, labelOf(d.matchday, t), (+new Date(d.deadline) - now) / 60_000, g.name, t),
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
      const profile = wanting.find((m) => m.user_id === d.userId)?.profiles;
      const t = translator(profile?.push_prefs?.lang);
      const ms = matches.filter((m) => d.missing.includes(m.id));
      const round = labelOf(d.matchday, t);
      const link = `${appUrl}/g/${g.id}/pronostici?g=${d.matchday}`;
      const rows = ms.map((m) => `<tr><td style="padding:6px 0;border-bottom:1px solid #d9d2c3">${esc(m.home?.short_name ?? '?')} – ${esc(m.away?.short_name ?? '?')}</td><td style="padding:6px 0;border-bottom:1px solid #d9d2c3;text-align:right;color:#6d675c">${esc(fmtKickoff(m.kickoff, t.lang))}</td></tr>`).join('');
      const html = `<div style="font-family:Arial,sans-serif;max-width:480px;margin:auto;background:#fbf8f1;color:#141414;padding:24px;border:1px solid #d9d2c3">
<p style="margin:0;font-size:22px;font-weight:800;text-transform:uppercase">Isly <span style="color:#c8231b">Calcio</span></p>
<p>${t(ms.length === 1 ? 'Ciao {nome}, nel gioco {gioco} ti manca 1 pronostico per {turno}. La prima partita inizia {quando}.' : 'Ciao {nome}, nel gioco {gioco} ti mancano {n} pronostici per {turno}. La prima partita inizia {quando}.', {
        n: ms.length, nome: esc(profile?.username ?? ''), gioco: `<b>${esc(g.name)}</b>`, turno: `<b>${esc(round)}</b>`, quando: esc(fmtKickoff(d.deadline, t.lang)),
      })}</p>
<table style="width:100%;border-collapse:collapse;font-size:14px">${rows}</table>
<p style="margin:24px 0"><a href="${link}" style="background:#141414;color:#fbf8f1;padding:12px 20px;text-decoration:none;font-weight:700;text-transform:uppercase">${t('Inserisci i pronostici')}</a></p>
<p style="font-size:12px;color:#6d675c">${t('Non vuoi più questi promemoria? Disattivali nelle Impostazioni dell\'app: {link}', { link: esc(appUrl) })}</p></div>`;

      const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { Authorization: `Bearer ${process.env.RESEND_API_KEY}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: process.env.REMINDER_FROM, to: email, subject: `${t(ms.length === 1 ? 'Ti manca 1 pronostico' : 'Ti mancano {n} pronostici', { n: ms.length })} · ${round} · ${g.name}`, html }),
      });
      if (!res.ok) { errors.push(`email ${g.id}/${d.userId}: ${res.status}`); continue; }
      await db.from('reminder_log').insert({ group_id: g.id, user_id: d.userId, matchday: d.matchday });
      emails++;
    }
  }

  let pushed = 0;
  try { pushed = (await sendPush(push)).sent; } catch (e) { errors.push(`push: ${String(e)}`); }
  return NextResponse.json({ ok: errors.length === 0, emails, push: pushed, tournament: soon?.length ?? 0, votes: played?.length ?? 0, errors, emailEnabled: emailOn });
}
