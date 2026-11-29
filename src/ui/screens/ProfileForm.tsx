import { useState } from 'react';
import type { ActivityLevel, Allergen, DietType, Goal, Profile, Sex } from '../../domain/types';
import { ALLERGENS } from '../../domain/types';
import { ACTIVITY_LABEL, GOAL_LABEL } from '../../domain/metrics';
import { NumberField, Segmented } from '../components/Fields';
import { t } from '../../i18n';

type Draft = Omit<Profile, 'createdAt' | 'heightCm' | 'weightKg' | 'bodyFatPct' | 'birthYear'> & {
  heightCm: number | ''; weightKg: number | ''; bodyFatPct: number | ''; birthYear: number | '';
};

const BF_GUIDE: Record<Sex, string> = {
  male: t('Visible abs ≈ 10–12% · athletic 13–17% · average 18–25%'),
  female: t('Visible abs ≈ 16–19% · athletic 20–24% · average 25–32%'),
};

const DIET_LABEL: Record<DietType, string> = {
  omnivore: t('Omnivore'),
  vegetarian: t('Vegetarian'),
  vegan: t('Vegan'),
  pescatarian: t('Pescatarian'),
};

const ALLERGEN_LABEL: Record<Allergen, string> = {
  dairy: t('Dairy'),
  gluten: t('Gluten'),
  nuts: t('Nuts'),
  soy: t('Soy'),
  eggs: t('Eggs'),
  shellfish: t('Shellfish'),
};

export function ProfileForm({ initial, submitLabel, onSubmit }: {
  initial?: Profile; submitLabel: string; onSubmit: (p: Profile) => void;
}) {
  const [d, setD] = useState<Draft>({
    name: initial?.name ?? '',
    sex: initial?.sex ?? 'male',
    birthYear: initial?.birthYear ?? '',
    heightCm: initial?.heightCm ?? '',
    weightKg: initial?.weightKg ?? '',
    bodyFatPct: initial?.bodyFatPct ?? '',
    activity: initial?.activity ?? 'moderate',
    goal: initial?.goal ?? 'recomp',
    diet: initial?.diet ?? 'omnivore',
    allergens: initial?.allergens ?? [],
    cycleTracking: initial?.cycleTracking ?? false,
    cycleStarts: initial?.cycleStarts,
    equipment: initial?.equipment,
    rankPauseUntil: initial?.rankPauseUntil,
  });
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setD((x) => ({ ...x, [k]: v }));
  const toggleAllergen = (a: Allergen) => {
    const cur = d.allergens ?? [];
    set('allergens', cur.includes(a) ? cur.filter((x) => x !== a) : [...cur, a]);
  };
  const year = new Date().getFullYear();

  const errors: string[] = [];
  if (d.heightCm === '' || d.heightCm < 120 || d.heightCm > 230) errors.push(t('Height should be between 120 and 230 cm.'));
  if (d.weightKg === '' || d.weightKg < 30 || d.weightKg > 300) errors.push(t('Weight should be between 30 and 300 kg.'));
  if (d.bodyFatPct === '' || d.bodyFatPct < 3 || d.bodyFatPct > 60) errors.push(t('Body fat should be between 3% and 60%.'));
  if (d.birthYear === '' || d.birthYear < year - 100 || d.birthYear > year - 13) errors.push(t('Enter a valid birth year (13+).'));
  const [touched, setTouched] = useState(false);

  return (
    <form
      className="stack"
      onSubmit={(e) => {
        e.preventDefault();
        setTouched(true);
        if (errors.length) return;
        onSubmit({
          ...d,
          name: d.name.trim(),
          birthYear: Number(d.birthYear),
          heightCm: Number(d.heightCm),
          weightKg: Number(d.weightKg),
          bodyFatPct: Number(d.bodyFatPct),
          createdAt: initial?.createdAt ?? new Date().toISOString(),
        });
      }}
    >
      <label className="field">
        {t('Name')}
        <input className="input" value={d.name} onChange={(e) => set('name', e.target.value)} placeholder={t('How should we call you?')} autoComplete="given-name" />
      </label>
      <div className="field">
        <span>{t('Sex')}</span>
        <Segmented<Sex> value={d.sex} onChange={(v) => set('sex', v)} label={t('Sex')}
          options={[{ value: 'male', label: t('Male') }, { value: 'female', label: t('Female') }]} />
      </div>
      <div className="grid2">
        <NumberField label={t('Birth year')} value={d.birthYear} onChange={(v) => set('birthYear', v)} step={1} placeholder="1995" />
        <NumberField label={t('Height')} value={d.heightCm} onChange={(v) => set('heightCm', v)} suffix="cm" placeholder="178" />
        <NumberField label={t('Weight')} value={d.weightKg} onChange={(v) => set('weightKg', v)} suffix="kg" placeholder="78" />
        <NumberField label={t('Body fat (estimate)')} value={d.bodyFatPct} onChange={(v) => set('bodyFatPct', v)} suffix="%" placeholder="18" />
      </div>
      <p className="tiny muted" style={{ margin: '-4px 0 0' }}>{BF_GUIDE[d.sex]}</p>
      <label className="field">
        {t('Activity')}
        <select className="input" value={d.activity} onChange={(e) => set('activity', e.target.value as ActivityLevel)}>
          {Object.entries(ACTIVITY_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="field">
        {t('Current focus')}
        <select className="input" value={d.goal} onChange={(e) => set('goal', e.target.value as Goal)}>
          {Object.entries(GOAL_LABEL).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
        </select>
      </label>
      <label className="field">
        {t('Diet')}
        <select className="input" value={d.diet ?? 'omnivore'} onChange={(e) => set('diet', e.target.value as DietType)}>
          {(Object.keys(DIET_LABEL) as DietType[]).map((k) => <option key={k} value={k}>{DIET_LABEL[k]}</option>)}
        </select>
      </label>
      <div className="field">
        <span>{t('Allergens / exclusions')}</span>
        <div className="chips">
          {ALLERGENS.map((a) => (
            <button key={a} type="button" className="chip" aria-pressed={(d.allergens ?? []).includes(a)} onClick={() => toggleAllergen(a)}>
              {ALLERGEN_LABEL[a]}
            </button>
          ))}
        </div>
      </div>
      {d.sex === 'female' && (
        <label className="row between" style={{ padding: '4px 0' }}>
          <span className="small">{t('Track menstrual cycle in Wellbeing')}</span>
          <input type="checkbox" checked={!!d.cycleTracking} onChange={(e) => set('cycleTracking', e.target.checked)} />
        </label>
      )}
      {touched && errors.length > 0 && <div className="error">{errors.map((e) => <div key={e}>{e}</div>)}</div>}
      <button className="btn primary block" type="submit">{submitLabel}</button>
    </form>
  );
}
