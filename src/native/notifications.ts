import { Capacitor } from '@capacitor/core';
import { LocalNotifications, type LocalNotificationSchema } from '@capacitor/local-notifications';
import type { ReminderSettings, Supplement } from '../domain/types';
import { t } from '../i18n';

export const DEFAULT_REMINDERS: ReminderSettings = {
  waterEnabled: false,
  waterIntervalHours: 2,
  waterStartHour: 8,
  waterEndHour: 20,
};

export function isNativeApp(): boolean {
  return Capacitor.isNativePlatform();
}

export async function requestNotificationPermission(): Promise<boolean> {
  if (isNativeApp()) {
    const cur = await LocalNotifications.checkPermissions();
    if (cur.display === 'granted') return true;
    const next = await LocalNotifications.requestPermissions();
    return next.display === 'granted';
  }
  if (typeof Notification !== 'undefined') {
    if (Notification.permission === 'granted') return true;
    const res = await Notification.requestPermission();
    return res === 'granted';
  }
  return false;
}

/** Deterministic integer notification ID from a string key (1000..999999). */
function stableId(key: string): number {
  let h = 0;
  for (let i = 0; i < key.length; i++) h = (h * 31 + key.charCodeAt(i)) | 0;
  return 1000 + (Math.abs(h) % 900000);
}

/**
 * Cancel existing Micenae local notifications and schedule daily repeating reminders
 * for water intake and all supplements/medications that have a `reminderTime` (HH:MM).
 */
export async function syncAllReminders(
  reminders: ReminderSettings | undefined,
  supplements: Supplement[],
): Promise<{ scheduled: number; granted: boolean }> {
  if (!isNativeApp()) return { scheduled: 0, granted: false };

  const cfg = reminders ?? DEFAULT_REMINDERS;
  const supWithTime = supplements.filter((s) => /^\d{2}:\d{2}$/.test(s.reminderTime ?? ''));
  const needsAny = cfg.waterEnabled || supWithTime.length > 0;

  // Cancel previously scheduled Micenae notifications first
  const pending = await LocalNotifications.getPending();
  if (pending.notifications.length > 0) {
    await LocalNotifications.cancel({ notifications: pending.notifications.map((n) => ({ id: n.id })) });
  }

  if (!needsAny) return { scheduled: 0, granted: true };

  const granted = await requestNotificationPermission();
  if (!granted) return { scheduled: 0, granted: false };

  const toSchedule: LocalNotificationSchema[] = [];

  if (cfg.waterEnabled) {
    const step = Math.max(1, Math.min(6, Math.round(cfg.waterIntervalHours || 2)));
    const start = Math.max(0, Math.min(23, Math.round(cfg.waterStartHour ?? 8)));
    const end = Math.max(start, Math.min(23, Math.round(cfg.waterEndHour ?? 20)));
    for (let hour = start; hour <= end; hour += step) {
      toSchedule.push({
        id: 100 + hour,
        title: t('Time to drink water'),
        body: t('Stay hydrated — log +250 ml in Micenae.'),
        schedule: { on: { hour, minute: 0 }, repeats: true, allowWhileIdle: true },
      });
    }
  }

  for (const sup of supWithTime) {
    const [hh, mm] = sup.reminderTime!.split(':').map(Number);
    toSchedule.push({
      id: stableId(`sup:${sup.id}`),
      title: sup.name,
      body: sup.dose ? `${sup.dose}${sup.timing ? ` · ${sup.timing}` : ''}` : t('Daily reminder'),
      schedule: { on: { hour: hh, minute: mm }, repeats: true, allowWhileIdle: true },
    });
  }

  if (toSchedule.length > 0) {
    await LocalNotifications.schedule({ notifications: toSchedule });
  }
  return { scheduled: toSchedule.length, granted: true };
}

/** Fire a one-off test notification in 3 seconds to confirm permissions & delivery. */
export async function sendTestNotification(): Promise<boolean> {
  const granted = await requestNotificationPermission();
  if (!granted) return false;

  if (isNativeApp()) {
    await LocalNotifications.schedule({
      notifications: [
        {
          id: 999999,
          title: t('Micenae reminders active'),
          body: t('Water and substance reminders will appear just like this.'),
          schedule: { at: new Date(Date.now() + 3000), allowWhileIdle: true },
        },
      ],
    });
    return true;
  }

  if (typeof Notification !== 'undefined') {
    new Notification(t('Micenae reminders active'), {
      body: t('Water and substance reminders will appear just like this.'),
    });
    return true;
  }
  return false;
}
