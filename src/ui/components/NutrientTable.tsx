import { NUTRIENTS, fmt, personalizedTarget, type NutrientGroup, type Nutrients } from '../../domain/nutrients';
import type { Profile } from '../../domain/types';
import { t } from '../../i18n';

const GROUP_LABEL: Record<NutrientGroup, string> = {
  energy: t('Energy'), macro: t('Macronutrients'), detail: t('Fats, sugars & fiber'), mineral: t('Minerals'), vitamin: t('Vitamins'), other: t('Other'),
};

export function NutrientTable({ n, showEmpty = false, profile, highlightLow = false }: { n: Nutrients; showEmpty?: boolean; profile?: Pick<Profile, 'sex' | 'birthYear'>; highlightLow?: boolean }) {
  const rows: JSX.Element[] = [];
  let lastGroup: NutrientGroup | null = null;
  for (const def of NUTRIENTS) {
    const v = n[def.key];
    if (v == null && !showEmpty) continue;
    if (def.group !== lastGroup) {
      rows.push(<tr className="group" key={`g-${def.group}`}><td colSpan={3}>{GROUP_LABEL[def.group]}</td></tr>);
      lastGroup = def.group;
    }
    const target = personalizedTarget(def.key, profile);
    const pct = target && v != null ? Math.round((v / target) * 100) : undefined;
    const overUl = def.ul != null && v != null && v > def.ul;
    const isLow = highlightLow && pct != null && pct < 70 && (def.group === 'mineral' || def.group === 'vitamin') && def.key !== 'sodium';
    const dp = def.unit === 'g' || def.unit === 'kcal' ? (v != null && v < 10 ? 1 : 0) : v != null && v < 1 ? 2 : v != null && v < 10 ? 1 : 0;
    rows.push(
      <tr key={def.key}>
        <td>{def.label}</td>
        <td style={overUl ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>{v == null ? '—' : `${fmt(v, dp)} ${def.unit}`}</td>
        <td style={overUl ? { color: 'var(--danger)', fontWeight: 600 } : isLow ? { color: 'var(--accent)' } : undefined}>
          {overUl ? `${pct != null ? `${pct}% · ` : ''}${t('High')}` : pct != null ? `${pct}%` : ''}
        </td>
      </tr>,
    );
  }
  return (
    <table className="ntable">
      <tbody>{rows}</tbody>
    </table>
  );
}
