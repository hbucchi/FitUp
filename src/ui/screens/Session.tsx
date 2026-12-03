import { useEffect, useMemo, useState } from 'react';
import type { PlannedExercise, StrengthSet, TrainingEntry } from '../../domain/types';
import { estimateActivity } from '../../domain/energy';
import { addDays, estimateMinutes } from '../../domain/programs';
import { affectedMuscleGroups, doubleProgressionHint } from '../../domain/weekly';
import { prettyDate, todayISO, nowHHMM } from '../../domain/dates';
import { fmt } from '../../domain/nutrients';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { Expandable } from '../components/Motion';
import { confirmAction } from '../feedback';
import { TrainingLogSheet, useExercises } from './TrainingLog';
import { EQUIPMENT_FILTERS, suggestReplacements } from '../../domain/muscles';
import { t, tTitle } from '../../i18n';

const restLabel = (sec: number) => (sec >= 120 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')} min` : `${sec} s`);

const secLabel = (sec: number) => (sec >= 60 && sec % 60 === 0 ? `${sec / 60} min` : sec > 60 ? `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}` : `${sec} s`);

const mmss = (sec: number) => `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;

/** Plates per side for a standard 20 kg barbell (T-01). */
export function barbellPlates(totalKg: number): number[] {
  let rem = (totalKg - 20) / 2;
  if (rem <= 0) return [];
  const plates: number[] = [];
  for (const p of [25, 20, 15, 10, 5, 2.5, 1.25]) {
    while (rem >= p - 0.001) {
      plates.push(p);
      rem -= p;
    }
  }
  return plates;
}

/** Concise technique cues by muscle group / movement pattern (T-10). */
function formCue(group: string | undefined, kind: PlannedExercise['kind']): string {
  if (kind === 'power') return t('Move with maximal intent, rest fully between sets, stop if bar speed drops.');
  if (kind === 'prehab') return t('Controlled tempo, full range of motion, no joint pain.');
  switch (group) {
    case 'Quads': case 'Legs': return t('Brace core, control the 2–3 s descent to full depth, drive through mid-foot.');
    case 'Hamstrings': case 'Glutes': return t('Hinge at the hips with a neutral spine; feel a deep stretch before driving through.');
    case 'Chest': return t('Retract shoulder blades, lower under control to a full stretch, press smoothly.');
    case 'Back': return t('Initiate with the elbows, pause briefly at peak contraction, stretch fully at the bottom.');
    case 'Shoulders': return t('Keep ribs down and torso quiet; avoid shrugging or swinging the weight.');
    default: return t('Controlled eccentric (2–3 s), full range of motion, consistent form on every rep.');
  }
}

function beep() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 880;
    gain.gain.value = 0.08;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.18);
  } catch { /* audio unavailable */ }
  try { navigator.vibrate?.(180); } catch { /* ignore */ }
}

export function prescription(e: PlannedExercise) {
  if (e.kind === 'cardio') return `${e.minutes} min`;
  if (e.kind === 'conditioning') return t('{r} rounds × {w} on / {o} off (~{m} min)', { r: e.rounds ?? 0, w: secLabel(e.workSec ?? 60), o: secLabel(e.restSec), m: e.minutes ?? 0 });
  if (e.kind === 'power') return `${e.sets} × ${e.repsMin}–${e.repsMax} · ${t('explosive')} · ${t('rest')} ${restLabel(e.restSec)}`;
  if (e.kind === 'prehab') return `${e.sets} × ${e.repsMin}–${e.repsMax} · ${t('rest')} ${restLabel(e.restSec)}`;
  return `${e.sets} × ${e.repsMin}–${e.repsMax} · ${e.rir === 0 ? t('to failure') : t('{n} in reserve', { n: e.rir })} · ${t('rest')} ${restLabel(e.restSec)}`;
}

/** Compact form for lists: "3 × 6–8", "6 × 3 min", "30 min". */
export function shortPrescription(e: PlannedExercise) {
  if (e.kind === 'cardio') return `${e.minutes} min`;
  if (e.kind === 'conditioning') return `${e.rounds} × ${secLabel(e.workSec ?? 60)}`;
  return `${e.sets} × ${e.repsMin}–${e.repsMax}`;
}

const timed = (e: PlannedExercise) => e.kind === 'cardio' || e.kind === 'conditioning';

export function SessionSheet({ sessionId, onClose }: { sessionId: string; onClose: () => void }) {
  const session = useStore((s) => s.plannedSessions.find((x) => x.id === sessionId));
  const history = useStore((s) => s.trainingEntries);
  const symptoms = useStore((s) => s.symptoms ?? []);
  const exerciseNotes = useStore((s) => s.exerciseNotes ?? {});
  const setExerciseNote = useStore((s) => s.setExerciseNote);
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const weightKg = profile?.weightKg ?? 75;
  const excludedEquipment = profile?.excludedEquipment ?? [];
  const toggleEquipment = (eq: string) => {
    if (!profile) return;
    const next = excludedEquipment.includes(eq)
      ? excludedEquipment.filter((x) => x !== eq)
      : [...excludedEquipment, eq];
    setProfile({ ...profile, excludedEquipment: next });
  };
  const addTraining = useStore((s) => s.addTraining);
  const updateSessions = useStore((s) => s.updateSessions);
  const library = useExercises();

  // previous performance per exercise (most recent entry before today)
  const last = useMemo(() => {
    const m = new Map<string, TrainingEntry>();
    for (const tr of [...history].sort((a, b) => a.date.localeCompare(b.date))) if (tr.planSessionId !== sessionId) m.set(tr.exerciseId, tr);
    return m;
  }, [history, sessionId]);

  // recent pain symptoms -> affected muscle groups (T-08)
  const recentPain = useMemo(() => {
    const cut = addDays(todayISO(), -5);
    return symptoms.filter((s) => s.kind === 'pain' && s.severity >= 3 && s.date >= cut && s.bodyPart);
  }, [symptoms]);

  const [sets, setSets] = useState<Record<string, StrengthSet[]>>(() =>
    Object.fromEntries(
      (session?.exercises ?? []).filter((e) => !timed(e)).map((e) => {
        const prev = last.get(e.exerciseId)?.sets;
        const w = prev?.length ? Math.max(...prev.map((s) => s.weightKg)) : 0;
        return [e.exerciseId, Array.from({ length: e.sets }, () => ({ reps: 0, weightKg: w }))];
      }),
    ),
  );
  // cardio: minutes done; conditioning: rounds done
  const [cardio, setCardio] = useState<Record<string, number>>(() =>
    Object.fromEntries((session?.exercises ?? []).filter(timed).map((e) => [e.exerciseId, e.kind === 'conditioning' ? e.rounds ?? 0 : e.minutes ?? 30])),
  );

  // Interactive rest timer (T-01)
  const [restLeft, setRestLeft] = useState<number>(0);
  const [restActive, setRestActive] = useState(false);
  useEffect(() => {
    if (!restActive) return;
    const id = window.setInterval(() => {
      setRestLeft((v) => {
        if (v <= 1) {
          setRestActive(false);
          beep();
          return 0;
        }
        return v - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restActive]);

  const startRest = (sec: number) => {
    setRestLeft(sec);
    setRestActive(true);
  };

  // UI toggles: warm-up (T-06), swap picker (T-04), cues/notes (T-10), sRPE (T-07)
  const [showWarmup, setShowWarmup] = useState(false);
  const [swapFor, setSwapFor] = useState<string | null>(null);
  const [openCue, setOpenCue] = useState<Record<string, boolean>>({});
  const [sRpe, setSRpe] = useState<number | undefined>(undefined);
  const [editingEntry, setEditingEntry] = useState<TrainingEntry | null>(null);

  if (!session) return null;
  const done = session.status === 'done';
  const logged = history.filter((tr) => tr.planSessionId === session.id);

  const setAt = (id: string, i: number, patch: Partial<StrengthSet>) =>
    setSets((s) => ({ ...s, [id]: (s[id] ?? []).map((x, j) => (j === i ? { ...x, ...patch } : x)) }));

  const applyWeightAll = (id: string, w: number) =>
    setSets((s) => ({ ...s, [id]: (s[id] ?? []).map((x) => ({ ...x, weightKg: w })) }));

  const swapExercise = (oldId: string, replacementId: string) => {
    const rep = library.find((x) => x.id === replacementId);
    if (!rep) return;
    const nextExercises = session.exercises.map((e) =>
      e.exerciseId === oldId ? { ...e, exerciseId: rep.id, name: rep.name } : e,
    );
    updateSessions([{ ...session, exercises: nextExercises }]);
    setSets((prev) => {
      const oldSets = prev[oldId] ?? [{ reps: 0, weightKg: 0 }];
      const prevRep = last.get(rep.id)?.sets;
      const w = prevRep?.length ? Math.max(...prevRep.map((s) => s.weightKg)) : 0;
      const next = { ...prev };
      delete next[oldId];
      next[rep.id] = oldSets.map((x) => ({ ...x, weightKg: w }));
      return next;
    });
    setSwapFor(null);
    confirmAction(t('Exercise swapped'));
  };

  const finish = () => {
    const date = session.date <= todayISO() ? session.date : todayISO();
    const time = nowHHMM();
    for (const e of session.exercises) {
      const ex = library.find((x) => x.id === e.exerciseId) ?? { id: e.exerciseId, met: timed(e) ? 7 : 5, kind: timed(e) ? ('aerobic' as const) : ('strength' as const) };
      if (timed(e)) {
        const n = cardio[e.exerciseId] ?? 0;
        const min = e.kind === 'conditioning' ? Math.round((n * ((e.workSec ?? 60) + e.restSec)) / 60) : n;
        if (min <= 0) continue;
        const est = estimateActivity({ exercise: ex, minutes: min, weightKg, intensity: e.kind === 'conditioning' ? 'vigorous' : 'moderate' });
        addTraining({
          id: uid(), date, time, exerciseId: e.exerciseId, exerciseName: e.name, kind: 'aerobic', durationMin: min,
          kcal: est.kcal, netKcal: est.netKcal, sRpe, planSessionId: session.id,
          notes: e.kind === 'conditioning' ? t('{n} rounds', { n }) : undefined,
        });
        continue;
      }
      const performed = (sets[e.exerciseId] ?? []).filter((s) => s.reps > 0);
      if (!performed.length) continue;
      const minutes = Math.max(1, Math.round((performed.length * (e.restSec + 45)) / 60));
      const est = estimateActivity({ exercise: ex, minutes, weightKg, sets: performed });
      addTraining({
        id: uid(), date, time, exerciseId: e.exerciseId, exerciseName: e.name, kind: 'strength', durationMin: minutes,
        sets: performed, kcal: est.kcal, netKcal: est.netKcal, sRpe, planSessionId: session.id,
      });
    }
    updateSessions([{ ...session, status: 'done', completedAt: new Date().toISOString(), date }]);
    confirmAction(t('Session saved'));
    onClose();
  };

  const anyLogged = Object.values(sets).some((l) => l.some((s) => s.reps > 0)) || Object.values(cardio).some((m) => m > 0);

  // First heavy compound working weight for ramp-up sets (T-06)
  const firstCompound = session.exercises.find((e) => e.kind === 'compound');
  const firstW = firstCompound ? Math.max(...(sets[firstCompound.exerciseId] ?? []).map((s) => s.weightKg), 0) : 0;
  const rampUp = firstCompound && firstW >= 40
    ? [0.5, 0.7, 0.85].map((pct, i) => ({ w: Math.round((firstW * pct) / 2.5) * 2.5, reps: [6, 4, 2][i] }))
    : [];

  return (
    <Sheet
      title={tTitle(session.title)}
      onClose={onClose}
      footer={
        done ? undefined : (
          <div className="grid2" style={{ gridTemplateColumns: '1fr 2fr' }}>
            <button className="btn" onClick={() => { updateSessions([{ ...session, status: 'skipped', note: t('Skipped by you') }]); onClose(); }}>{t('Skip')}</button>
            <button className="btn primary" disabled={!anyLogged} onClick={finish}>{t('Finish session')}</button>
          </div>
        )
      }
    >
      <div className="stack">
        <div className="small muted">
          {prettyDate(session.date)} · ~{estimateMinutes(session)} min{session.originalDate && <> · {t('moved from {d}', { d: prettyDate(session.originalDate) })}</>}
        </div>
        {session.note && <div className="notice tiny">{session.note}</div>}

        {restActive && (
          <div className="card row between" style={{ marginBottom: 0, borderColor: 'var(--accent)', background: 'var(--accent-soft)' }}>
            <div>
              <div className="eyebrow">{t('Rest timer')}</div>
              <div className="big-num num" style={{ fontSize: 26 }}>{mmss(restLeft)}</div>
            </div>
            <div className="row" style={{ gap: 6 }}>
              <button type="button" className="chip" onClick={() => setRestLeft((v) => Math.max(5, v - 15))}>−15s</button>
              <button type="button" className="chip" onClick={() => setRestLeft((v) => v + 30)}>+30s</button>
              <button type="button" className="btn ghost tiny" onClick={() => { setRestActive(false); setRestLeft(0); }}>{t('Stop')}</button>
            </div>
          </div>
        )}

        {!done && (
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="row between">
              <div className="small" style={{ fontWeight: 600 }}>{t('Warm-up & ramp-up')}</div>
              <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '2px 8px' }} onClick={() => setShowWarmup((x) => !x)}>
                {showWarmup ? t('Hide') : t('Show')}
              </button>
            </div>
            <Expandable open={showWarmup}>
              <div className="stack tiny muted" style={{ gap: 6, marginTop: 8 }}>
                <div>• {t('5 min light cardio (walk, bike or row) to raise core temperature.')}</div>
                <div>• {t('Dynamic mobility: leg swings, hip circles, thoracic rotations, band pull-aparts.')}</div>
                {rampUp.length > 0 && firstCompound && (
                  <div>
                    • <strong>{t(firstCompound.name)}</strong>: {rampUp.map((r) => `${r.reps}×${r.w} kg`).join(' → ')}
                  </div>
                )}
              </div>
            </Expandable>
          </div>
        )}

        {done ? (
          <>
            <div className="notice">{t('Completed')} · <span className="tiny muted">{t('Tap an exercise to edit reps or weight')}</span></div>
            <div className="card flush">
              <ul className="list">
                {logged.map((tr) => (
                  <li key={tr.id}>
                    <button
                      type="button"
                      className="list-item"
                      style={{ width: '100%', textAlign: 'left', background: 'none', border: 0, cursor: 'pointer' }}
                      onClick={() => setEditingEntry(tr)}
                    >
                      <div className="main">
                        <div className="title">{t(tr.exerciseName)}</div>
                        <div className="sub">{tr.sets?.length ? tr.sets.map((s) => `${s.reps}${s.weightKg ? ` × ${fmt(s.weightKg)} kg` : ''}${s.rir != null ? ` (RIR ${s.rir})` : ''}`).join(' · ') : `${tr.durationMin} min`}</div>
                      </div>
                      <span className="tiny muted">{t('Edit')}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </>
        ) : (
          <>
            {session.exercises.map((e) => {
              const prev = last.get(e.exerciseId);
              const exMeta = library.find((x) => x.id === e.exerciseId);
              const hint = !timed(e) ? doubleProgressionHint(prev?.sets, e.repsMin, e.repsMax, e.rir, e.kind === 'isolation') : undefined;
              const painMatch = exMeta ? recentPain.find((sym) => affectedMuscleGroups(sym.bodyPart).includes(exMeta.group)) : undefined;
              const isExcludedEq = Boolean(exMeta?.equipment && excludedEquipment.includes(exMeta.equipment));
              const alts = suggestReplacements(e.exerciseId, library, excludedEquipment, (x) => t(x.name), 6);
              const topW = Math.max(...(sets[e.exerciseId] ?? []).map((s) => s.weightKg), 0);
              const plates = exMeta?.equipment === 'Barbell' && topW >= 25 ? barbellPlates(topW) : [];

              return (
                <div key={e.exerciseId} className="card" style={{ marginBottom: 0 }}>
                  <div className="row between" style={{ alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 600 }}>{t(e.name)}</div>
                      <div className="tiny muted" style={{ marginBottom: 6 }}>
                        {prescription(e)}
                        {exMeta?.equipment ? ` · ${t(exMeta.equipment)}` : ''}
                      </div>
                    </div>
                    <div className="row" style={{ gap: 2 }}>
                      {!timed(e) && (
                        <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '2px 6px' }} onClick={() => startRest(e.restSec)}>
                          ⏱ {restLabel(e.restSec)}
                        </button>
                      )}
                      {alts.length > 0 && (
                        <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '2px 6px' }} onClick={() => setSwapFor(swapFor === e.exerciseId ? null : e.exerciseId)}>
                          {t('Swap')}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExcludedEq && (
                    <div className="tiny" style={{ color: 'var(--accent)', marginBottom: 6 }}>
                      {t('Uses avoided equipment ({eq}) — tap Swap for a muscle-matched alternative.', { eq: t(exMeta!.equipment!) })}
                    </div>
                  )}

                  {painMatch && (
                    <div className="tiny" style={{ color: 'var(--danger)', marginBottom: 6 }}>
                      {t('{part} pain logged recently — use a pain-free range or swap.', { part: painMatch.bodyPart! })}
                    </div>
                  )}

                  <Expandable open={swapFor === e.exerciseId}>
                    <div className="popover-origin-tr" style={{ marginBottom: 8, padding: 10, borderRadius: 'var(--radius-inner)', background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                      <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Avoid equipment')}</div>
                      <div className="chips" style={{ marginBottom: 8, gap: 4 }}>
                        {EQUIPMENT_FILTERS.map((eq) => (
                          <button
                            key={eq}
                            type="button"
                            className="chip"
                            style={{ padding: '2px 8px', fontSize: 11.5 }}
                            aria-pressed={excludedEquipment.includes(eq)}
                            onClick={() => toggleEquipment(eq)}
                          >
                            {excludedEquipment.includes(eq) ? '✕ ' : ''}{t(eq)}
                          </button>
                        ))}
                      </div>
                      <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Muscle-matched replacements')}</div>
                      <div className="chips" style={{ gap: 6 }}>
                        {alts.map((alt) => (
                          <button key={alt.exercise.id} type="button" className="chip" onClick={() => swapExercise(e.exerciseId, alt.exercise.id)}>
                            {t(alt.exercise.name)} · <span className="num muted">{alt.matchPct}%</span>
                          </button>
                        ))}
                      </div>
                    </div>
                  </Expandable>

                  {prev?.sets?.length ? (
                    <div className="tiny" style={{ color: 'var(--sea)', marginBottom: 4 }}>
                      {t('Last:')} {prev.sets.map((s) => `${s.reps}${s.weightKg ? `×${fmt(s.weightKg)}` : ''}${s.rir != null ? ` @${s.rir}` : ''}`).join(', ')}
                    </div>
                  ) : null}

                  {hint && (
                    <div className="row between tiny" style={{ marginBottom: 6, color: 'var(--accent)' }}>
                      <span>{hint.text}</span>
                      {hint.action === 'add-weight' && hint.weightKg && (
                        <button type="button" className="chip" style={{ padding: '2px 8px', fontSize: 11 }} onClick={() => applyWeightAll(e.exerciseId, hint.weightKg!)}>
                          {t('Apply')}
                        </button>
                      )}
                    </div>
                  )}

                  {e.note && <div className="tiny" style={{ marginBottom: 6 }}>{t(e.note)}</div>}

                  {timed(e) ? (
                    <div className="row">
                      <input className="input num" type="number" min={0} value={cardio[e.exerciseId] ?? 0} aria-label={`${t(e.name)} — ${e.kind === 'conditioning' ? t('rounds done') : t('minutes')}`}
                        onChange={(ev) => setCardio((c) => ({ ...c, [e.exerciseId]: Number(ev.target.value) }))} />
                      <span className="small muted">{e.kind === 'conditioning' ? t('rounds done') : 'min'}</span>
                    </div>
                  ) : (
                    <div className="stack" style={{ gap: 6 }}>
                      <div className="row tiny muted" style={{ padding: '0 2px', gap: 6 }}>
                        <span style={{ width: 18 }}>#</span>
                        <span style={{ flex: 1 }}>{t('Reps')}</span>
                        <span style={{ flex: 1 }}>kg</span>
                        <span style={{ width: 52, textAlign: 'center' }}>RIR</span>
                      </div>
                      {(sets[e.exerciseId] ?? []).map((s, i) => (
                        <div className="row" key={i} style={{ gap: 6 }}>
                          <span className="num muted small" style={{ width: 18 }}>{i + 1}</span>
                          <input className="input num" style={{ flex: 1, minWidth: 0, padding: '8px' }} type="number" inputMode="numeric" min={0} placeholder={`${e.repsMin}–${e.repsMax}`} value={s.reps || ''}
                            aria-label={`${t(e.name)} — ${t('Set {n} reps', { n: i + 1 })}`} onChange={(ev) => setAt(e.exerciseId, i, { reps: Number(ev.target.value) })} />
                          <input className="input num" style={{ flex: 1, minWidth: 0, padding: '8px' }} type="number" inputMode="decimal" min={0} step="any" value={s.weightKg || ''}
                            aria-label={`${t(e.name)} — ${t('Set {n} weight', { n: i + 1 })}`} onChange={(ev) => setAt(e.exerciseId, i, { weightKg: Number(ev.target.value) })} />
                          <input className="input num" style={{ width: 52, padding: '8px', textAlign: 'center' }} type="number" inputMode="numeric" min={0} max={5} placeholder={String(e.rir)} value={s.rir ?? ''}
                            aria-label={`${t(e.name)} — RIR ${i + 1}`} onChange={(ev) => setAt(e.exerciseId, i, { rir: ev.target.value === '' ? undefined : Math.max(0, Math.min(5, Number(ev.target.value))) })} />
                        </div>
                      ))}
                      {plates.length > 0 && (
                        <div className="tiny muted" style={{ marginTop: 2 }}>
                          {t('Plates/side (20 kg bar):')} {plates.join(' + ')} kg
                        </div>
                      )}
                    </div>
                  )}

                  <div style={{ marginTop: 8 }}>
                    <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '2px 0', color: 'var(--muted)' }}
                      onClick={() => setOpenCue((c) => ({ ...c, [e.exerciseId]: !c[e.exerciseId] }))}>
                      {openCue[e.exerciseId] ? t('Hide cues & note') : t('Form cue & setup note')}
                    </button>
                    <Expandable open={!!openCue[e.exerciseId]}>
                      <div className="stack" style={{ gap: 6, marginTop: 6 }}>
                        <div className="tiny muted">{formCue(exMeta?.group, e.kind)}</div>
                        <input
                          className="input"
                          style={{ minHeight: 36, fontSize: 13, padding: '6px 10px' }}
                          value={exerciseNotes[e.exerciseId] ?? ''}
                          onChange={(ev) => setExerciseNote(e.exerciseId, ev.target.value)}
                          placeholder={t('Setup note (seat height, pin, grip…)')}
                        />
                      </div>
                    </Expandable>
                  </div>
                </div>
              );
            })}

            <div className="card" style={{ marginBottom: 0 }}>
              <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Session effort (RPE 1–10, optional)')}</div>
              <div className="chips">
                {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => (
                  <button key={n} type="button" className="chip num" style={{ padding: '4px 10px' }} aria-pressed={sRpe === n} onClick={() => setSRpe(sRpe === n ? undefined : n)}>
                    {n}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}
      </div>
      {editingEntry && (
        <TrainingLogSheet
          date={editingEntry.date}
          entry={editingEntry}
          onClose={() => setEditingEntry(null)}
        />
      )}
    </Sheet>
  );
}
