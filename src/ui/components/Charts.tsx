import { useId, useState } from 'react';
import { prettyDate } from '../../domain/dates';

export interface LineDatum {
  date: string;
  value: number;
  raw?: number;
  label?: string;
}

export function shortDateLabel(iso: string): string {
  // Format YYYY-MM-DD compactly as MM/DD or localized short day/month
  const [, m, d] = iso.split('-');
  return `${Number(d)}/${Number(m)}`;
}

/**
 * Interactive SVG line + gradient-area chart with optional raw scatter points,
 * target reference line, Y min/max labels, and tap-to-inspect point selection.
 */
export function AreaLineChart({
  data,
  unit = '',
  decimals = 1,
  color = 'var(--accent)',
  target,
  targetLabel,
  height = 124,
  ariaLabel,
  formatValue,
}: {
  data: LineDatum[];
  unit?: string;
  decimals?: number;
  color?: string;
  target?: number;
  targetLabel?: string;
  height?: number;
  ariaLabel: string;
  formatValue?: (v: number) => string;
}) {
  const gradId = useId().replace(/:/g, '');
  const [selected, setSelected] = useState<number | null>(null);

  if (data.length === 0) return null;

  const W = 320;
  const H = height;
  const padL = 34;
  const padR = 10;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const allVals = data.flatMap((d) => (d.raw != null ? [d.value, d.raw] : [d.value]));
  if (target != null) allVals.push(target);
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(rawMax - rawMin, Math.abs(rawMax) * 0.08, 1);
  const lo = rawMin - span * 0.14;
  const hi = rawMax + span * 0.14;

  const x = (i: number) => (data.length === 1 ? padL + plotW / 2 : padL + (i / (data.length - 1)) * plotW);
  const y = (v: number) => padT + plotH - ((v - lo) / Math.max(0.001, hi - lo)) * plotH;

  const fmtVal = (v: number) => (formatValue ? formatValue(v) : `${v.toFixed(decimals)}${unit ? ` ${unit}` : ''}`);
  const linePath = data.map((d, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(d.value).toFixed(1)}`).join(' ');
  const areaPath =
    data.length > 1
      ? `${linePath} L${x(data.length - 1).toFixed(1)},${(padT + plotH).toFixed(1)} L${x(0).toFixed(1)},${(padT + plotH).toFixed(1)} Z`
      : '';

  const activeIdx = selected != null && selected < data.length ? selected : data.length - 1;
  const active = data[activeIdx];
  const midIdx = data.length >= 3 ? Math.floor((data.length - 1) / 2) : -1;

  return (
    <div>
      <div className="row between tiny" style={{ marginBottom: 4, minHeight: 16 }}>
        <span className="muted">{active.label ?? prettyDate(active.date)}</span>
        <span className="num" style={{ fontWeight: 600, color: 'var(--ink)' }}>
          {fmtVal(active.value)}
          {active.raw != null && Math.abs(active.raw - active.value) >= 0.05 && (
            <span className="muted" style={{ fontWeight: 400 }}> ({fmtVal(active.raw)})</span>
          )}
        </span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={ariaLabel} style={{ display: 'block', overflow: 'visible' }}>
        <defs>
          <linearGradient id={`area-${gradId}`} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor={color} stopOpacity="0.24" />
            <stop offset="100%" stopColor={color} stopOpacity="0.01" />
          </linearGradient>
        </defs>

        {/* Horizontal gridlines + Y min/max labels */}
        <line x1={padL} x2={W - padR} y1={padT} y2={padT} stroke="var(--line)" strokeOpacity="0.5" strokeWidth="1" />
        <line x1={padL} x2={W - padR} y1={padT + plotH} y2={padT + plotH} stroke="var(--line)" strokeWidth="1" />
        <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="var(--muted)">{hi.toFixed(decimals > 0 && hi < 100 ? 1 : 0)}</text>
        <text x={padL - 5} y={padT + plotH} textAnchor="end" fontSize="9" fill="var(--muted)">{lo.toFixed(decimals > 0 && lo < 100 ? 1 : 0)}</text>

        {/* Optional target dashed line */}
        {target != null && (
          <>
            <line
              x1={padL}
              x2={W - padR}
              y1={y(target)}
              y2={y(target)}
              stroke="var(--sea)"
              strokeDasharray="3 3"
              strokeWidth="1.2"
              opacity="0.85"
            />
            {targetLabel && (
              <text x={W - padR} y={y(target) - 3} textAnchor="end" fontSize="8.5" fill="var(--sea)">
                {targetLabel}
              </text>
            )}
          </>
        )}

        {/* Area fill */}
        {areaPath && <path d={areaPath} fill={`url(#area-${gradId})`} />}

        {/* Optional raw scatter points */}
        {data.map((d, i) =>
          d.raw != null ? (
            <circle key={`raw-${d.date}-${i}`} cx={x(i)} cy={y(d.raw)} r="2.2" fill="var(--muted)" opacity="0.55" />
          ) : null,
        )}

        {/* Primary line */}
        {data.length > 1 && (
          <path d={linePath} fill="none" stroke={color} strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
        )}

        {/* Active vertical guide & interactive hit targets */}
        <line
          x1={x(activeIdx)}
          x2={x(activeIdx)}
          y1={padT}
          y2={padT + plotH}
          stroke={color}
          strokeDasharray="2 2"
          strokeOpacity="0.45"
        />
        {data.map((d, i) => {
          const isActive = i === activeIdx;
          return (
            <g
              key={`${d.date}-${i}`}
              style={{ cursor: 'pointer' }}
              onClick={() => setSelected(i)}
            >
              <circle cx={x(i)} cy={y(d.value)} r="10" fill="transparent" />
              <circle
                cx={x(i)}
                cy={y(d.value)}
                r={isActive ? 4 : data.length <= 16 ? 2.4 : 0}
                fill={isActive ? color : 'var(--surface)'}
                stroke={isActive ? 'var(--surface)' : color}
                strokeWidth={isActive ? 1.8 : 1.5}
              />
            </g>
          );
        })}

        {/* X axis date ticks */}
        <text x={padL} y={H - 5} textAnchor="start" fontSize="9" fill="var(--muted)">
          {shortDateLabel(data[0].date)}
        </text>
        {midIdx > 0 && (
          <text x={x(midIdx)} y={H - 5} textAnchor="middle" fontSize="9" fill="var(--muted)">
            {shortDateLabel(data[midIdx].date)}
          </text>
        )}
        {data.length > 1 && (
          <text x={W - padR} y={H - 5} textAnchor="end" fontSize="9" fill="var(--accent)">
            {shortDateLabel(data[data.length - 1].date)}
          </text>
        )}
      </svg>
    </div>
  );
}

export interface BarDatum {
  key: string;
  label: string;
  fullLabel: string;
  value: number;
  color?: string;
}

/**
 * Interactive SVG bar chart for daily/weekly evolution with optional target line
 * and tap-to-inspect bar selection.
 */
export function BarTrendChart({
  data,
  unit = '',
  decimals = 0,
  color = 'var(--accent)',
  target,
  targetLabel,
  maxOverride,
  height = 114,
  ariaLabel,
  formatValue,
}: {
  data: BarDatum[];
  unit?: string;
  decimals?: number;
  color?: string;
  target?: number;
  targetLabel?: string;
  maxOverride?: number;
  height?: number;
  ariaLabel: string;
  formatValue?: (v: number) => string;
}) {
  const [selected, setSelected] = useState<number | null>(null);
  if (data.length === 0) return null;

  const W = 320;
  const H = height;
  const padL = 32;
  const padR = 6;
  const padT = 12;
  const padB = 22;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const maxData = Math.max(...data.map((d) => d.value), target ?? 0, 1);
  const hi = maxOverride ?? Math.ceil(maxData * 1.12);
  const col = plotW / data.length;
  const barW = Math.max(4, Math.min(22, col * 0.62));
  const y = (v: number) => padT + plotH - (Math.min(v, hi) / Math.max(0.001, hi)) * plotH;

  const fmtVal = (v: number) => (formatValue ? formatValue(v) : `${v.toFixed(decimals)}${unit ? ` ${unit}` : ''}`);
  const activeIdx = selected != null && selected < data.length ? selected : data.length - 1;
  const active = data[activeIdx];

  return (
    <div>
      <div className="row between tiny" style={{ marginBottom: 4, minHeight: 16 }}>
        <span className="muted">{active.fullLabel}</span>
        <span className="num" style={{ fontWeight: 600, color: 'var(--ink)' }}>{fmtVal(active.value)}</span>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} width="100%" role="img" aria-label={ariaLabel} style={{ display: 'block' }}>
        <line x1={padL} x2={W - padR} y1={padT + plotH} y2={padT + plotH} stroke="var(--line)" strokeWidth="1" />
        <text x={padL - 5} y={padT + 4} textAnchor="end" fontSize="9" fill="var(--muted)">
          {hi >= 1000 ? `${(hi / 1000).toFixed(1)}k` : Math.round(hi)}
        </text>
        <text x={padL - 5} y={padT + plotH} textAnchor="end" fontSize="9" fill="var(--muted)">0</text>

        {target != null && target > 0 && target <= hi && (
          <>
            <line
              x1={padL}
              x2={W - padR}
              y1={y(target)}
              y2={y(target)}
              stroke="var(--sea)"
              strokeDasharray="3 3"
              strokeWidth="1.2"
              opacity="0.9"
            />
            {targetLabel && (
              <text x={W - padR} y={y(target) - 3} textAnchor="end" fontSize="8.5" fill="var(--sea)">
                {targetLabel}
              </text>
            )}
          </>
        )}

        {data.map((d, i) => {
          const cx = padL + i * col + col / 2;
          const top = y(d.value);
          const h = Math.max(d.value > 0 ? 2 : 0, padT + plotH - top);
          const isActive = i === activeIdx;
          const showLabel = data.length <= 10 || i % 2 === 0 || i === data.length - 1;
          return (
            <g key={d.key} style={{ cursor: 'pointer' }} onClick={() => setSelected(i)}>
              <rect x={padL + i * col} y={padT} width={col} height={plotH + padB} fill="transparent" />
              {d.value > 0 ? (
                <rect
                  x={cx - barW / 2}
                  y={top}
                  width={barW}
                  height={h}
                  rx="2.5"
                  fill={d.color ?? color}
                  opacity={isActive ? 1 : 0.72}
                />
              ) : (
                <rect
                  x={cx - barW / 2}
                  y={padT + plotH - 2}
                  width={barW}
                  height={2}
                  rx="1"
                  fill="var(--line)"
                  opacity="0.7"
                />
              )}
              {showLabel && (
                <text
                  x={cx}
                  y={H - 5}
                  textAnchor="middle"
                  fontSize="8.5"
                  fill={isActive ? 'var(--accent)' : 'var(--muted)'}
                  fontWeight={isActive ? 700 : 400}
                >
                  {d.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

/** Compact inline trend sparkline (used in Trials rows and stat badges). */
export function Sparkline({
  values,
  color = 'var(--sea)',
  width = 56,
  height = 22,
}: {
  values: number[];
  color?: string;
  width?: number;
  height?: number;
}) {
  if (values.length < 2) return null;
  const pad = 2.5;
  const lo = Math.min(...values);
  const hi = Math.max(...values);
  const span = Math.max(hi - lo, 0.001);
  const x = (i: number) => pad + (i / (values.length - 1)) * (width - pad * 2);
  const y = (v: number) => height - pad - ((v - lo) / span) * (height - pad * 2);
  const d = values.map((v, i) => `${i === 0 ? 'M' : 'L'}${x(i).toFixed(1)},${y(v).toFixed(1)}`).join(' ');
  return (
    <svg viewBox={`0 0 ${width} ${height}`} width={width} height={height} aria-hidden="true" style={{ display: 'block', flexShrink: 0 }}>
      <path d={d} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={x(values.length - 1)} cy={y(values[values.length - 1])} r="2.2" fill={color} />
    </svg>
  );
}
