import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** Persisted per-device session flags (never synced to Firestore). */
export const useSession = create<{
  localMode: boolean;
  setLocalMode: (v: boolean) => void;
  /** When false (default), the app asks the user to verify login on every fresh open. */
  trustedDevice: boolean;
  setTrustedDevice: (v: boolean) => void;
}>()(
  persist(
    (set) => ({
      localMode: false,
      setLocalMode: (localMode) => set({ localMode }),
      trustedDevice: false,
      setTrustedDevice: (trustedDevice) => set({ trustedDevice }),
    }),
    { name: 'micenae:session' },
  ),
);

/**
 * In-memory (non-persisted) unlock state: resets to `false` every time the app is opened.
 */
export const useAppLock = create<{
  unlocked: boolean;
  askTrust: boolean;
  unlock: (promptTrust?: boolean) => void;
  dismissTrust: () => void;
  lock: () => void;
}>((set) => ({
  unlocked: false,
  askTrust: false,
  unlock: (promptTrust = false) => set({ unlocked: true, askTrust: promptTrust }),
  dismissTrust: () => set({ askTrust: false }),
  lock: () => set({ unlocked: false, askTrust: false }),
}));
