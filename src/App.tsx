import { useEffect, useState } from 'react';
import { useStore } from './data/store';
import { Logo } from './ui/components/Logo';
import { IconDiary, IconFoods, IconProfile, IconTraining } from './ui/components/Icons';
import { Onboarding } from './ui/screens/Onboarding';
import { Diary } from './ui/screens/Diary';
import { Foods } from './ui/screens/Foods';
import { Training } from './ui/screens/Training';
import { ProfileScreen } from './ui/screens/Profile';
import { PlanScreen } from './ui/screens/Plan';
import { LevelUp } from './ui/screens/LevelUp';
import { IconPlan, IconPulse } from './ui/components/IconsExtra';
import { Wellbeing } from './ui/screens/Wellbeing';
import { SignIn } from './ui/screens/SignIn';
import { Sheet } from './ui/components/Sheet';
import { AppSkeleton, ConfirmToast } from './ui/components/Motion';
import { confirmAction } from './ui/feedback';
import { checkRedirectTokenForNativeBridge, signInForNativeBridge, signInWithGoogle, signOut, useAuthUser } from './firebase/auth';
import { db, PREVIEW } from './firebase/app';
import { signOutAndClear, startSync, type SyncStatus } from './firebase/sync';
import { useAppLock, useSession } from './firebase/session';
import { isNativeApp, syncAllReminders } from './native/notifications';
import { SEED_EXERCISES } from './domain/exercises';
import { recalculateTrainingKcal } from './domain/energy';
import { t } from './i18n';

const TABS = [
  { id: 'diary', label: 'Diary', icon: IconDiary },
  { id: 'plan', label: 'Plan', icon: IconPlan },
  { id: 'wellbeing', label: 'Wellbeing', icon: IconPulse },
  { id: 'foods', label: 'Foods', icon: IconFoods },
  { id: 'training', label: 'Training', icon: IconTraining },
  { id: 'profile', label: 'Profile', icon: IconProfile },
] as const;
type Tab = (typeof TABS)[number]['id'];

const fromHash = (): Tab => {
  const h = location.hash.slice(1) as Tab;
  return TABS.some((tab) => tab.id === h) ? h : 'diary';
};

function Splash({ text }: { text: string }) {
  return (
    <div className="app">
      <div className="hero">
        <div className="mark"><Logo size={56} /></div>
        <p className="muted">{text}</p>
      </div>
    </div>
  );
}

/** Safety gate shown on every app open until the user verifies login (or trusts this device). */
function LockScreen({ name, email }: { name?: string | null; email?: string | null }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  const verify = async () => {
    setBusy(true);
    setError('');
    try {
      await signInWithGoogle();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app">
      <div className="hero">
        <div className="mark"><Logo size={56} /></div>
        <div className="eyebrow" style={{ marginTop: 12 }}>{t('Security check')}</div>
        <h1 className="h-display" style={{ marginTop: 4 }}>{name ? t('Welcome back, {name}', { name }) : t('Sign in to Micenae')}</h1>
        {email && <p className="tiny muted" style={{ marginTop: 4 }}>{email}</p>}
        <p className="small muted" style={{ marginTop: 8 }}>
          {t('Do you want to log in to continue?')}
        </p>
        {error && <p className="error" style={{ marginTop: 8 }}>{error}</p>}
        <div className="stack" style={{ marginTop: 18, gap: 10 }}>
          <button className="btn primary block" disabled={busy} onClick={verify}>
            {busy ? t('Signing in…') : t('Continue with Google')}
          </button>
          <button className="btn ghost block" onClick={() => signOutAndClear(signOut)}>
            {t('Sign out')}
          </button>
        </div>
      </div>
    </div>
  );
}

/** Hosted bridge opened in Chrome Custom Tabs by the Android APK to complete Google OAuth. */
function NativeAuthBridge() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [returnUrl, setReturnUrl] = useState<string | null>(null);

  const handoff = (idToken: string) => {
    const url = `com.micenae.app://auth#id_token=${encodeURIComponent(idToken)}`;
    setReturnUrl(url);
    window.location.href = url;
  };

  useEffect(() => {
    checkRedirectTokenForNativeBridge()
      .then((tok) => { if (tok) handoff(tok); })
      .catch((e) => setError(e instanceof Error ? e.message : String(e)));
  }, []);

  const start = async () => {
    setBusy(true);
    setError('');
    try {
      const tok = await signInForNativeBridge();
      if (tok) handoff(tok);
      else setError(t('Could not complete Google sign-in. Please try again.'));
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="app">
      <div className="hero">
        <div className="mark"><Logo size={56} /></div>
        <h1 className="h-display" style={{ marginTop: 12 }}>{t('Sign in to Micenae')}</h1>
        <p className="muted small" style={{ marginTop: 6 }}>
          {returnUrl ? t('Signed in! Returning you to the Micenae app…') : t('Tap below to sign in with Google and return to the Android app.')}
        </p>
        {error && <p className="error" style={{ marginTop: 10 }}>{error}</p>}
        <div style={{ marginTop: 18 }}>
          {returnUrl ? (
            <a href={returnUrl} className="btn primary block" style={{ textDecoration: 'none' }}>
              {t('Return to Micenae')}
            </a>
          ) : (
            <button className="btn primary block" disabled={busy} onClick={start}>
              {busy ? t('Signing in…') : t('Continue with Google')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Decides between sign-in, account sync and local-only mode. */
export function App() {
  const isNativeAuthBridge = !isNativeApp() && new URLSearchParams(location.search).get('native-auth') === '1';
  if (isNativeAuthBridge) return <NativeAuthBridge />;
  return PREVIEW ? <Main /> : <AccountApp />;
}

function AccountApp() {
  const user = useAuthUser();
  const localMode = useSession((s) => s.localMode);
  const setLocalMode = useSession((s) => s.setLocalMode);
  const trustedDevice = useSession((s) => s.trustedDevice);
  const setTrustedDevice = useSession((s) => s.setTrustedDevice);
  const unlocked = useAppLock((s) => s.unlocked);
  const askTrust = useAppLock((s) => s.askTrust);
  const dismissTrust = useAppLock((s) => s.dismissTrust);
  const [sync, setSync] = useState<SyncStatus>({ state: 'connecting' });

  useEffect(() => {
    if (!user) return;
    if (localMode) setLocalMode(false);
    return startSync(db, user.uid, setSync);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  if (user === undefined) return <AppSkeleton label={t('Loading…')} />;
  if (!user && !localMode) return <SignIn onLocal={() => setLocalMode(true)} />;
  if (user && !trustedDevice && !unlocked) return <LockScreen name={user.displayName} email={user.email} />;
  if (user && sync.state === 'connecting') return <AppSkeleton label={t('Opening your diary…')} />;
  if (user && sync.state === 'error' && !useStore.getState().profile)
    return <Splash text={t('Could not load your account: {msg}', { msg: sync.message ?? '' })} />;

  return (
    <>
      <Main />
      {user && askTrust && !trustedDevice && (
        <Sheet title={t('Trust this device?')} onClose={dismissTrust}>
          <div className="stack">
            <p className="small muted" style={{ margin: 0 }}>
              {t('Would you like to trust this device so you can skip the login prompt next time you open Micenae?')}
            </p>
            <button
              className="btn primary block"
              onClick={() => {
                setTrustedDevice(true);
                dismissTrust();
                confirmAction(t('Device trusted'));
              }}
            >
              {t('Trust this device')}
            </button>
            <button className="btn block" onClick={dismissTrust}>
              {t('Keep asking every time')}
            </button>
          </div>
        </Sheet>
      )}
    </>
  );
}

function Main() {
  const profile = useStore((s) => s.profile);
  const supplements = useStore((s) => s.supplements ?? []);
  const trainingEntries = useStore((s) => s.trainingEntries);
  const customExercises = useStore((s) => s.customExercises);
  const updateTraining = useStore((s) => s.updateTraining);
  const [tab, setTab] = useState<Tab>(fromHash);
  useEffect(() => {
    const on = () => setTab(fromHash());
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);
  useEffect(() => {
    if (!profile) return;
    syncAllReminders(profile.reminders, supplements).catch(() => {});
  }, [profile?.reminders, supplements]);
  useEffect(() => {
    if (!profile || !trainingEntries.length) return;
    const changed = recalculateTrainingKcal(trainingEntries, [...SEED_EXERCISES, ...customExercises], profile.weightKg);
    for (const entry of changed) updateTraining(entry);
  }, [profile?.weightKg, trainingEntries, customExercises, updateTraining]);

  if (!profile) return <Onboarding />;

  return (
    <>
      <div className="app">
        <header className="topbar">
          <div className="brand"><Logo /><span className="brand-name">{t('Micenae')}</span></div>
        </header>
        <div className="meander" />
        <main>
          {tab === 'diary' && <Diary />}
          {tab === 'plan' && <PlanScreen />}
          {tab === 'wellbeing' && <Wellbeing />}
          {tab === 'foods' && <Foods />}
          {tab === 'training' && <Training />}
          {tab === 'profile' && <ProfileScreen />}
        </main>
      </div>
      <LevelUp />
      <ConfirmToast />
      <nav className="tabbar" aria-label={t('Main')}>
        <div className="tabbar-inner">
          {TABS.map((it) => (
            <button key={it.id} className="tab" aria-current={tab === it.id ? 'page' : undefined} onClick={() => (location.hash = it.id)}>
              <it.icon />
              {t(it.label)}
            </button>
          ))}
        </div>
      </nav>
    </>
  );
}
