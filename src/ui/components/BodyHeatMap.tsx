import { useState } from 'react';
import type { MuscleHeatEntry, MuscleHeatStatus } from '../../domain/analytics';
import type { MuscleGroupId } from '../../domain/muscles';
import { prettyDate } from '../../domain/dates';
import { Expandable } from './Motion';
import { t } from '../../i18n';

const STATUS_COLOR: Record<MuscleHeatStatus, string> = {
  green: '#22c55e',
  amber: '#f59e0b',
  red: '#ef4444',
};

/**
 * Interactive SVG overlay coordinates aligned to /body-map.jpg (400×300 viewBox):
 * Front figure centered at x ≈ 101, Back figure centered at x ≈ 299.
 */
interface ZoneShape {
  groupId: MuscleGroupId;
  shapes: { cx: number; cy: number; rx: number; ry: number; rot?: number }[];
}

const BODY_ZONES: ZoneShape[] = [
  // Front (left half)
  { groupId: 'chest', shapes: [{ cx: 90, cy: 84, rx: 12, ry: 9 }, { cx: 112, cy: 84, rx: 12, ry: 9 }] },
  {
    groupId: 'shoulders',
    shapes: [
      { cx: 72, cy: 76, rx: 9, ry: 11, rot: 12 },
      { cx: 130, cy: 76, rx: 9, ry: 11, rot: -12 },
      { cx: 270, cy: 76, rx: 9, ry: 11, rot: 12 },
      { cx: 328, cy: 76, rx: 9, ry: 11, rot: -12 },
    ],
  },
  { groupId: 'biceps', shapes: [{ cx: 66, cy: 102, rx: 6.5, ry: 13, rot: 12 }, { cx: 136, cy: 102, rx: 6.5, ry: 13, rot: -12 }] },
  {
    groupId: 'forearms',
    shapes: [
      { cx: 56, cy: 128, rx: 5.5, ry: 14, rot: 18 },
      { cx: 146, cy: 128, rx: 5.5, ry: 14, rot: -18 },
      { cx: 254, cy: 128, rx: 5.5, ry: 14, rot: 18 },
      { cx: 344, cy: 128, rx: 5.5, ry: 14, rot: -18 },
    ],
  },
  { groupId: 'core', shapes: [{ cx: 101, cy: 114, rx: 14, ry: 22 }] },
  { groupId: 'quads', shapes: [{ cx: 88, cy: 174, rx: 10, ry: 25, rot: 4 }, { cx: 114, cy: 174, rx: 10, ry: 25, rot: -4 }] },
  { groupId: 'adductors', shapes: [{ cx: 96, cy: 168, rx: 5, ry: 18, rot: -6 }, { cx: 106, cy: 168, rx: 5, ry: 18, rot: 6 }] },

  // Back (right half)
  { groupId: 'back', shapes: [{ cx: 299, cy: 96, rx: 22, ry: 26 }] },
  { groupId: 'triceps', shapes: [{ cx: 264, cy: 102, rx: 6.5, ry: 13, rot: 12 }, { cx: 334, cy: 102, rx: 6.5, ry: 13, rot: -12 }] },
  { groupId: 'glutes', shapes: [{ cx: 287, cy: 148, rx: 12, ry: 13 }, { cx: 311, cy: 148, rx: 12, ry: 13 }] },
  { groupId: 'hamstrings', shapes: [{ cx: 286, cy: 182, rx: 9.5, ry: 22, rot: 3 }, { cx: 312, cy: 182, rx: 9.5, ry: 22, rot: -3 }] },
  {
    groupId: 'calves',
    shapes: [
      { cx: 285, cy: 234, rx: 7, ry: 18, rot: 2 },
      { cx: 313, cy: 234, rx: 7, ry: 18, rot: -2 },
    ],
  },
];

export function BodyHeatMap({ muscleHeat }: { muscleHeat: MuscleHeatEntry[] }) {
  const [selected, setSelected] = useState<MuscleGroupId | null>(null);
  const byGroup = new Map(muscleHeat.map((m) => [m.groupId, m]));
  const active = selected ? byGroup.get(selected) : undefined;

  return (
    <div className="stack" style={{ gap: 10 }}>
      <div
        style={{
          position: 'relative',
          borderRadius: 'var(--radius-inner)',
          overflow: 'hidden',
          border: '1px solid var(--line)',
          background: '#264236',
        }}
      >
        <img
          src="/body-map.jpg"
          alt={t('Body muscle heat map')}
          style={{ width: '100%', display: 'block', userSelect: 'none' }}
        />
        <svg
          viewBox="0 0 400 300"
          style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
          role="img"
          aria-label={t('Body muscle heat map')}
        >
          <text x="101" y="16" textAnchor="middle" fontSize="10" fill="rgba(244,246,243,0.72)" fontWeight="600" letterSpacing="1.4">
            {t('FRONT').toUpperCase()}
          </text>
          <text x="299" y="16" textAnchor="middle" fontSize="10" fill="rgba(244,246,243,0.72)" fontWeight="600" letterSpacing="1.4">
            {t('BACK').toUpperCase()}
          </text>
          {BODY_ZONES.map((z) => {
            const entry = byGroup.get(z.groupId);
            const color = STATUS_COLOR[entry?.status ?? 'red'];
            const isSel = selected === z.groupId;
            return (
              <g
                key={z.groupId}
                style={{ cursor: 'pointer' }}
                onClick={() => setSelected(isSel ? null : z.groupId)}
              >
                {z.shapes.map((s, idx) => (
                  <ellipse
                    key={idx}
                    cx={s.cx}
                    cy={s.cy}
                    rx={s.rx}
                    ry={s.ry}
                    transform={s.rot ? `rotate(${s.rot} ${s.cx} ${s.cy})` : undefined}
                    fill={color}
                    fillOpacity={isSel ? 0.68 : selected ? 0.16 : entry?.status === 'red' ? 0.34 : 0.48}
                    stroke={isSel ? '#ffffff' : color}
                    strokeWidth={isSel ? 1.8 : 0.8}
                    strokeOpacity={isSel ? 0.95 : selected ? 0.3 : 0.75}
                    style={{ transition: 'fill-opacity 160ms ease, stroke-opacity 160ms ease' }}
                  />
                ))}
              </g>
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="row between tiny muted" style={{ flexWrap: 'wrap', gap: 6 }}>
        <span><span style={{ color: STATUS_COLOR.green }}>●</span> {t('Well worked')}</span>
        <span><span style={{ color: STATUS_COLOR.amber }}>●</span> {t('Needs more')}</span>
        <span><span style={{ color: STATUS_COLOR.red }}>●</span> {t('Underworked')}</span>
      </div>

      {/* Selected muscle detail — expands smoothly with directional mask reveal */}
      <Expandable open={!!active}>
        {active && (
          <div key={active.groupId} className="notice small stack mask-reveal" style={{ gap: 4 }}>
            <div className="row between" style={{ gap: 8 }}>
              <div>
                <strong>{t(active.label)}</strong> ·{' '}
                <span className="num" style={{ fontWeight: 700, color: STATUS_COLOR[active.status] }}>
                  {active.score}/100
                </span>
              </div>
              <span className="tiny muted">
                {active.lastDate ? prettyDate(active.lastDate) : t('Not trained')}
              </span>
            </div>
            <div className="row between tiny muted" style={{ gap: 8 }}>
              <span className="num">{t('{a}/{b} stim. sets', { a: active.effectiveSets, b: active.targetSets })}</span>
              <span className="num">{t('Best range: {r} reps', { r: active.repRange })}</span>
            </div>
            {active.overMRV && (
              <div className="tiny" style={{ color: 'var(--carbs)', fontWeight: 600 }}>
                {t('High volume (near MRV) — prioritize recovery.')}
              </div>
            )}
          </div>
        )}
      </Expandable>

      {/* Compact color-coded chips for all 12 groups */}
      <div className="chips" style={{ gap: 5 }}>
        {muscleHeat.map((m) => {
          const color = STATUS_COLOR[m.status];
          const isSel = selected === m.groupId;
          return (
            <button
              key={m.groupId}
              type="button"
              className="chip"
              aria-pressed={isSel}
              onClick={() => setSelected(isSel ? null : m.groupId)}
              style={{
                padding: '3px 8px',
                fontSize: 11.5,
                borderColor: color,
                color: isSel ? 'var(--accent-ink)' : 'var(--ink)',
                background: isSel ? color : `color-mix(in srgb, ${color} 15%, transparent)`,
              }}
            >
              <span style={{ color: isSel ? 'inherit' : color }}>●</span> {t(m.label)} <span className="num" style={{ opacity: 0.85 }}>{m.score}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
