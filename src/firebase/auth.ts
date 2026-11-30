import { useEffect, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { Browser } from '@capacitor/browser';
import {
  getRedirectResult,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithCredential,
  signInWithPopup,
  signInWithRedirect,
  signOut as fbSignOut,
  type User,
} from 'firebase/auth';
import { auth, USE_EMULATORS } from './app';
import { useAppLock, useSession } from './session';

const NATIVE_AUTH_URL = 'https://micenae-ef391.web.app/?native-auth=1';

// Listen for the deep-link callback `com.micenae.app://auth#id_token=...` inside the native Android shell.
if (Capacitor.isNativePlatform()) {
  CapApp.addListener('appUrlOpen', async ({ url }) => {
    if (!url.startsWith('com.micenae.app://auth')) return;
    await Browser.close().catch(() => {});
    const hash = url.split('#')[1] ?? '';
    const params = new URLSearchParams(hash);
    const idToken = params.get('id_token');
    if (idToken) {
      try {
        await signInWithCredential(auth, GoogleAuthProvider.credential(idToken));
        useAppLock.getState().unlock(!useSession.getState().trustedDevice);
      } catch (e) {
        console.error('Native Google sign-in failed:', e);
      }
    }
  });
}

/** undefined = still checking, null = signed out */
export function useAuthUser(): User | null | undefined {
  const [user, setUser] = useState<User | null | undefined>(auth.currentUser ?? undefined);
  useEffect(() => onAuthStateChanged(auth, setUser), []);
  return user;
}

export async function signInWithGoogle(): Promise<void> {
  // On native Android (Capacitor), open Chrome Custom Tabs so Google OAuth works
  // outside the WebView and returns an ID token via the `com.micenae.app://auth` deep link.
  if (Capacitor.isNativePlatform()) {
    await Browser.open({ url: NATIVE_AUTH_URL });
    return;
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    await signInWithPopup(auth, provider);
    useAppLock.getState().unlock(!useSession.getState().trustedDevice);
  } catch (e) {
    const code = (e as { code?: string }).code;
    // Some mobile browsers / installed PWAs block popups — fall back to a full-page redirect.
    if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') {
      await signInWithRedirect(auth, provider);
      return;
    }
    if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') return;
    throw e;
  }
}

/**
 * Used by the hosted `?native-auth=1` bridge page inside Chrome Custom Tabs:
 * signs in with Google on the authorized web domain and returns the Google OAuth `idToken`.
 */
export async function signInForNativeBridge(): Promise<string | null> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(auth, provider);
  return GoogleAuthProvider.credentialFromResult(result)?.idToken ?? null;
}

export async function checkRedirectTokenForNativeBridge(): Promise<string | null> {
  const result = await getRedirectResult(auth);
  if (!result) return null;
  return GoogleAuthProvider.credentialFromResult(result)?.idToken ?? null;
}

export const signOut = async () => {
  useSession.getState().setTrustedDevice(false);
  useAppLock.getState().lock();
  await fbSignOut(auth);
};

// Test hook: with the Auth emulator, sign in with a fake Google identity (no real Google account).
if (USE_EMULATORS) {
  (window as unknown as Record<string, unknown>).__micenaeTestSignIn = (sub: string, email: string) =>
    signInWithCredential(auth, GoogleAuthProvider.credential(JSON.stringify({ sub, email, email_verified: true })));
}
