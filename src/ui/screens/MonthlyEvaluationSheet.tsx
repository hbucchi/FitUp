import { useMemo, useState } from 'react';
import { estimateE1rm, latestEvaluationBaselines } from '../../domain/analytics';
import { estimateActivity } from '../../domain/energy';
import { nowHHMM, prettyDate, todayISO } from '../../domain/dates';
import { fmt } from '../../domain/nutrients';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { confirmAction } from '../feedback';
import { useExercises } from './TrainingLog';
import { t } from '../../i18n';

interface EvalRow {
  exerciseId: string;
  weightKg: string;
  reps: string;
}

const DEFAULT_EVAL_EXERCISES = ['ex:squat', 'ex:bench', 'ex:row-bb', 'ex:ohp', 'ex:rdl', 'ex:curl-bb'];

export function MonthlyEvaluationSheet({
  date = todayISO(),
  onClose,
}: {
  date?: string;
  onClose: () => void;
}) {
  const exercises = useExercises();
  const entries = useStore((s) => s.trainingEntries);
  const weightKgUser = useStore((s) => s.profile?.weightKg ?? 75);
  const addTraining = useStore((s) => s.addTraining);

  const strengthExercises = useMemo(
    () => exercises.filter((e) => e.kind === 'strength').sort((a, b) => t(a.name).localeCompare(t(b.name))),
    [exercises],
  );
  const byId = useMemo(() => new Map(exercises.map((e) => [e.id, e])), [exercises]);
  const baselines = useMemo(() => latestEvaluationBaselines(entries, date), [entries, date]);

  // Pre-populate with the user's top 4 most-trained weighted strength exercises (or sensible defaults)
  const initialRows = useMemo<EvalRow[]>(() => {
    const counts = new Map<string, number>();
    for (const tr of entries) {
      if (tr.kind === 'strength' && tr.sets?.some((s) => s.weightKg > 0)) {
        counts.set(tr.exerciseId, (counts.get(tr.exerciseId) ?? 0) + 1);
      }
    }
    const topIds = [...counts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 5)
      .map(([id]) => id)
      .filter((id) => byId.has(id));
    const seed = topIds.length >= 2 ? topIds : DEFAULT_EVAL_EXERCISES.filter((id) => byId.has(id)).slice(0, 4);
    return seed.map((exerciseId) => ({ exerciseId, weightKg: '', reps: '8' }));
  }, [entries, byId]);

  const [rows, setRows] = useState<EvalRow[]>(initialRows);
  const [addExId, setAddExId] = useState<string>('');

  const updateRow = (idx: number, patch: Partial<EvalRow>) => {
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, ...patch } : r)));
  };

  const removeRow = (idx: number) => {
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const addExerciseRow = () => {
    if (!addExId || rows.some((r) => r.exerciseId === addExId)) return;
    setRows((prev) => [...prev, { exerciseId: addExId, weightKg: '', reps: '8' }]);
    setAddExId('');
  };

  const validRows = rows.filter((r) => Number(r.weightKg) > 0 && Number(r.reps) >= 1);

  const saveAll = () => {
    if (!validRows.length) return;
    const time = nowHHMM();
    for (const row of validRows) {
      const ex = byId.get(row.exerciseId);
      if (!ex) continue;
      const w = Number(row.weightKg);
      const reps = Math.round(Number(row.reps));
      const sets = [{ reps, weightKg: w, rir: 1 }];
      const { kcal, netKcal } = estimateActivity({
        exercise: ex,
        minutes: 4,
        weightKg: weightKgUser,
        sets,
      });
      addTraining({
        id: uid(),
        date,
        time,
        exerciseId: ex.id,
        exerciseName: ex.name,
        kind: 'strength',
        durationMin: 4,
        sets,
        kcal,
        netKcal,
        evaluation: true,
        notes: t('Monthly evaluation · est. 1RM {v} kg', { v: fmt(estimateE1rm(w, reps), 1) }),
      });
    }
    confirmAction(t('Evaluation saved ({n} lifts)', { n: validRows.length }));
    onClose();
  };

  return (
    <Sheet
      title={t('Monthly strength evaluation')}
      onClose={onClose}
      footer={
        <button className="btn primary block" disabled={!validRows.length} onClick={saveAll}>
          {validRows.length
            ? t('Save evaluation ({n} lifts)', { n: validRows.length })
            : t('Enter at least 1 lift')}
        </button>
      }
    >
      <div className="stack">
        <div className="notice small">
          <strong>{t('Safe submaximal protocol:')}</strong>{' '}
          {t('Warm up well, then log 1 clean set of 5–10 reps (leave 1–2 reps in reserve). Never attempt a 1-rep max — we estimate your 1RM safely to score future training intensity.')}
        </div>

        {baselines.lastEvalDate && (
          <div className="tiny muted">
            {t('Last evaluation: {d}', { d: prettyDate(baselines.lastEvalDate) })}
          </div>
        )}

        {rows.map((row, idx) => {
          const ex = byId.get(row.exerciseId);
          if (!ex) return null;
          const prevE1rm = baselines.e1rmByExercise.get(row.exerciseId);
          const est = estimateE1rm(Number(row.weightKg), Number(row.reps));
          return (
            <div key={row.exerciseId} className="card" style={{ marginBottom: 0, padding: 12 }}>
              <div className="row between" style={{ marginBottom: 8, gap: 8 }}>
                <div>
                  <div style={{ fontWeight: 600 }}>{t(ex.name)}</div>
                  {prevE1rm ? (
                    <div className="tiny muted num">{t('Previous est. 1RM: {v} kg', { v: fmt(prevE1rm, 1) })}</div>
                  ) : null}
                </div>
                <button
                  type="button"
                  className="btn ghost danger tiny"
                  style={{ minHeight: 0, padding: '2px 6px', fontSize: 15, lineHeight: 1 }}
                  aria-label={t('Remove')}
                  onClick={() => removeRow(idx)}
                >
                  ×
                </button>
              </div>
              <div className="grid2" style={{ gap: 8 }}>
                <label className="field">
                  {t('Weight (kg)')}
                  <input
                    className="input num"
                    type="number"
                    inputMode="decimal"
                    step="any"
                    min={0}
                    placeholder="0"
                    value={row.weightKg}
                    onChange={(e) => updateRow(idx, { weightKg: e.target.value })}
                  />
                </label>
                <label className="field">
                  {t('Clean reps (5–10)')}
                  <input
                    className="input num"
                    type="number"
                    inputMode="numeric"
                    min={1}
                    max={20}
                    placeholder="8"
                    value={row.reps}
                    onChange={(e) => updateRow(idx, { reps: e.target.value })}
                  />
                </label>
              </div>
              {est > 0 && (
                <div className="tiny num" style={{ marginTop: 8, color: 'var(--good)', fontWeight: 600 }}>
                  {t('Estimated 1RM: {v} kg', { v: fmt(est, 1) })}
                  {prevE1rm && est > prevE1rm ? ` (+${fmt(est - prevE1rm, 1)} kg)` : ''}
                </div>
              )}
            </div>
          );
        })}

        <div className="row" style={{ gap: 8 }}>
          <select
            className="input"
            value={addExId}
            onChange={(e) => setAddExId(e.target.value)}
            aria-label={t('Add exercise to evaluate')}
          >
            <option value="">{t('Add another exercise…')}</option>
            {strengthExercises
              .filter((e) => !rows.some((r) => r.exerciseId === e.id))
              .map((e) => (
                <option key={e.id} value={e.id}>{t(e.name)}</option>
              ))}
          </select>
          <button type="button" className="btn" disabled={!addExId} onClick={addExerciseRow}>
            + {t('Add')}
          </button>
        </div>
      </div>
    </Sheet>
  );
}
