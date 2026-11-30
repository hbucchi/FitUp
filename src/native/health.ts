import { Capacitor } from '@capacitor/core';
import { Health } from '@capgo/capacitor-health';

export interface HealthSyncSnapshot {
  restingHr?: number;
  avgHr?: number;
  sleepHours?: number;
  steps?: number;
}

export async function checkHealthAvailability(): Promise<{ available: boolean; reason?: string }> {
  if (!Capacitor.isNativePlatform()) {
    return { available: false, reason: 'web' };
  }
  try {
    const res = await Health.isAvailable();
    return { available: res.available, reason: res.reason };
  } catch (e) {
    return { available: false, reason: e instanceof Error ? e.message : 'unavailable' };
  }
}

export async function openHealthSettings(): Promise<void> {
  if (!Capacitor.isNativePlatform()) return;
  await Health.openHealthConnectSettings();
}

/**
 * Request read permissions for Heart Rate, Resting Heart Rate, Sleep, and Steps
 * from Android Health Connect (Samsung Health) / Apple HealthKit, then read today's summary.
 */
export async function syncTodayFromHealth(): Promise<HealthSyncSnapshot> {
  if (!Capacitor.isNativePlatform()) {
    throw new Error('Health Connect is available in the Android app.');
  }

  const avail = await Health.isAvailable();
  if (!avail.available) {
    throw new Error(avail.reason || 'Health Connect is not available on this device.');
  }

  await Health.requestAuthorization({
    read: ['heartRate', 'restingHeartRate', 'sleep', 'steps'],
  });

  const now = new Date();
  const startOfDay = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 0, 0, 0);
  const last24h = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const endIso = now.toISOString();

  const out: HealthSyncSnapshot = {};

  // Resting Heart Rate (last 24h)
  try {
    const rhr = await Health.readSamples({
      dataType: 'restingHeartRate',
      startDate: last24h.toISOString(),
      endDate: endIso,
      limit: 20,
    });
    if (rhr.samples.length > 0) {
      const avg = rhr.samples.reduce((s, x) => s + x.value, 0) / rhr.samples.length;
      out.restingHr = Math.round(avg);
    }
  } catch { /* permission denied or no data */ }

  // Heart Rate (last 24h average)
  try {
    const hr = await Health.readSamples({
      dataType: 'heartRate',
      startDate: last24h.toISOString(),
      endDate: endIso,
      limit: 200,
    });
    if (hr.samples.length > 0) {
      const avg = hr.samples.reduce((s, x) => s + x.value, 0) / hr.samples.length;
      out.avgHr = Math.round(avg);
    }
  } catch { /* ignore */ }

  // Sleep duration (last 24h, excluding 'awake')
  try {
    const sl = await Health.readSamples({
      dataType: 'sleep',
      startDate: last24h.toISOString(),
      endDate: endIso,
      limit: 100,
    });
    let sleepMin = 0;
    for (const s of sl.samples) {
      if (s.sleepState === 'awake') continue;
      if (s.unit === 'minute' && s.value > 0) {
        sleepMin += s.value;
      } else {
        const diffMin = (Date.parse(s.endDate) - Date.parse(s.startDate)) / 60000;
        if (diffMin > 0) sleepMin += diffMin;
      }
    }
    if (sleepMin >= 60) {
      out.sleepHours = Math.round((sleepMin / 60) * 10) / 10;
    }
  } catch { /* ignore */ }

  // Steps (today)
  try {
    const st = await Health.readSamples({
      dataType: 'steps',
      startDate: startOfDay.toISOString(),
      endDate: endIso,
      limit: 500,
    });
    if (st.samples.length > 0) {
      const total = Math.round(st.samples.reduce((s, x) => s + x.value, 0));
      if (total > 0) out.steps = total;
    }
  } catch { /* ignore */ }

  return out;
}
