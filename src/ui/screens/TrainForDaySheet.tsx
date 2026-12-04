import { useEffect, useMemo, useRef, useState } from 'react';
import type { StrengthSet, TrainingEntry } from '../../domain/types';
import {
  coverageForExercises,
  EQUIPMENT_FILTERS,
  MUSCLE_GROUPS,
  rankExercisesForGroups,
  suggestCompleteWorkout,
  suggestReplacements,
  WORKOUT_PRESETS,
  type MuscleGroupId,
} from '../../domain/muscles';
import { trainingPeriodStats } from '../../domain/analytics';
import { estimateActivity } from '../../domain/energy';
import { nowHHMM, todayISO } from '../../domain/dates';
import { fmt } from '../../domain/nutrients';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { Expandable, MorphIcon } from '../components/Motion';
import { confirmAction } from '../feedback';
import { useExercises } from './TrainingLog';
import { t } from '../../i18n';

interface PlanItem {
  exerciseId: string;
  sets: number;
}

const mmss = (sec: number) => {
  const s = Math.max(0, Math.floor(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
};

function beepDone() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = 920;
    gain.gain.value = 0.09;
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.22);
  } catch { /* audio unavailable */ }
  try { navigator.vibrate?.([160, 80, 160]); } catch { /* ignore */ }
}

type Stage = 'setup' | 'running' | 'summary';
type RunPhase = 'ready-exercise' | 'executing' | 'resting';

export function TrainForDaySheet({
  date = todayISO(),
  onClose,
}: {
  date?: string;
  onClose: () => void;
}) {
  const exercises = useExercises();
  const history = useStore((s) => s.trainingEntries);
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const weightKgUser = profile?.weightKg ?? 75;
  const excludedEquipment = profile?.excludedEquipment ?? [];
  const toggleEquipment = (eq: string) => {
    if (!profile) return;
    const next = excludedEquipment.includes(eq)
      ? excludedEquipment.filter((x) => x !== eq)
      : [...excludedEquipment, eq];
    setProfile({ ...profile, excludedEquipment: next });
  };
  const addTraining = useStore((s) => s.addTraining);
  const updateTraining = useStore((s) => s.updateTraining);

  // ── Setup state ──────────────────────────────────────────────
  const [stage, setStage] = useState<Stage>('setup');
  const [selectedGroups, setSelectedGroups] = useState<MuscleGroupId[]>(['biceps']);
  const [picked, setPicked] = useState<PlanItem[]>([]);
  const [targetReps, setTargetReps] = useState(10);
  const [restSec, setRestSec] = useState(90);

  // ── Guided runner state ──────────────────────────────────────
  const [exIdx, setExIdx] = useState(0);
  const [setIdx, setSetIdx] = useState(0);
  const [phase, setPhase] = useState<RunPhase>('ready-exercise');
  const [paused, setPaused] = useState(false);

  const [workElapsedSec, setWorkElapsedSec] = useState(0);
  const [restElapsedSec, setRestElapsedSec] = useState(0);
  const [capturedWorkSec, setCapturedWorkSec] = useState(0);
  const [currentSetRestBeforeSec, setCurrentSetRestBeforeSec] = useState(0);
  const [currentSetFullyRested, setCurrentSetFullyRested] = useState(true);

  const [logReps, setLogReps] = useState<number>(10);
  const [logWeight, setLogWeight] = useState<number>(0);
  const [completedByEx, setCompletedByEx] = useState<Record<number, StrengthSet[]>>({});
  const [totalWorkoutSec, setTotalWorkoutSec] = useState(0);
  const [showSwap, setShowSwap] = useState(false);
  const [setupSwapFor, setSetupSwapFor] = useState<string | null>(null);
  const [showEquipFilter, setShowEquipFilter] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);
  const [editingSet, setEditingSet] = useState<{ exIdx: number; setIdx: number; reps: number; weightKg: number } | null>(null);
  const [savedEntries, setSavedEntries] = useState<Record<number, TrainingEntry>>({});

  const beepedRef = useRef(false);

  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const lastWeightByEx = useMemo(() => {
    const map = new Map<string, number>();
    for (const tr of [...history].sort((a, b) => a.date.localeCompare(b.date))) {
      if (tr.sets?.length) {
        const maxW = Math.max(...tr.sets.map((s) => s.weightKg));
        if (maxW > 0) map.set(tr.exerciseId, maxW);
      }
    }
    return map;
  }, [history]);

  // 7-day muscle heat to highlight which muscles inside the selected groups should be prioritized
  const goal = profile?.goal ?? 'build';
  const recentHeat = useMemo(
    () => trainingPeriodStats(history, exercises, date, '7d', goal).muscleHeat,
    [history, exercises, date, goal],
  );
  const selectedPriorityHeat = useMemo(() => {
    const set = new Set(selectedGroups);
    const order = { red: 0, amber: 1, green: 2 };
    return recentHeat
      .filter((h) => set.has(h.groupId))
      .sort((a, b) => order[a.status] - order[b.status] || a.effectiveSets - b.effectiveSets);
  }, [recentHeat, selectedGroups]);
  const priorityGroupIds = useMemo(
    () => selectedPriorityHeat.filter((h) => h.status === 'red').map((h) => h.groupId),
    [selectedPriorityHeat],
  );

  const toggleGroup = (g: MuscleGroupId) => {
    setSelectedGroups((prev) =>
      prev.includes(g) ? (prev.length > 1 ? prev.filter((x) => x !== g) : prev) : [...prev, g],
    );
  };

  const applyPreset = (groups: MuscleGroupId[]) => {
    setSelectedGroups(groups);
    setSetupSwapFor(null);
  };

  const handleSuggestWorkout = () => {
    const suggested = suggestCompleteWorkout(
      exercises,
      selectedGroups,
      excludedEquipment,
      (e) => t(e.name),
      priorityGroupIds,
      8,
    );
    if (!suggested.length) return;
    setPicked(suggested.map((s) => ({ exerciseId: s.exerciseId, sets: s.sets })));
    setSetupSwapFor(null);
    confirmAction(t('Suggested {n} exercises', { n: suggested.length }));
  };

  const swapPickedExercise = (oldId: string, newId: string) => {
    setPicked((prev) =>
      prev.map((p) => (p.exerciseId === oldId ? { ...p, exerciseId: newId } : p)),
    );
    setSetupSwapFor(null);
    confirmAction(t('Exercise swapped'));
  };

  const selectedIds = useMemo(() => picked.map((p) => p.exerciseId), [picked]);
  const groupById = useMemo(() => new Map(exercises.map((e) => [e.id, e.group])), [exercises]);
  const coverage = useMemo(
    () => coverageForExercises(selectedIds, selectedGroups, groupById),
    [selectedIds, selectedGroups, groupById],
  );
  const ranked = useMemo(
    () => rankExercisesForGroups(exercises, selectedGroups, selectedIds, (e) => t(e.name), excludedEquipment),
    [exercises, selectedGroups, selectedIds, excludedEquipment],
  );
  const topBenefit = useMemo(
    () => ranked.find((r) => !selectedIds.includes(r.exercise.id))?.benefitScore ?? 0,
    [ranked, selectedIds],
  );

  const toggleExercise = (exerciseId: string) => {
    setPicked((prev) =>
      prev.some((p) => p.exerciseId === exerciseId)
        ? prev.filter((p) => p.exerciseId !== exerciseId)
        : [...prev, { exerciseId, sets: 3 }],
    );
  };

  const adjustSets = (exerciseId: string, delta: number) => {
    setPicked((prev) =>
      prev.map((p) => (p.exerciseId === exerciseId ? { ...p, sets: Math.max(1, Math.min(8, p.sets + delta)) } : p)),
    );
  };

  const currentItem = picked[exIdx];
  const currentExercise = currentItem ? byId.get(currentItem.exerciseId) : undefined;
  const hasMoreSetsInExercise = currentItem ? setIdx + 1 < currentItem.sets : false;
  const hasMoreExercises = exIdx + 1 < picked.length;

  // ── 1-second chronometer tick ────────────────────────────────
  useEffect(() => {
    if (stage !== 'running' || paused) return;
    const id = window.setInterval(() => {
      setTotalWorkoutSec((v) => v + 1);
      if (phase === 'executing') {
        setWorkElapsedSec((v) => v + 1);
      } else if (phase === 'resting' || (phase === 'ready-exercise' && exIdx > 0)) {
        setRestElapsedSec((v) => v + 1);
      }
    }, 1000);
    return () => window.clearInterval(id);
  }, [stage, paused, phase, exIdx]);

  // Beep once when rest timer hits 0 during inter-set rest
  useEffect(() => {
    if (stage !== 'running' || phase !== 'resting' || !hasMoreSetsInExercise) return;
    if (restElapsedSec >= restSec && !beepedRef.current) {
      beepedRef.current = true;
      beepDone();
    }
  }, [stage, phase, hasMoreSetsInExercise, restElapsedSec, restSec]);

  // ── Transitions ──────────────────────────────────────────────
  const startTraining = () => {
    if (!picked.length) return;
    setExIdx(0);
    setSetIdx(0);
    setPhase('ready-exercise');
    setPaused(false);
    setWorkElapsedSec(0);
    setRestElapsedSec(0);
    setTotalWorkoutSec(0);
    setCompletedByEx({});
    setStage('running');
  };

  const startExerciseFirstSet = () => {
    const isFirstOverall = exIdx === 0 && setIdx === 0;
    setCurrentSetFullyRested(isFirstOverall);
    setCurrentSetRestBeforeSec(isFirstOverall ? 0 : restElapsedSec);
    setWorkElapsedSec(0);
    setPaused(false);
    setPhase('executing');
  };

  const stopSet = () => {
    const work = Math.max(1, workElapsedSec);
    setCapturedWorkSec(work);
    setRestElapsedSec(0);
    beepedRef.current = false;
    setLogReps(targetReps);
    const prevSets = completedByEx[exIdx] ?? [];
    const prevWeight =
      prevSets.length > 0
        ? prevSets[prevSets.length - 1].weightKg
        : (currentItem ? lastWeightByEx.get(currentItem.exerciseId) ?? 0 : 0);
    setLogWeight(prevWeight);
    setPhase('resting');
  };

  const buildCurrentSetRecord = (): StrengthSet => ({
    reps: Math.max(0, Math.round(logReps)),
    weightKg: Math.max(0, Math.round(logWeight * 10) / 10),
    workSec: capturedWorkSec,
    restBeforeSec: currentSetFullyRested ? 0 : currentSetRestBeforeSec,
    ...(currentSetFullyRested ? { fullyRested: true } : {}),
  });

  const commitSetAndStartNext = () => {
    const rec = buildCurrentSetRecord();
    setCompletedByEx((prev) => ({ ...prev, [exIdx]: [...(prev[exIdx] ?? []), rec] }));
    setSetIdx((s) => s + 1);
    setCurrentSetFullyRested(false);
    setCurrentSetRestBeforeSec(restElapsedSec);
    setWorkElapsedSec(0);
    setPaused(false);
    setPhase('executing');
  };

  const commitSetAndAdvanceExercise = () => {
    const rec = buildCurrentSetRecord();
    const updated: Record<number, StrengthSet[]> = {
      ...completedByEx,
      [exIdx]: [...(completedByEx[exIdx] ?? []), rec],
    };
    setCompletedByEx(updated);

    if (hasMoreExercises) {
      setExIdx((i) => i + 1);
      setSetIdx(0);
      setPaused(false);
      // Keep restElapsedSec ticking so transition rest before next exercise is recorded
      setPhase('ready-exercise');
      return;
    }

    // Final set of final exercise -> persist all TrainingEntries
    const time = nowHHMM();
    const persisted: Record<number, TrainingEntry> = {};
    picked.forEach((item, idx) => {
      const sets = updated[idx] ?? [];
      if (!sets.length) return;
      const ex = byId.get(item.exerciseId);
      if (!ex) return;
      const totalSec = sets.reduce((sum, s) => sum + (s.workSec ?? 30) + (s.restBeforeSec ?? 0), 0);
      const durationMin = Math.max(1, Math.round(totalSec / 60));
      const { kcal, netKcal } = estimateActivity({ exercise: ex, minutes: durationMin, weightKg: weightKgUser, sets });
      const entry: TrainingEntry = {
        id: uid(),
        date,
        time,
        exerciseId: ex.id,
        exerciseName: ex.name,
        kind: 'strength',
        durationMin,
        sets,
        kcal,
        netKcal,
      };
      addTraining(entry);
      persisted[idx] = entry;
    });
    setSavedEntries(persisted);
    confirmAction(t('Training saved'));
    setStage('summary');
  };

  const swapCurrentExercise = (newExerciseId: string) => {
    setPicked((prev) =>
      prev.map((item, i) => (i === exIdx ? { ...item, exerciseId: newExerciseId } : item)),
    );
    const prevWeight = lastWeightByEx.get(newExerciseId) ?? 0;
    setLogWeight(prevWeight);
    setShowSwap(false);
    confirmAction(t('Exercise swapped'));
  };

  const saveEditedSet = () => {
    if (!editingSet) return;
    const { exIdx: targetEx, setIdx: targetSet, reps, weightKg } = editingSet;
    const nextReps = Math.max(0, Math.round(reps));
    const nextWeight = Math.max(0, Math.round(weightKg * 10) / 10);
    const nextSets = (completedByEx[targetEx] ?? []).map((s, i) =>
      i === targetSet ? { ...s, reps: nextReps, weightKg: nextWeight } : s,
    );
    setCompletedByEx((prev) => ({ ...prev, [targetEx]: nextSets }));

    // If already persisted in summary stage, update the stored TrainingEntry & recalculate kcal
    const existing = savedEntries[targetEx];
    if (existing) {
      const ex = byId.get(existing.exerciseId);
      if (ex) {
        const { kcal, netKcal } = estimateActivity({
          exercise: ex,
          minutes: existing.durationMin,
          weightKg: weightKgUser,
          sets: nextSets,
        });
        const updatedEntry: TrainingEntry = { ...existing, sets: nextSets, kcal, netKcal };
        updateTraining(updatedEntry);
        setSavedEntries((prev) => ({ ...prev, [targetEx]: updatedEntry }));
      }
    }
    setEditingSet(null);
    confirmAction(t('Set updated'));
  };

  // ── Render: Setup ────────────────────────────────────────────
  if (stage === 'setup') {
    return (
      <Sheet
        title={t('Train for the day')}
        onClose={onClose}
        footer={
          <button className="btn primary block" disabled={!picked.length} onClick={startTraining}>
            {picked.length
              ? t('Start train ({n} exercises)', { n: picked.length })
              : t('Select exercises to start')}
          </button>
        }
      >
        <div className="stack">
          {/* Sticky Collapsible Muscle Coverage Checklist */}
          <div
            style={{
              position: 'sticky',
              top: 0,
              zIndex: 2,
              background: 'var(--surface)',
              border: '1px solid var(--line)',
              borderRadius: 'var(--radius)',
              padding: '10px 14px',
              boxShadow: 'inset 0 1px 0 var(--bevel), var(--shadow)',
            }}
          >
            <button
              type="button"
              className="row between"
              style={{ width: '100%', background: 'none', border: 0, padding: 0, gap: 8, textAlign: 'left', color: 'inherit' }}
              aria-expanded={checklistOpen}
              onClick={() => setChecklistOpen((v) => !v)}
            >
              <div className="eyebrow">{t('Muscle coverage checklist')}</div>
              <div className="row" style={{ gap: 6 }}>
                <span
                  className="badge num"
                  style={
                    coverage.allHigh
                      ? { color: 'var(--good)', borderColor: 'var(--good)' }
                      : coverage.complete
                        ? { color: 'var(--sea)', borderColor: 'var(--sea)' }
                        : undefined
                  }
                >
                  {coverage.allHigh
                    ? t('All {n}/{n} high ✓', { n: coverage.totalCount })
                    : t('{a}/{b} high · {c}/{b} hit', { a: coverage.highCount, b: coverage.totalCount, c: coverage.coveredCount })}
                </span>
                <MorphIcon
                  active={checklistOpen}
                  size={16}
                  inactiveIcon={<span style={{ fontSize: 12, color: 'var(--muted)' }}>▾</span>}
                  activeIcon={<span style={{ fontSize: 12, color: 'var(--accent)' }}>▴</span>}
                />
              </div>
            </button>
            <Expandable open={checklistOpen}>
              <div className="popover-origin-top" style={{ paddingTop: 10 }}>
                <div className="chips" style={{ gap: 6 }}>
                  {coverage.parts.map(({ part, level }) => {
                    const icon = level === 'high' ? '●' : level === 'medium' ? '◐' : level === 'low' ? '◔' : '○';
                    const style =
                      level === 'high'
                        ? { borderColor: 'var(--good)', color: 'var(--good)', background: 'color-mix(in srgb, var(--good) 12%, transparent)', fontWeight: 600 }
                        : level === 'medium'
                          ? { borderColor: 'var(--accent)', color: 'var(--accent)', background: 'color-mix(in srgb, var(--accent) 10%, transparent)' }
                          : level === 'low'
                            ? { borderColor: 'var(--line)', color: 'var(--ink-2)', opacity: 0.9 }
                            : { opacity: 0.6 };
                    return (
                      <span key={part.id} className="chip" style={{ padding: '4px 9px', fontSize: 12, cursor: 'default', ...style }}>
                        {icon} {t(part.label)}
                      </span>
                    );
                  })}
                </div>
                <div className="tiny muted" style={{ marginTop: 8 }}>
                  {coverage.allHigh
                    ? t('Every muscle part is hit at high intensity!')
                    : t('● High · ◐ Med · ◔ Low · ○ None')}
                </div>
              </div>
            </Expandable>
          </div>

          {/* Target reps & rest time between sets */}
          <div className="card" style={{ marginBottom: 0 }}>
            <div className="grid2" style={{ gap: 12 }}>
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Average reps')}</div>
                <input
                  className="input num"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={50}
                  value={targetReps}
                  onChange={(e) => setTargetReps(Math.max(1, Number(e.target.value) || 1))}
                />
                <div className="chips" style={{ marginTop: 6, gap: 4 }}>
                  {[6, 8, 10, 12, 15].map((r) => (
                    <button key={r} type="button" className="chip" style={{ padding: '2px 7px', fontSize: 11.5 }} aria-pressed={targetReps === r} onClick={() => setTargetReps(r)}>
                      {r}
                    </button>
                  ))}
                </div>
              </div>
              <div>
                <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Rest between sets')}</div>
                <input
                  className="input num"
                  type="number"
                  inputMode="numeric"
                  min={10}
                  max={600}
                  value={restSec}
                  onChange={(e) => setRestSec(Math.max(10, Number(e.target.value) || 10))}
                />
                <div className="chips" style={{ marginTop: 6, gap: 4 }}>
                  {[45, 60, 90, 120, 180].map((s) => (
                    <button key={s} type="button" className="chip" style={{ padding: '2px 7px', fontSize: 11.5 }} aria-pressed={restSec === s} onClick={() => setRestSec(s)}>
                      {s}s
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>

          {/* Quick Splits (e.g. Legs, Push, Pull) + Target Muscle Groups */}
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Quick splits')}</div>
            <div className="chips" style={{ marginBottom: 10, gap: 6 }}>
              {WORKOUT_PRESETS.map((preset) => {
                const active =
                  preset.groups.length === selectedGroups.length &&
                  preset.groups.every((g) => selectedGroups.includes(g));
                return (
                  <button
                    key={preset.id}
                    type="button"
                    className="chip"
                    style={{ padding: '4px 11px', fontSize: 12.5 }}
                    aria-pressed={active}
                    onClick={() => applyPreset(preset.groups)}
                  >
                    {t(preset.label)}
                  </button>
                );
              })}
            </div>

            <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Target muscle groups')}</div>
            <div className="chips">
              {MUSCLE_GROUPS.map((g) => (
                <button key={g.id} type="button" className="chip" aria-pressed={selectedGroups.includes(g.id)} onClick={() => toggleGroup(g.id)}>
                  {t(g.label)}
                </button>
              ))}
            </div>
          </div>

          {/* Muscle Priority (last 7 days) + Suggest Complete Workout CTA */}
          <div className="card" style={{ marginBottom: 0, padding: 14 }}>
            <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
              <div className="eyebrow">{t('Muscles to prioritize (7d)')}</div>
              <span className="tiny muted">
                {priorityGroupIds.length > 0
                  ? t('{n} priority', { n: priorityGroupIds.length })
                  : t('Balanced')}
              </span>
            </div>
            <div className="chips" style={{ gap: 5, marginBottom: 12 }}>
              {selectedPriorityHeat.map((h) => {
                const color = h.status === 'red' ? '#ef4444' : h.status === 'amber' ? '#f59e0b' : '#22c55e';
                const tag = h.status === 'red' ? t('Priority') : h.status === 'amber' ? t('Needs more') : t('Worked');
                return (
                  <span
                    key={h.groupId}
                    className="chip"
                    style={{
                      padding: '3px 9px',
                      fontSize: 11.5,
                      cursor: 'default',
                      borderColor: color,
                      background: `color-mix(in srgb, ${color} 14%, transparent)`,
                    }}
                  >
                    <span style={{ color }}>●</span> {t(h.label)} · <span className="muted">{tag}</span>
                  </span>
                );
              })}
            </div>
            <button
              type="button"
              className="btn primary block"
              onClick={handleSuggestWorkout}
            >
              ✦ {t('Suggest complete workout')}
            </button>
          </div>

          {/* Avoid equipment filter (Hick's law: progressive disclosure) */}
          <div>
            <div className="row between" style={{ marginBottom: showEquipFilter ? 6 : 0 }}>
              <button
                type="button"
                className="btn ghost tiny"
                style={{ minHeight: 0, padding: '2px 0', color: excludedEquipment.length ? 'var(--accent)' : 'var(--muted)' }}
                onClick={() => setShowEquipFilter((v) => !v)}
              >
                <span className="eyebrow" style={{ color: 'inherit' }}>
                  {excludedEquipment.length
                    ? t('Avoid equipment ({n})', { n: excludedEquipment.length })
                    : t('Avoid equipment')}
                </span>
                <span>{showEquipFilter ? '▴' : '▾'}</span>
              </button>
              {excludedEquipment.length > 0 && (
                <button
                  type="button"
                  className="btn ghost tiny"
                  style={{ minHeight: 0, padding: '2px 6px' }}
                  onClick={() => profile && setProfile({ ...profile, excludedEquipment: [] })}
                >
                  {t('Clear')}
                </button>
              )}
            </div>
            <Expandable open={showEquipFilter}>
              <div className="chips popover-origin-tl" style={{ gap: 5, paddingTop: 4 }}>
                {EQUIPMENT_FILTERS.map((eq) => (
                  <button
                    key={eq}
                    type="button"
                    className="chip"
                    style={{ padding: '3px 9px', fontSize: 12 }}
                    aria-pressed={excludedEquipment.includes(eq)}
                    onClick={() => toggleEquipment(eq)}
                  >
                    {excludedEquipment.includes(eq) ? '✕ ' : ''}{t(eq)}
                  </button>
                ))}
              </div>
            </Expandable>
          </div>

          {/* Exercise Picker (most beneficial first, alphabetical on ties) */}
          <div>
            <div className="row between" style={{ marginBottom: 6 }}>
              <div className="eyebrow">{t('Exercises (most beneficial first)')}</div>
              <span className="tiny muted num">{t('{n} selected', { n: picked.length })}</span>
            </div>
            <ul className="list" style={{ borderTop: '1px solid var(--line)' }}>
              {ranked.map(({ exercise, highHits, mediumHits, lowHits, benefitScore }) => {
                const sel = picked.find((p) => p.exerciseId === exercise.id);
                const isBest = !sel && benefitScore > 0 && benefitScore === topBenefit;
                const isSwapping = sel && setupSwapFor === exercise.id;
                const hitsPriority = highHits.some((p) => priorityGroupIds.includes(p.group));
                const setupAlts = isSwapping
                  ? suggestReplacements(exercise.id, exercises, excludedEquipment, (x) => t(x.name), 6)
                      .filter((a) => !selectedIds.includes(a.exercise.id))
                  : [];
                return (
                  <li key={exercise.id} style={{ padding: '10px 0', borderBottom: '1px solid var(--line)' }}>
                    <div className="row between" style={{ gap: 10, alignItems: 'flex-start' }}>
                      <button
                        type="button"
                        className="btn ghost"
                        style={{ flex: 1, padding: 0, minHeight: 0, textAlign: 'left', flexDirection: 'column', alignItems: 'flex-start', gap: 3 }}
                        onClick={() => toggleExercise(exercise.id)}
                      >
                        <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                          <span style={{ fontWeight: 600, color: sel ? 'var(--accent)' : 'var(--ink)' }}>
                            {sel ? '✓ ' : ''}{t(exercise.name)}
                          </span>
                          {hitsPriority && (
                            <span
                              className="badge"
                              style={{
                                fontSize: 10,
                                padding: '1px 6px',
                                color: '#ef4444',
                                background: 'color-mix(in srgb, #ef4444 14%, transparent)',
                              }}
                            >
                              {t('Priority')}
                            </span>
                          )}
                          {isBest && (
                            <span className="badge sea" style={{ fontSize: 10.5, padding: '1px 6px' }}>{t('Best next')}</span>
                          )}
                        </div>
                        <div className="tiny muted" style={{ lineHeight: 1.5 }}>
                          {exercise.equipment ? `${t(exercise.equipment)} · ` : ''}
                          {highHits.length > 0 && (
                            <span style={{ color: 'var(--good)', fontWeight: 600 }}>
                              ● {t('High')}: {highHits.map((p) => t(p.label)).join(', ')}
                            </span>
                          )}
                          {highHits.length > 0 && (mediumHits.length > 0 || lowHits.length > 0) && ' · '}
                          {mediumHits.length > 0 && (
                            <span style={{ color: 'var(--accent)' }}>
                              ◐ {t('Med')}: {mediumHits.map((p) => t(p.label)).join(', ')}
                            </span>
                          )}
                          {mediumHits.length > 0 && lowHits.length > 0 && ' · '}
                          {lowHits.length > 0 && (
                            <span>
                              ◔ {t('Low')}: {lowHits.map((p) => t(p.label)).join(', ')}
                            </span>
                          )}
                        </div>
                      </button>
                      {sel ? (
                        <div className="stack" style={{ gap: 4, alignItems: 'flex-end', flexShrink: 0 }}>
                          <div className="row" style={{ gap: 4 }}>
                            <button type="button" className="chip" style={{ padding: '3px 8px', fontSize: 12 }} onClick={() => adjustSets(exercise.id, -1)}>−</button>
                            <span className="tiny num" style={{ minWidth: 42, textAlign: 'center', fontWeight: 600 }}>{sel.sets} {t('sets')}</span>
                            <button type="button" className="chip" style={{ padding: '3px 8px', fontSize: 12 }} onClick={() => adjustSets(exercise.id, 1)}>+</button>
                          </div>
                          <div className="row" style={{ gap: 6 }}>
                            <button
                              type="button"
                              className="btn ghost tiny"
                              style={{ minHeight: 0, padding: '2px 6px', fontSize: 11.5 }}
                              onClick={() => setSetupSwapFor(isSwapping ? null : exercise.id)}
                            >
                              {isSwapping ? t('Close') : t('Swap')}
                            </button>
                            <button
                              type="button"
                              className="btn ghost danger tiny"
                              style={{ minHeight: 0, padding: '2px 6px', fontSize: 14, lineHeight: 1 }}
                              aria-label={t('Remove')}
                              onClick={() => {
                                if (isSwapping) setSetupSwapFor(null);
                                toggleExercise(exercise.id);
                              }}
                            >
                              ×
                            </button>
                          </div>
                        </div>
                      ) : (
                        <button type="button" className="chip" style={{ padding: '4px 10px', fontSize: 12, flexShrink: 0 }} onClick={() => toggleExercise(exercise.id)}>
                          + {t('Add')}
                        </button>
                      )}
                    </div>
                    {sel && (
                      <Expandable open={!!isSwapping}>
                        <div className="popover-origin-tr" style={{ marginTop: 8, padding: 10, borderRadius: 'var(--radius-inner)', background: 'var(--surface-2)', border: '1px solid var(--line)' }}>
                          <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Muscle-matched replacements')}</div>
                          <div className="chips" style={{ gap: 6 }}>
                            {setupAlts.map((alt) => (
                              <button
                                key={alt.exercise.id}
                                type="button"
                                className="chip"
                                style={{ padding: '4px 10px', fontSize: 12 }}
                                onClick={() => swapPickedExercise(exercise.id, alt.exercise.id)}
                              >
                                {t(alt.exercise.name)} · <span className="num muted">{alt.matchPct}%</span>
                              </button>
                            ))}
                          </div>
                        </div>
                      </Expandable>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </Sheet>
    );
  }

  // ── Render: Running ──────────────────────────────────────────
  if (stage === 'running' && currentItem && currentExercise) {
    const restRemaining = Math.max(0, restSec - restElapsedSec);
    const restFinished = restRemaining === 0;
    const doneSets = completedByEx[exIdx] ?? [];

    return (
      <Sheet
        title={t('Train for the day')}
        onClose={() => {
          if (confirm(t('Exit this guided workout without saving?'))) onClose();
        }}
      >
        <div className="stack">
          {/* Top Status + Corner Pause Button (Crossfade icons with blur) */}
          <div className="row between" style={{ gap: 8 }}>
            <div>
              <div className="eyebrow">
                {t('Exercise {a} of {b}', { a: exIdx + 1, b: picked.length })} · {t('Set {a} of {b}', { a: setIdx + 1, b: currentItem.sets })}
              </div>
              <div className="tiny muted num">{t('Elapsed')} {mmss(totalWorkoutSec)}</div>
            </div>
            <button
              type="button"
              className={`btn ${paused ? 'primary' : ''}`}
              style={{ padding: '6px 12px', minHeight: 36, fontSize: 13 }}
              onClick={() => setPaused((p) => !p)}
            >
              <MorphIcon
                active={paused}
                size={15}
                inactiveIcon={
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor">
                    <rect x="3" y="2.5" width="3.5" height="11" rx="1" />
                    <rect x="9.5" y="2.5" width="3.5" height="11" rx="1" />
                  </svg>
                }
                activeIcon={
                  <svg viewBox="0 0 16 16" width="14" height="14" fill="currentColor" style={{ transform: 'translateX(1.2px)' }}>
                    <path d="M4 2.5L13.5 8L4 13.5V2.5Z" />
                  </svg>
                }
              />
              {paused ? t('Resume') : t('Pause')}
            </button>
          </div>

          <Expandable open={paused}>
            <div className="notice small popover-origin-top" style={{ textAlign: 'center', fontWeight: 600 }}>
              {t('Timer paused — tap Resume when ready.')}
            </div>
          </Expandable>

          {/* Exercise Title Card */}
          <div className="card" style={{ marginBottom: 0, textAlign: 'center' }}>
            <div className="row between" style={{ alignItems: 'center', justifyContent: 'center', gap: 8, flexWrap: 'wrap' }}>
              <div className="h-display" style={{ fontSize: 22 }}>{t(currentExercise.name)}</div>
              <button
                type="button"
                className="chip"
                style={{ padding: '3px 9px', fontSize: 11.5 }}
                aria-pressed={showSwap}
                onClick={() => setShowSwap((s) => !s)}
              >
                {t('Swap')}
              </button>
            </div>
            <div className="small muted" style={{ marginTop: 4 }}>
              {t('Target: {r} reps', { r: targetReps })}
              {currentExercise.equipment ? ` · ${t(currentExercise.equipment)}` : ''}
            </div>

            <Expandable open={showSwap}>
              <div className="popover-origin-tr" style={{ marginTop: 10, padding: 10, borderRadius: 'var(--radius-inner)', background: 'var(--surface-2)', border: '1px solid var(--line)', textAlign: 'left' }}>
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
                  {suggestReplacements(currentExercise.id, exercises, excludedEquipment, (x) => t(x.name), 6).map((alt) => (
                    <button
                      key={alt.exercise.id}
                      type="button"
                      className="chip"
                      onClick={() => swapCurrentExercise(alt.exercise.id)}
                    >
                      {t(alt.exercise.name)} · <span className="num muted">{alt.matchPct}%</span>
                    </button>
                  ))}
                </div>
              </div>
            </Expandable>

            {/* Phase A: Ready to start exercise */}
            {phase === 'ready-exercise' && (
              <div className="stack" style={{ marginTop: 18 }}>
                {exIdx === 0 ? (
                  <div className="tiny" style={{ color: 'var(--good)', fontWeight: 600 }}>{t('Fully rested')}</div>
                ) : (
                  <div className="tiny muted num">{t('Resting before next exercise: {t}', { t: mmss(restElapsedSec) })}</div>
                )}
                <button
                  type="button"
                  className="btn primary block"
                  style={{ fontSize: 16, padding: '14px 16px' }}
                  onClick={startExerciseFirstSet}
                >
                  {exIdx === 0 ? t('Go') : t('Start exercise')}
                </button>
              </div>
            )}

            {/* Phase B: Executing set chronometer */}
            {phase === 'executing' && (
              <div className="stack" style={{ marginTop: 16 }}>
                <div className="eyebrow">{t('Time executing')}</div>
                <div className="chrono-display" style={{ color: 'var(--accent)' }}>{mmss(workElapsedSec)}</div>
                <div className="tiny muted">
                  {currentSetFullyRested
                    ? t('Started fully rested')
                    : t('Rested {t} before this set', { t: mmss(currentSetRestBeforeSec) })}
                </div>
                <button
                  type="button"
                  className="btn danger block"
                  style={{ fontSize: 16, padding: '14px 16px', marginTop: 6 }}
                  onClick={stopSet}
                >
                  {t('Stop')}
                </button>
              </div>
            )}

            {/* Phase C: Resting chronometer + pulsing red Start button */}
            {phase === 'resting' && (
              <div className="stack" style={{ marginTop: 16 }}>
                <div className="eyebrow">
                  {hasMoreSetsInExercise ? t('Rest timer') : t('Exercise complete')}
                </div>
                {hasMoreSetsInExercise ? (
                  <>
                    <div className="chrono-display" style={{ color: restFinished ? '#dc2626' : 'var(--sea)' }}>
                      {restFinished ? `+${mmss(restElapsedSec - restSec)}` : mmss(restRemaining)}
                    </div>
                    <div className="bar" style={{ height: 8 }}>
                      <span
                        style={{
                          width: `${Math.min(100, (restElapsedSec / Math.max(1, restSec)) * 100)}%`,
                          background: restFinished ? '#dc2626' : 'var(--sea)',
                        }}
                      />
                    </div>
                    <div className="tiny muted num">
                      {t('Rested {t} · target {g}', { t: mmss(restElapsedSec), g: mmss(restSec) })}
                    </div>
                    {restFinished ? (
                      <button
                        type="button"
                        className="btn btn-pulse-red block"
                        style={{ padding: '15px 16px', marginTop: 6 }}
                        onClick={commitSetAndStartNext}
                      >
                        {t('Start')}
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn block"
                        style={{ marginTop: 6 }}
                        onClick={commitSetAndStartNext}
                      >
                        {t('Start next set early')}
                      </button>
                    )}
                  </>
                ) : (
                  <>
                    <div className="tiny muted num">{t('Rest elapsed: {t}', { t: mmss(restElapsedSec) })}</div>
                    <button
                      type="button"
                      className="btn primary block"
                      style={{ fontSize: 16, padding: '14px 16px', marginTop: 6 }}
                      onClick={commitSetAndAdvanceExercise}
                    >
                      {hasMoreExercises ? t('Save & next exercise') : t('Finish training')}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {/* Bottom Log Box during Resting phase */}
          {phase === 'resting' && (
            <div className="card" style={{ marginBottom: 0, borderColor: 'var(--accent)' }}>
              <div className="row between" style={{ marginBottom: 10 }}>
                <div className="eyebrow">{t('Log set {n}', { n: setIdx + 1 })}</div>
                <span className="tiny muted num">{t('Executed in {t}', { t: mmss(capturedWorkSec) })}</span>
              </div>
              <div className="grid2" style={{ gap: 12 }}>
                <div>
                  <div className="tiny muted" style={{ marginBottom: 4 }}>{t('Reps done')}</div>
                  <div className="row" style={{ gap: 4 }}>
                    <button type="button" className="chip" style={{ padding: '6px 9px' }} onClick={() => setLogReps((r) => Math.max(0, r - 1))}>−</button>
                    <input
                      className="input num"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      value={logReps}
                      onChange={(e) => setLogReps(Math.max(0, Number(e.target.value) || 0))}
                      style={{ textAlign: 'center', minHeight: 38, padding: '6px 8px' }}
                    />
                    <button type="button" className="chip" style={{ padding: '6px 9px' }} onClick={() => setLogReps((r) => r + 1)}>+</button>
                  </div>
                </div>
                <div>
                  <div className="tiny muted" style={{ marginBottom: 4 }}>{t('Weight (kg)')}</div>
                  <div className="row" style={{ gap: 4 }}>
                    <button type="button" className="chip" style={{ padding: '6px 8px' }} onClick={() => setLogWeight((w) => Math.max(0, Math.round((w - 2.5) * 10) / 10))}>−2.5</button>
                    <input
                      className="input num"
                      type="number"
                      inputMode="decimal"
                      step="any"
                      min={0}
                      value={logWeight}
                      onChange={(e) => setLogWeight(Math.max(0, Number(e.target.value) || 0))}
                      style={{ textAlign: 'center', minHeight: 38, padding: '6px 8px' }}
                    />
                    <button type="button" className="chip" style={{ padding: '6px 8px' }} onClick={() => setLogWeight((w) => Math.round((w + 2.5) * 10) / 10)}>+2.5</button>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Completed sets for current exercise (dimmed during execution to stage focus) */}
          {doneSets.length > 0 && (
            <div className="card" style={{ marginBottom: 0, opacity: phase === 'executing' ? 0.45 : 1, transition: 'opacity 180ms ease' }}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <div className="eyebrow">{t('Completed sets')}</div>
                <span className="tiny muted">{t('Tap to edit')}</span>
              </div>
              <ul className="list">
                {doneSets.map((s, i) => {
                  const isEditing = editingSet?.exIdx === exIdx && editingSet?.setIdx === i;
                  return (
                    <li key={i} style={{ padding: '6px 0', borderTop: i === 0 ? 0 : '1px solid var(--line)' }}>
                      {isEditing ? (
                        <div className="stack" style={{ gap: 6 }}>
                          <div className="grid2" style={{ gap: 8 }}>
                            <label className="tiny muted">
                              {t('Reps')}
                              <input
                                className="input num"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                value={editingSet.reps}
                                onChange={(e) => setEditingSet({ ...editingSet, reps: Number(e.target.value) || 0 })}
                                style={{ minHeight: 34, padding: '4px 8px', marginTop: 2 }}
                              />
                            </label>
                            <label className="tiny muted">
                              {t('Weight (kg)')}
                              <input
                                className="input num"
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min={0}
                                value={editingSet.weightKg}
                                onChange={(e) => setEditingSet({ ...editingSet, weightKg: Number(e.target.value) || 0 })}
                                style={{ minHeight: 34, padding: '4px 8px', marginTop: 2 }}
                              />
                            </label>
                          </div>
                          <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                            <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '3px 8px' }} onClick={() => setEditingSet(null)}>{t('Cancel')}</button>
                            <button type="button" className="btn primary tiny" style={{ minHeight: 0, padding: '3px 10px' }} onClick={saveEditedSet}>{t('Save')}</button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="row between tiny"
                          style={{ width: '100%', background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit' }}
                          onClick={() => setEditingSet({ exIdx, setIdx: i, reps: s.reps, weightKg: s.weightKg })}
                        >
                          <span className="num" style={{ fontWeight: 600 }}>
                            #{i + 1} · {s.reps} × {fmt(s.weightKg, 1)} kg
                          </span>
                          <span className="muted num">
                            {mmss(s.workSec ?? 0)} · {s.fullyRested ? t('Fully rested') : t('rest {t}', { t: mmss(s.restBeforeSec ?? 0) })}
                          </span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      </Sheet>
    );
  }

  // ── Render: Summary ──────────────────────────────────────────
  const allSets = Object.values(completedByEx).flat();
  const totalVolume = Math.round(allSets.reduce((sum, s) => sum + s.reps * s.weightKg, 0));

  return (
    <Sheet
      title={t('Training complete')}
      onClose={onClose}
      footer={<button className="btn primary block" onClick={onClose}>{t('Done')}</button>}
    >
      <div className="stack">
        <div className="grid3">
          <div className="stat"><div className="k">{t('Duration')}</div><div className="v">{mmss(totalWorkoutSec)}</div></div>
          <div className="stat"><div className="k">{t('Sets')}</div><div className="v">{allSets.length}</div></div>
          <div className="stat"><div className="k">{t('Volume')}</div><div className="v">{totalVolume} kg</div></div>
        </div>

        {picked.map((item, idx) => {
          const ex = byId.get(item.exerciseId);
          const sets = completedByEx[idx] ?? [];
          if (!ex || !sets.length) return null;
          return (
            <div key={`${item.exerciseId}-${idx}`} className="card" style={{ marginBottom: 0 }}>
              <div className="row between" style={{ marginBottom: 6 }}>
                <div style={{ fontWeight: 700 }}>{t(ex.name)}</div>
                <span className="tiny muted">{t('Tap to edit')}</span>
              </div>
              <ul className="list">
                {sets.map((s, i) => {
                  const isEditing = editingSet?.exIdx === idx && editingSet?.setIdx === i;
                  return (
                    <li key={i} style={{ padding: '6px 0', borderTop: i === 0 ? 0 : '1px solid var(--line)' }}>
                      {isEditing ? (
                        <div className="stack" style={{ gap: 6 }}>
                          <div className="grid2" style={{ gap: 8 }}>
                            <label className="tiny muted">
                              {t('Reps')}
                              <input
                                className="input num"
                                type="number"
                                inputMode="numeric"
                                min={0}
                                value={editingSet.reps}
                                onChange={(e) => setEditingSet({ ...editingSet, reps: Number(e.target.value) || 0 })}
                                style={{ minHeight: 34, padding: '4px 8px', marginTop: 2 }}
                              />
                            </label>
                            <label className="tiny muted">
                              {t('Weight (kg)')}
                              <input
                                className="input num"
                                type="number"
                                inputMode="decimal"
                                step="any"
                                min={0}
                                value={editingSet.weightKg}
                                onChange={(e) => setEditingSet({ ...editingSet, weightKg: Number(e.target.value) || 0 })}
                                style={{ minHeight: 34, padding: '4px 8px', marginTop: 2 }}
                              />
                            </label>
                          </div>
                          <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                            <button type="button" className="btn ghost tiny" style={{ minHeight: 0, padding: '3px 8px' }} onClick={() => setEditingSet(null)}>{t('Cancel')}</button>
                            <button type="button" className="btn primary tiny" style={{ minHeight: 0, padding: '3px 10px' }} onClick={saveEditedSet}>{t('Save')}</button>
                          </div>
                        </div>
                      ) : (
                        <button
                          type="button"
                          className="row between tiny"
                          style={{ width: '100%', background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'inherit' }}
                          onClick={() => setEditingSet({ exIdx: idx, setIdx: i, reps: s.reps, weightKg: s.weightKg })}
                        >
                          <span className="num" style={{ fontWeight: 600 }}>
                            #{i + 1} · {s.reps} × {fmt(s.weightKg, 1)} kg
                          </span>
                          <span className="muted num">
                            {t('work {t}', { t: mmss(s.workSec ?? 0) })} · {s.fullyRested ? t('Fully rested') : t('rest {t}', { t: mmss(s.restBeforeSec ?? 0) })}
                          </span>
                        </button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </div>
          );
        })}
      </div>
    </Sheet>
  );
}
