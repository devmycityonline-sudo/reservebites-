import { POS_DEVICE_SESSION_KEY } from '@/lib/authStorageKeys';

export type StoredPosDeviceSession = {
  sessionId: string;
  branchId: number;
};

export function getStoredPosDeviceSession(): StoredPosDeviceSession | null {
  const raw = localStorage.getItem(POS_DEVICE_SESSION_KEY);
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as StoredPosDeviceSession;
    if (!parsed.sessionId || !parsed.branchId) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function savePosDeviceSession(session: StoredPosDeviceSession) {
  localStorage.setItem(POS_DEVICE_SESSION_KEY, JSON.stringify(session));
}

export function clearPosDeviceSession() {
  localStorage.removeItem(POS_DEVICE_SESSION_KEY);
}
