import { useEffect, useRef, useState } from 'react';
import { useRank } from '../../data/useRank';
import { RANKS, THRESHOLDS, TIERS, label, rankName, tierBlurb, tierName } from '../../domain/xp';
import { t } from '../../i18n';
import { RankImage } from './RankImage';
import { useHorizontalRubberBand } from './Motion';

const pts = (n: number) => (n < 10 ? n.toFixed(1) : Math.floor(n).toLocaleString());

const TIER_SYMBOLS = ['◈', '❖', '✦', '✧', '♛', '☀', '⚡'];
const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Training rank: current rank + single-line horizontally scrollable tier & level ladder. */
export function RankCard() {
  const r = useRank();
  const scrollRef = useRef<HTMLDivElement>(null);
  const currentRef = useRef<HTMLDivElement>(null);
  const [scrolledRight, setScrolledRight] = useState(false);
  const { rubberStyle, rubberHandlers } = useHorizontalRubberBand(scrollRef);

  // Auto-scroll horizontal strip so the user's current level is visible with clean left padding
  useEffect(() => {
    const container = scrollRef.current;
    const node = currentRef.current;
    if (!container || !node) return;
    if (r.index === 0) {
      container.scrollTo({ left: 0, behavior: 'auto' });
      setScrolledRight(false);
      return;
    }
    const relLeft = node.getBoundingClientRect().left - container.getBoundingClientRect().left + container.scrollLeft;
    const targetLeft = Math.max(0, relLeft - 16);
    container.scrollTo({ left: targetLeft, behavior: 'auto' });
    setScrolledRight(targetLeft > 2);
  }, [r.index]);

  // Group all 36 ranks into their 7 tiers with global indices
  const groupedTiers = TIERS.map((_, ti) => {
    const levels: { idx: number; name: string; at: number }[] = [];
    RANKS.forEach((rk, idx) => {
      if (rk.tier === ti) {
        levels.push({ idx, name: label(rankName(idx, r.sex), r.sex), at: THRESHOLDS[idx] });
      }
    });
    return { tierIndex: ti, title: label(tierName(ti, r.sex), r.sex), symbol: TIER_SYMBOLS[ti] ?? '✦', levels };
  });

  const fadeMask = scrolledRight
    ? 'linear-gradient(to right, transparent 0, #000 14px, #000 calc(100% - 24px), transparent 100%)'
    : 'linear-gradient(to right, #000 0, #000 calc(100% - 24px), transparent 100%)';

  return (
    <section className="card">
      <div className="row" style={{ gap: 14 }}>
        <RankImage index={r.index} sex={r.sex} size={72} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div className="eyebrow">{t('{tier} · rank {n} of {total}', { tier: r.tierName, n: r.index + 1, total: RANKS.length })}</div>
          <div className="h-display" style={{ fontSize: 28 }}>{r.name}</div>
          <div className="tiny muted">{t(tierBlurb(r.tier, r.sex))}</div>
        </div>
      </div>

      {r.summary.idleDays >= 4 && (
        <div className={r.summary.drainToday > 0 ? 'error' : 'notice small'} style={{ marginTop: 12 }}>
          {r.summary.drainToday > 0
            ? t('{d} days without training — losing {n} points a day. Log a workout to stop it.', { d: r.summary.idleDays, n: r.summary.drainToday })
            : t('{d} days without training — points start draining in {k} days.', { d: r.summary.idleDays, k: 8 - r.summary.idleDays })}
        </div>
      )}

      <div style={{ marginTop: 14 }}>
        <div className="row between tiny muted" style={{ marginBottom: 4 }}>
          <span className="num"><strong style={{ color: 'var(--ink)' }}>{pts(r.points)}</strong> {t('points')}</span>
          {r.next ? <span>{t('{name} at {n}', { name: r.next.name, n: r.next.at.toLocaleString() })}</span> : <span>{t('Summit of Olympus')}</span>}
        </div>
        <div className="bar" style={{ height: 10 }}>
          <span style={{ width: `${Math.min(1, r.toNext) * 100}%`, background: 'linear-gradient(90deg, var(--sea), var(--accent))' }} />
        </div>
        {(r.summary.progression.buffer > 0 || r.summary.progression.consistentDeclines > 0 || r.summary.progression.improvedCount > 0) && (
          <div className="row between tiny" style={{ marginTop: 8, gap: 6 }}>
            <span className="muted">
              {r.summary.progression.status === 'improving'
                ? t('Improving · earning buffer')
                : r.summary.progression.status === 'declining'
                  ? t('Consistent drop · losing points')
                  : r.summary.progression.status === 'dip'
                    ? t('Single dip · no penalty')
                    : t('Maintaining · tiny drift')}
            </span>
            {r.summary.progression.buffer > 0 && (
              <span className="badge sea num">
                {t('Buffer +{n}', { n: r.summary.progression.buffer.toFixed(1) })}
              </span>
            )}
          </div>
        )}
      </div>

      {/* Single-line horizontally scrollable Tier & Level ladder with rubber-band edges */}
      <div style={{ marginTop: 14 }}>
        <div className="row between tiny muted" style={{ marginBottom: 6 }}>
          <span className="eyebrow">{t('Tiers & levels')}</span>
          <span>{t('Scroll right →')}</span>
        </div>
        <div
          ref={scrollRef}
          onScroll={(e) => setScrolledRight(e.currentTarget.scrollLeft > 2)}
          {...rubberHandlers}
          style={{
            position: 'relative',
            display: 'flex',
            alignItems: 'stretch',
            gap: 10,
            overflowX: 'auto',
            padding: '2px 24px 8px 4px',
            scrollPaddingLeft: 8,
            WebkitOverflowScrolling: 'touch',
            scrollSnapType: 'x proximity',
            WebkitMaskImage: fadeMask,
            maskImage: fadeMask,
            ...rubberStyle,
          }}
        >
          {groupedTiers.map((grp, gi) => (
            <div key={grp.tierIndex} style={{ display: 'flex', alignItems: 'center', gap: 10, flexShrink: 0 }}>
              {/* Tier separator with symbol */}
              {gi > 0 && (
                <div
                  aria-hidden="true"
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    padding: '0 2px',
                    color: grp.tierIndex <= r.tier ? 'var(--accent)' : 'var(--muted)',
                    opacity: grp.tierIndex <= r.tier ? 1 : 0.5,
                  }}
                >
                  <span style={{ width: 1, height: 18, background: 'var(--line)' }} />
                  <span style={{ fontSize: 15, lineHeight: 1 }}>{grp.symbol}</span>
                  <span style={{ width: 1, height: 18, background: 'var(--line)' }} />
                </div>
              )}

              {/* Tier container holding its levels (concentric: 14px outer - 8px padding = 6px inner) */}
              <div
                style={{
                  border: `1px solid ${grp.tierIndex === r.tier ? 'var(--accent)' : 'var(--line)'}`,
                  borderRadius: 14,
                  padding: 8,
                  background: grp.tierIndex === r.tier ? 'color-mix(in srgb, var(--accent) 8%, var(--surface-2))' : 'var(--surface-2)',
                  flexShrink: 0,
                }}
              >
                <div className="row" style={{ gap: 5, marginBottom: 8, paddingInline: 2 }}>
                  <span style={{ color: grp.tierIndex <= r.tier ? 'var(--accent)' : 'var(--muted)', fontSize: 13 }}>{grp.symbol}</span>
                  <span className="eyebrow" style={{ color: grp.tierIndex <= r.tier ? 'var(--ink)' : 'var(--muted)' }}>
                    {ROMAN[grp.tierIndex]} · {grp.title}
                  </span>
                </div>

                <div style={{ display: 'flex', alignItems: 'stretch', gap: 8 }}>
                  {grp.levels.map((lv) => {
                    const isCurrent = lv.idx === r.index;
                    const reached = lv.idx <= r.index;
                    return (
                      <div
                        key={lv.idx}
                        ref={isCurrent ? currentRef : undefined}
                        style={{
                          width: 76,
                          flexShrink: 0,
                          scrollSnapAlign: 'start',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          textAlign: 'center',
                          padding: '6px 4px',
                          borderRadius: 6,
                          border: isCurrent ? '2px solid var(--accent)' : '1px solid transparent',
                          background: isCurrent ? 'var(--surface)' : 'transparent',
                          opacity: reached ? 1 : 0.46,
                          filter: reached ? 'none' : 'grayscale(0.85)',
                        }}
                      >
                        <RankImage index={lv.idx} sex={r.sex} size={46} />
                        <div
                          className="tiny"
                          style={{
                            marginTop: 5,
                            fontWeight: isCurrent ? 700 : 500,
                            color: isCurrent ? 'var(--accent)' : 'var(--ink)',
                            lineHeight: 1.2,
                          }}
                        >
                          {lv.name}
                        </div>
                        <div className="tiny muted num" style={{ fontSize: 10, marginTop: 2 }}>
                          {isCurrent ? t('Current') : `${lv.at.toLocaleString()} pts`}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="grid2" style={{ marginTop: 12 }}>
        <div className="stat"><div className="k">{t('Last 7 days')}</div><div className="v num">+{pts(r.week)}</div></div>
        <div className="stat"><div className="k">{t('Tier')}</div><div className="v">{r.tier + 1} / {TIERS.length}</div></div>
      </div>
      <p className="tiny muted" style={{ margin: '10px 0 0' }}>{t('1 point per hour of cardio; lifting scores by exercise and weight. Zeus takes ~7 years of hard training.')}</p>
    </section>
  );
}
