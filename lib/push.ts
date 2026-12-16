import 'server-only';
import webpush from 'web-push';
import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getMessaging } from 'firebase-admin/messaging';
import { createAdminClient } from '@/lib/supabase/server';
import type { Msg } from '@/lib/notifyText';
import { translator, type T } from '@/lib/i18n';

/** Categoria = chiave delle preferenze dell'utente. */
export type PushKind = 'reminders' | 'results' | 'round' | 'bonus' | 'booking';
export type PushItem = { userId: string; kind: PushKind; ref: string; msg: (t: T) => Msg; url: string };

let ready: boolean | null = null;
function setup() {
  if (ready != null) return ready;
  const pub = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  ready = !!(pub && priv);
  if (ready) webpush.setVapidDetails(process.env.VAPID_SUBJECT ?? 'mailto:noreply@isly.dev', pub!, priv!);
  return ready;
}

/** App native: Firebase. Spento finché non c'è la chiave dell'account di servizio. */
function fcm() {
  const key = process.env.FIREBASE_SERVICE_ACCOUNT;
  if (!key) return null;
  return getMessaging(getApps()[0] ?? initializeApp({ credential: cert(JSON.parse(key)) }));
}

type Sub = { endpoint: string; user_id: string; p256dh: string | null; auth: string | null; platform: 'web' | 'android' | 'ios' };

/**
 * Manda le notifiche rispettando le preferenze di ognuno.
 * Ogni (utente, categoria, ref) parte una sola volta: il registro viene scritto prima dell'invio.
 */
export async function sendPush(items: PushItem[]) {
  const web = setup(), native = fcm();
  if ((!web && !native) || !items.length) return { sent: 0 };
  const db = createAdminClient();
  const userIds = [...new Set(items.map((i) => i.userId))];

  const [{ data: subs }, { data: profiles }] = await Promise.all([
    db.from('push_subscriptions').select('endpoint, user_id, p256dh, auth, platform').in('user_id', userIds),
    db.from('profiles').select('id, push_prefs').in('id', userIds),
  ]);
  const prefs = new Map((profiles ?? []).map((p) => [p.id as string, (p.push_prefs ?? {}) as Record<string, unknown>]));
  const subsBy = new Map<string, Sub[]>();
  // solo i canali configurati, o il registro segnerebbe come inviato un messaggio mai partito
  for (const s of ((subs ?? []) as Sub[]).filter((s) => (s.platform === 'web' ? web : native))) subsBy.set(s.user_id, [...(subsBy.get(s.user_id) ?? []), s]);

  const wanted = items.filter((i) => subsBy.has(i.userId) && prefs.get(i.userId)?.[i.kind] !== false);
  if (!wanted.length) return { sent: 0 };

  // deduplica atomica: tornano solo le righe davvero nuove
  const { data: fresh, error } = await db.from('notification_log')
    .upsert(wanted.map((i) => ({ user_id: i.userId, kind: i.kind, ref: i.ref })), { onConflict: 'user_id,kind,ref', ignoreDuplicates: true })
    .select('user_id, kind, ref');
  if (error) throw error;
  const isFresh = new Set((fresh ?? []).map((r) => `${r.user_id}|${r.kind}|${r.ref}`));

  let sent = 0;
  const dead: string[] = [];
  await Promise.all(wanted.filter((i) => isFresh.has(`${i.userId}|${i.kind}|${i.ref}`)).flatMap((i) =>
    subsBy.get(i.userId)!.map(async (s) => {
      try {
        const msg = i.msg(translator(prefs.get(i.userId)?.lang)); // la lingua si salva insieme alle preferenze
        const tag = `${i.kind}:${i.ref}`;
        if (s.platform === 'web') {
          await webpush.sendNotification(
            { endpoint: s.endpoint, keys: { p256dh: s.p256dh!, auth: s.auth! } },
            JSON.stringify({ ...msg, url: i.url, tag }),
            { TTL: 6 * 3600 },
          );
        } else {
          await native!.send({
            token: s.endpoint, notification: msg, data: { url: i.url },
            android: { priority: 'high', ttl: 6 * 3600_000, notification: { tag, channelId: 'partite' } },
          });
        }
        sent++;
      } catch (e: any) {
        // iscrizione scaduta o revocata dal telefono
        if (e?.statusCode === 404 || e?.statusCode === 410 || e?.code === 'messaging/registration-token-not-registered') dead.push(s.endpoint);
      }
    })));
  if (dead.length) await db.from('push_subscriptions').delete().in('endpoint', dead);
  return { sent };
}
