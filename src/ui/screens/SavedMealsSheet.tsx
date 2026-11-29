import { useState } from 'react';
import type { FoodEntry, Meal, SavedMeal } from '../../domain/types';
import { MEAL_LABEL } from '../../domain/types';
import { fmt, sumNutrients } from '../../domain/nutrients';
import { nowHHMM } from '../../domain/dates';
import { uid, useStore } from '../../data/store';
import { Sheet } from '../components/Sheet';
import { MacroLine } from '../components/Macros';
import { t } from '../../i18n';

export function SavedMealsSheet({ date, meal, onClose }: { date: string; meal: Meal; onClose: () => void }) {
  const savedMeals = useStore((s) => s.savedMeals ?? []);
  const addFoodEntries = useStore((s) => s.addFoodEntries);
  const removeSavedMeal = useStore((s) => s.removeSavedMeal);
  const [servings, setServings] = useState<Record<string, number>>({});

  const logMeal = (m: SavedMeal) => {
    const mult = (servings[m.id] ?? 1) / Math.max(1, m.servings);
    const time = nowHHMM();
    const entries: FoodEntry[] = m.items.map((it) => {
      const scaled: Record<string, number> = {};
      for (const [k, v] of Object.entries(it.nutrients)) if (v != null) scaled[k] = v * mult;
      return {
        id: uid(),
        date,
        time,
        meal,
        foodId: it.foodId,
        foodName: it.foodName,
        quantity: Math.round(it.quantity * mult * 100) / 100,
        unit: it.unit,
        grams: it.grams * mult,
        nutrients: scaled,
        via: 'manual',
      };
    });
    addFoodEntries(entries);
    onClose();
  };

  return (
    <Sheet title={`${t('Saved meals')} · ${MEAL_LABEL[meal]}`} onClose={onClose}>
      {savedMeals.length === 0 ? (
        <p className="muted small" style={{ margin: 0 }}>
          {t('No saved meals yet. Log a meal in your diary and tap “Save meal” to reuse it in one tap.')}
        </p>
      ) : (
        <div className="stack">
          {savedMeals.map((m) => {
            const tot = sumNutrients(m.items.map((i) => i.nutrients));
            const perServing = {
              kcal: (tot.kcal ?? 0) / Math.max(1, m.servings),
              protein: (tot.protein ?? 0) / Math.max(1, m.servings),
              carbs: (tot.carbs ?? 0) / Math.max(1, m.servings),
              fat: (tot.fat ?? 0) / Math.max(1, m.servings),
            };
            const qty = servings[m.id] ?? 1;
            return (
              <div key={m.id} className="card" style={{ marginBottom: 0 }}>
                <div className="row between" style={{ marginBottom: 4 }}>
                  <div style={{ fontWeight: 600 }}>{m.name}</div>
                  <button className="btn ghost danger tiny" style={{ minHeight: 0, padding: '2px 6px' }} onClick={() => removeSavedMeal(m.id)}>{t('Delete')}</button>
                </div>
                <div className="tiny muted" style={{ marginBottom: 8 }}>
                  {t('{n} items', { n: m.items.length })} · {Math.round(perServing.kcal * qty)} kcal · <MacroLine n={{ protein: perServing.protein * qty, carbs: perServing.carbs * qty, fat: perServing.fat * qty }} />
                </div>
                <div className="row between" style={{ gap: 8 }}>
                  <div className="row" style={{ gap: 6 }}>
                    <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setServings((s) => ({ ...s, [m.id]: Math.max(0.5, qty - 0.5) }))}>−</button>
                    <span className="small num">{fmt(qty, qty % 1 ? 1 : 0)} ×</span>
                    <button type="button" className="icon-btn" style={{ width: 32, height: 32 }} onClick={() => setServings((s) => ({ ...s, [m.id]: qty + 0.5 }))}>+</button>
                  </div>
                  <button type="button" className="btn primary" style={{ minHeight: 36, padding: '6px 14px' }} onClick={() => logMeal(m)}>{t('Log')}</button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </Sheet>
  );
}
