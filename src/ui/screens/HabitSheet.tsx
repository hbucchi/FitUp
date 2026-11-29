import { useState } from 'react';
import type { Habit } from '../../domain/types';
import { SUGGESTED_HABITS } from '../../domain/types';
import { addDays } from '../../domain/programs';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { IconPlus } from '../components/Icons';
import { t } from '../../i18n';

export function HabitSheet({ onClose }: { onClose: () => void }) {
  const habits = useStore((s) => s.habits ?? []);
  const saveHabit = useStore((s) => s.saveHabit);
  const removeHabit = useStore((s) => s.removeHabit);
  const [name, setName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const add = (raw: string) => {
    const clean = raw.trim();
    if (!clean) return;
    if (habits.some((h) => h.name.toLowerCase() === clean.toLowerCase())) return;
    saveHabit({ id: uid(), name: clean, createdAt: new Date().toISOString() });
    setName('');
  };

  const commitEdit = (h: Habit) => {
    const clean = editName.trim();
    if (clean && clean !== h.name) saveHabit({ ...h, name: clean });
    setEditingId(null);
  };

  const unusedSuggestions = SUGGESTED_HABITS.filter((s) => {
    const label = t(s).toLowerCase();
    return !habits.some((h) => h.name.toLowerCase() === label || h.name.toLowerCase() === s.toLowerCase());
  });

  return (
    <Sheet
      title={t('Habits')}
      onClose={onClose}
      footer={<button className="btn primary block" onClick={onClose}>{t('Done')}</button>}
    >
      <div className="stack">
        <form
          className="row"
          style={{ gap: 8 }}
          onSubmit={(e) => {
            e.preventDefault();
            add(name);
          }}
        >
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('e.g. Skincare, massage, reading…')}
            aria-label={t('New habit')}
          />
          <button type="submit" className="btn primary" disabled={!name.trim()} style={{ flexShrink: 0 }}>
            <IconPlus /> {t('Add')}
          </button>
        </form>

        {unusedSuggestions.length > 0 && (
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Suggestions')}</div>
            <div className="chips">
              {unusedSuggestions.map((s) => (
                <button key={s} type="button" className="chip" onClick={() => add(t(s))}>
                  + {t(s)}
                </button>
              ))}
            </div>
          </div>
        )}

        {habits.length > 0 && (
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Your habits')}</div>
            <ul className="list">
              {habits.map((h) => (
                <li key={h.id} className="row between" style={{ padding: '8px 0', borderTop: '1px solid var(--line)', gap: 8 }}>
                  {editingId === h.id ? (
                    <form
                      className="row"
                      style={{ flex: 1, gap: 6 }}
                      onSubmit={(e) => {
                        e.preventDefault();
                        commitEdit(h);
                      }}
                    >
                      <input
                        className="input"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        autoFocus
                        style={{ minHeight: 36, padding: '6px 10px' }}
                      />
                      <button type="submit" className="btn ghost">{t('Save')}</button>
                    </form>
                  ) : (
                    <>
                      <span style={{ flex: 1, fontWeight: 500 }}>{h.name}</span>
                      <button
                        type="button"
                        className="btn ghost tiny"
                        onClick={() => {
                          setEditingId(h.id);
                          setEditName(h.name);
                        }}
                      >
                        {t('Edit')}
                      </button>
                      <button
                        type="button"
                        className="btn ghost danger tiny"
                        onClick={() => removeHabit(h.id)}
                      >
                        {t('Delete')}
                      </button>
                    </>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function HabitsCard({ date, compact = false }: { date: string; compact?: boolean }) {
  const habits = useStore((s) => s.habits ?? []);
  const habitLogs = useStore((s) => s.habitLogs ?? []);
  const toggleHabit = useStore((s) => s.toggleHabit);
  const saveHabit = useStore((s) => s.saveHabit);
  const [manage, setManage] = useState(false);

  const dayLog = habitLogs.find((l) => l.date === date);
  const doneSet = new Set(dayLog?.done ?? []);
  const doneCount = habits.filter((h) => doneSet.has(h.id)).length;
  const last7 = Array.from({ length: 7 }, (_, i) => addDays(date, i - 6));

  if (compact && habits.length === 0) return null;

  return (
    <>
      <section className="card flush" aria-label={t('Habits')}>
        <div className="meal-head">
          <div>
            <h2 className="h-section">{t('Habits')}</h2>
            {habits.length > 0 && (
              <div className="tiny muted num">{t('{a}/{b} done', { a: doneCount, b: habits.length })}</div>
            )}
          </div>
          <button className="btn ghost" onClick={() => setManage(true)} aria-label={t('Manage habits')}>
            {habits.length > 0 ? t('Manage') : <IconPlus />}
          </button>
        </div>

        {habits.length === 0 ? (
          <div style={{ padding: '0 16px 14px' }}>
            <p className="small muted" style={{ margin: '0 0 10px' }}>
              {t('Track daily routines like skincare, massages or stretching.')}
            </p>
            <div className="chips">
              {SUGGESTED_HABITS.map((s) => (
                <button
                  key={s}
                  type="button"
                  className="chip"
                  onClick={() => saveHabit({ id: uid(), name: t(s), createdAt: new Date().toISOString() })}
                >
                  + {t(s)}
                </button>
              ))}
              <button type="button" className="chip" onClick={() => setManage(true)}>
                + {t('Custom')}
              </button>
            </div>
          </div>
        ) : compact ? (
          <div className="chips" style={{ padding: '0 16px 14px' }}>
            {habits.map((h) => {
              const checked = doneSet.has(h.id);
              return (
                <button
                  key={h.id}
                  type="button"
                  className="chip"
                  aria-pressed={checked}
                  onClick={() => toggleHabit(date, h.id)}
                >
                  {checked ? '✓ ' : ''}{h.name}
                </button>
              );
            })}
          </div>
        ) : (
          <ul className="list">
            {habits.map((h) => {
              const checked = doneSet.has(h.id);
              const weekHits = last7.filter((d) => habitLogs.find((l) => l.date === d)?.done.includes(h.id)).length;
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    className="list-item"
                    role="checkbox"
                    aria-checked={checked}
                    onClick={() => toggleHabit(date, h.id)}
                  >
                    <span
                      aria-hidden
                      style={{
                        width: 22,
                        height: 22,
                        borderRadius: '50%',
                        border: `1.5px solid ${checked ? 'var(--good)' : 'var(--line)'}`,
                        background: checked ? 'var(--good)' : 'transparent',
                        color: '#fff',
                        display: 'inline-grid',
                        placeItems: 'center',
                        fontSize: 13,
                        fontWeight: 700,
                        flexShrink: 0,
                      }}
                    >
                      {checked ? '✓' : ''}
                    </span>
                    <div className="main">
                      <div className="title" style={{ color: checked ? 'var(--muted)' : undefined, textDecoration: checked ? 'line-through' : undefined }}>
                        {h.name}
                      </div>
                      <div className="sub">{t('{n}/7 days', { n: weekHits })}</div>
                    </div>
                    <div className="row" style={{ gap: 3 }} aria-hidden>
                      {last7.map((d) => {
                        const hit = habitLogs.find((l) => l.date === d)?.done.includes(h.id);
                        return (
                          <span
                            key={d}
                            style={{
                              width: 6,
                              height: 6,
                              borderRadius: '50%',
                              background: hit ? 'var(--good)' : 'var(--line)',
                            }}
                          />
                        );
                      })}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      {manage && <HabitSheet onClose={() => setManage(false)} />}
    </>
  );
}
