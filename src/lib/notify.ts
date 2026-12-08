"use client";
import { LocalNotifications } from "@capacitor/local-notifications";
import { kvGet, kvSet } from "./kv";
import type { WeeklyPlan } from "./types";
import { addDays } from "./utils";

const KEY = "plan_notify";
export const LEAD_MINUTES = 30;

export const loadNotifyPref = async () => (await kvGet(KEY)) === "1";
export const saveNotifyPref = (on: boolean) => kvSet(KEY, on ? "1" : "0");

/** ID estable por fecha (YYYYMMDD): reprogramar el mismo día sustituye la notificación anterior. */
export const notifId = (isoDate: string) => Number(isoDate.replaceAll("-", ""));

export async function ensureNotifyPermission(): Promise<boolean> {
  try {
    let p = await LocalNotifications.checkPermissions();
    if (p.display === "prompt" || p.display === "prompt-with-rationale") p = await LocalNotifications.requestPermissions();
    return p.display === "granted";
  } catch { return false; }
}

function whenFor(isoDate: string, hhmm: string): Date | null {
  const m = hhmm?.match(/^(\d{1,2}):(\d{2})/);
  if (!m) return null;
  const [y, mo, d] = isoDate.split("-").map(Number);
  return new Date(y, mo - 1, d, +m[1], +m[2] - LEAD_MINUTES, 0);
}

/** Programa una notificación local 30 min antes de la franja de cada publicación de la semana. Devuelve cuántas quedaron programadas. */
export async function syncPlanNotifications(week: string, plans: WeeklyPlan[]): Promise<number> {
  const ids = Array.from({ length: 7 }, (_, i) => notifId(addDays(week, i)));
  try { await LocalNotifications.cancel({ notifications: ids.map((id) => ({ id })) }); } catch { /* nada pendiente */ }
  const now = Date.now();
  const list = plans
    .filter((p) => p.best_time && (p.topic || p.format))
    .map((p) => {
      const date = addDays(week, p.day_of_week);
      const at = whenFor(date, p.best_time!);
      return at && at.getTime() > now ? { id: notifId(date), title: `📅 Publicas en ${LEAD_MINUTES} min (${p.best_time})`, body: `${p.format ?? "Post"}: ${p.topic ?? "contenido planificado"}`, schedule: { at, allowWhileIdle: true } } : null;
    })
    .filter((x): x is NonNullable<typeof x> => !!x);
  if (list.length) await LocalNotifications.schedule({ notifications: list });
  return list.length;
}

export async function cancelAllPlanNotifications() {
  try {
    const { notifications } = await LocalNotifications.getPending();
    if (notifications.length) await LocalNotifications.cancel({ notifications });
  } catch { /* */ }
}
