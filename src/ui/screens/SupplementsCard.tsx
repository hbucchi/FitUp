import { useState } from 'react';
import { SUGGESTED_SUPPLEMENTS } from '../../domain/types';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { IconPlus } from '../components/Icons';
import { t } from '../../i18n';

export function SupplementsSheet({ onClose }: { onClose: () => void }) {
  const supplements = useStore((s) => s.supplements ?? []);
  const saveSupplement = useStore((s) => s.saveSupplement);
  const removeSupplement = useStore((s) => s.removeSupplement);
  const [name, setName] = useState('');
  const [dose, setDose] = useState('');
  const [timing, setTiming] = useState('');
  const [reminderTime, setReminderTime] = useState('');

  const add = () => {
    const n = name.trim();
    if (!n) return;
    saveSupplement({
      id: uid(),
      name: n,
      dose: dose.trim() || '1×',
      timing: timing.trim() || undefined,
      reminderTime: reminderTime || undefined,
    });
    setName('');
    setDose('');
    setTiming('');
    setReminderTime('');
  };

  const unused = SUGGESTED_SUPPLEMENTS.filter((s) => !supplements.some((x) => x.name.toLowerCase() === s.name.toLowerCase() || x.name.toLowerCase() === t(s.name).toLowerCase()));

  return (
    <Sheet title={t('Supplements & medications')} onClose={onClose} footer={<button className="btn primary block" onClick={onClose}>{t('Done')}</button>}>
      <div className="stack">
        <div className="stack" style={{ gap: 8 }}>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t('e.g. Creatine, Pitavastatin, Vitamin D…')} />
          <div className="grid2">
            <input className="input" value={dose} onChange={(e) => setDose(e.target.value)} placeholder={t('Dose (e.g. 5 g)')} />
            <input className="input" value={timing} onChange={(e) => setTiming(e.target.value)} placeholder={t('Timing (optional)')} />
          </div>
          <label className="field">
            <span className="tiny muted">{t('Daily reminder time (optional)')}</span>
            <input className="input num" type="time" value={reminderTime} onChange={(e) => setReminderTime(e.target.value)} />
          </label>
          <button type="button" className="btn primary block" disabled={!name.trim()} onClick={add}>
            <IconPlus /> {t('Add supplement')}
          </button>
        </div>

        {unused.length > 0 && (
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Evidence-based starters')}</div>
            <div className="chips">
              {unused.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className="chip"
                  onClick={() => saveSupplement({ id: uid(), name: t(s.name), dose: s.dose, timing: s.timing ? t(s.timing) : undefined })}
                >
                  + {t(s.name)} ({s.dose})
                </button>
              ))}
            </div>
          </div>
        )}

        {supplements.length > 0 && (
          <div>
            <div className="eyebrow" style={{ marginBottom: 6 }}>{t('Your protocol')}</div>
            <ul className="list">
              {supplements.map((s) => (
                <li key={s.id} className="row between" style={{ padding: '8px 0', borderTop: '1px solid var(--line)', gap: 8 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 500 }}>{s.name}</div>
                    <div className="tiny muted">{[s.dose, s.timing].filter(Boolean).join(' · ')}</div>
                  </div>
                  <input
                    className="input num"
                    type="time"
                    aria-label={t('Reminder time for {name}', { name: s.name })}
                    value={s.reminderTime ?? ''}
                    onChange={(e) => saveSupplement({ ...s, reminderTime: e.target.value || undefined })}
                    style={{ width: 98, minHeight: 34, padding: '4px 8px', fontSize: 12.5 }}
                  />
                  <button type="button" className="btn ghost danger tiny" onClick={() => removeSupplement(s.id)}>{t('Delete')}</button>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </Sheet>
  );
}

export function SupplementsCard({ date }: { date: string }) {
  const supplements = useStore((s) => s.supplements ?? []);
  const logs = useStore((s) => s.supplementLogs ?? []);
  const toggleSupplement = useStore((s) => s.toggleSupplement);
  const saveSupplement = useStore((s) => s.saveSupplement);
  const [open, setOpen] = useState(false);

  const takenSet = new Set(logs.find((l) => l.date === date)?.taken ?? []);
  const doneCount = supplements.filter((s) => takenSet.has(s.id)).length;

  return (
    <>
      <section className="card flush" aria-label={t('Supplements')}>
        <div className="meal-head">
          <div>
            <h2 className="h-section">{t('Supplements')}</h2>
            {supplements.length > 0 && <div className="tiny muted num">{t('{a}/{b} done', { a: doneCount, b: supplements.length })}</div>}
          </div>
          <button className="btn ghost" onClick={() => setOpen(true)}>{supplements.length > 0 ? t('Manage') : <IconPlus />}</button>
        </div>
        {supplements.length === 0 ? (
          <div style={{ padding: '0 16px 14px' }}>
            <div className="chips">
              {SUGGESTED_SUPPLEMENTS.map((s) => (
                <button
                  key={s.name}
                  type="button"
                  className="chip"
                  onClick={() => saveSupplement({ id: uid(), name: t(s.name), dose: s.dose, timing: s.timing ? t(s.timing) : undefined })}
                >
                  + {t(s.name)}
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="chips" style={{ padding: '0 16px 14px' }}>
            {supplements.map((s) => {
              const taken = takenSet.has(s.id);
              return (
                <button key={s.id} type="button" className="chip" aria-pressed={taken} onClick={() => toggleSupplement(date, s.id)}>
                  {taken ? '✓ ' : ''}{s.name} <span className="tiny muted">{s.dose}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
      {open && <SupplementsSheet onClose={() => setOpen(false)} />}
    </>
  );
}
