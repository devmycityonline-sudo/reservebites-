/** Shared walk-in alert helpers (staff call chime + guest status-page alerts). */

export function playWalkInChime(opts?: { double?: boolean }) {
  const double = opts?.double ?? false;
  try {
    const AudioCtx =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const beep = (frequency: number, delayMs: number) => {
      window.setTimeout(() => {
        try {
          const ctx = new AudioCtx();
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.frequency.value = frequency;
          gain.gain.setValueAtTime(0.03, ctx.currentTime);
          gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.18);
          osc.start();
          osc.stop(ctx.currentTime + 0.18);
        } catch {
          // ignore
        }
      }, delayMs);
    };

    beep(660, 0);
    if (double) beep(880, 220);
  } catch {
    // ignore autoplay / AudioContext failures
  }
}

export function browserNotificationsSupported(): boolean {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function getWalkInNotificationPermission(): NotificationPermission | 'unsupported' {
  if (!browserNotificationsSupported()) return 'unsupported';
  return Notification.permission;
}

/** Prefer calling from a user gesture (Join / Enable button). */
export async function requestWalkInNotificationPermission(): Promise<NotificationPermission | 'unsupported'> {
  if (!browserNotificationsSupported()) return 'unsupported';
  if (Notification.permission === 'granted' || Notification.permission === 'denied') {
    return Notification.permission;
  }
  try {
    return await Notification.requestPermission();
  } catch {
    return Notification.permission;
  }
}

export function notifyWalkInTableReady(opts: {
  restaurantName: string;
  tableNumber?: string | null;
  tag: string;
}) {
  if (!browserNotificationsSupported() || Notification.permission !== 'granted') return;
  const tableLabel = opts.tableNumber ? `Table ${opts.tableNumber}` : 'Your table';
  try {
    const notification = new Notification(`${opts.restaurantName} — table ready`, {
      body: `${tableLabel} is ready. Please check in.`,
      tag: opts.tag,
      renotify: true,
      requireInteraction: true,
    });
    notification.onclick = () => {
      window.focus();
      notification.close();
    };
  } catch {
    // ignore
  }
}

export function walkInCalledAlertKey(token: string): string {
  return `rb_walkin_called_alert_${token}`;
}

export function hasFiredWalkInCalledAlert(token: string): boolean {
  try {
    return sessionStorage.getItem(walkInCalledAlertKey(token)) === '1';
  } catch {
    return false;
  }
}

export function markWalkInCalledAlertFired(token: string) {
  try {
    sessionStorage.setItem(walkInCalledAlertKey(token), '1');
  } catch {
    // ignore
  }
}
