import { useMemo, useState } from 'react';
import type { PlannedExercise, PlannedSession } from '../../domain/types';
import {
  coverageForExercises,
  EQUIPMENT_FILTERS,
  MUSCLE_GROUPS,
  rankExercisesForGroups,
  type MuscleGroupId,
} from '../../domain/muscles';
import { todayISO } from '../../domain/dates';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { Expandable, MorphIcon } from '../components/Motion';
import { useExercises } from './TrainingLog';
import { t } from '../../i18n';

interface PickedItem {
  exerciseId: string;
  sets: number;
}

export function CustomWorkoutSheet({
  date = todayISO(),
  onClose,
  onStart,
}: {
  date?: string;
  onClose: () => void;
  onStart: (sessionId: string) => void;
}) {
  const exercises = useExercises();
  const profile = useStore((s) => s.profile);
  const setProfile = useStore((s) => s.setProfile);
  const excludedEquipment = profile?.excludedEquipment ?? [];
  const toggleEquipment = (eq: string) => {
    if (!profile) return;
    const next = excludedEquipment.includes(eq)
      ? excludedEquipment.filter((x) => x !== eq)
      : [...excludedEquipment, eq];
    setProfile({ ...profile, excludedEquipment: next });
  };
  const addPlannedSession = useStore((s) => s.addPlannedSession);
  const [selectedGroups, setSelectedGroups] = useState<MuscleGroupId[]>(['biceps']);
  const [picked, setPicked] = useState<PickedItem[]>([]);
  const [title, setTitle] = useState('');
  const [showEquipFilter, setShowEquipFilter] = useState(false);
  const [checklistOpen, setChecklistOpen] = useState(false);

  const toggleGroup = (g: MuscleGroupId) => {
    setSelectedGroups((prev) =>
      prev.includes(g) ? (prev.length > 1 ? prev.filter((x) => x !== g) : prev) : [...prev, g],
    );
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

  const defaultTitle = useMemo(() => {
    const names = selectedGroups
      .map((id) => t(MUSCLE_GROUPS.find((g) => g.id === id)?.label ?? id))
      .join(' + ');
    return `${t('Custom')} · ${names}`;
  }, [selectedGroups]);

  const saveAndStart = () => {
    if (!picked.length) return;
    const byId = new Map(exercises.map((e) => [e.id, e]));
    const plannedExercises: PlannedExercise[] = picked.flatMap((p) => {
      const ex = byId.get(p.exerciseId);
      if (!ex) return [];
      const item: PlannedExercise = {
        exerciseId: ex.id,
        name: ex.name,
        kind: 'compound',
        sets: p.sets,
        repsMin: 8,
        repsMax: 12,
        rir: 2,
        restSec: 90,
      };
      return [item];
    });

    const session: PlannedSession = {
      id: `custom-${uid()}`,
      planId: 'custom',
      date,
      week: 1,
      order: 0,
      title: title.trim() || defaultTitle,
      focus: 'moderate',
      phase: 'accumulation',
      exercises: plannedExercises,
      status: 'planned',
    };
    addPlannedSession(session);
    onStart(session.id);
  };

  return (
    <Sheet
      title={t('Custom workout')}
      onClose={onClose}
      footer={
        <button className="btn primary block" disabled={!picked.length} onClick={saveAndStart}>
          {picked.length
            ? t('Start workout ({n} exercises)', { n: picked.length })
            : t('Select exercises to start')}
        </button>
      }
    >
      <div className="stack">
        {/* Sticky Collapsible Muscle Coverage Checklist at the top */}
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
                      ? {
                          borderColor: 'var(--good)',
                          color: 'var(--good)',
                          background: 'color-mix(in srgb, var(--good) 12%, transparent)',
                          fontWeight: 600,
                        }
                      : level === 'medium'
                        ? {
                            borderColor: 'var(--accent)',
                            color: 'var(--accent)',
                            background: 'color-mix(in srgb, var(--accent) 10%, transparent)',
                          }
                        : level === 'low'
                          ? {
                              borderColor: 'var(--line)',
                              color: 'var(--ink-2)',
                              opacity: 0.9,
                            }
                          : { opacity: 0.6 };
                  return (
                    <span
                      key={part.id}
                      className="chip"
                      style={{ padding: '4px 9px', fontSize: 12, cursor: 'default', ...style }}
                    >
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

        {/* Target Muscle Group Selector */}
        <div>
          <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Target muscle groups')}</div>
          <div className="chips">
            {MUSCLE_GROUPS.map((g) => (
              <button
                key={g.id}
                type="button"
                className="chip"
                aria-pressed={selectedGroups.includes(g.id)}
                onClick={() => toggleGroup(g.id)}
              >
                {t(g.label)}
              </button>
            ))}
          </div>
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

        {/* Optional Workout Title */}
        <label className="field">
          {t('Workout name (optional)')}
          <input
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={defaultTitle}
          />
        </label>

        {/* Ranked Exercise List (most beneficial first, alphabetical on ties) */}
        <div>
          <div className="row between" style={{ marginBottom: 6 }}>
            <div className="eyebrow">{t('Exercises (most beneficial first)')}</div>
            <span className="tiny muted num">{t('{n} selected', { n: picked.length })}</span>
          </div>
          <ul className="list" style={{ borderTop: '1px solid var(--line)' }}>
            {ranked.map(({ exercise, highHits, mediumHits, lowHits, benefitScore }) => {
              const sel = picked.find((p) => p.exerciseId === exercise.id);
              const isBest = !sel && benefitScore > 0 && benefitScore === topBenefit;
              return (
                <li
                  key={exercise.id}
                  style={{
                    padding: '10px 0',
                    borderBottom: '1px solid var(--line)',
                  }}
                >
                  <div className="row between" style={{ gap: 10, alignItems: 'flex-start' }}>
                    <button
                      type="button"
                      className="btn ghost"
                      style={{
                        flex: 1,
                        padding: 0,
                        minHeight: 0,
                        justifyContent: 'flex-start',
                        textAlign: 'left',
                        flexDirection: 'column',
                        alignItems: 'flex-start',
                        gap: 3,
                      }}
                      onClick={() => toggleExercise(exercise.id)}
                    >
                      <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 600, color: sel ? 'var(--accent)' : 'var(--ink)' }}>
                          {sel ? '✓ ' : ''}{t(exercise.name)}
                        </span>
                        {isBest && (
                          <span className="badge sea" style={{ fontSize: 10.5, padding: '1px 6px' }}>
                            {t('Best next')}
                          </span>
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
                      <div className="row" style={{ gap: 4, flexShrink: 0 }}>
                        <button
                          type="button"
                          className="chip"
                          style={{ padding: '3px 8px', fontSize: 12 }}
                          onClick={() => adjustSets(exercise.id, -1)}
                          aria-label={t('Fewer sets')}
                        >
                          −
                        </button>
                        <span className="tiny num" style={{ minWidth: 42, textAlign: 'center', fontWeight: 600 }}>
                          {sel.sets} {t('sets')}
                        </span>
                        <button
                          type="button"
                          className="chip"
                          style={{ padding: '3px 8px', fontSize: 12 }}
                          onClick={() => adjustSets(exercise.id, 1)}
                          aria-label={t('More sets')}
                        >
                          +
                        </button>
                        <button
                          type="button"
                          className="btn ghost danger tiny"
                          style={{ minHeight: 0, padding: '2px 6px', fontSize: 15, lineHeight: 1 }}
                          aria-label={t('Remove')}
                          onClick={() => toggleExercise(exercise.id)}
                        >
                          ×
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        className="chip"
                        style={{ padding: '4px 10px', fontSize: 12, flexShrink: 0 }}
                        onClick={() => toggleExercise(exercise.id)}
                      >
                        + {t('Add')}
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </Sheet>
  );
}
