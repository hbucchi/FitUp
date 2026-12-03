import { useRef, useState, type ReactNode, type RefObject, type TouchEvent } from 'react';
import { useFeedback } from '../feedback';

/**
 * Expand the same element: smoothly animates height from 0fr -> 1fr using CSS Grid
 * so containers morph in place without abrupt layout jumps.
 */
export function Expandable({
  open,
  children,
  className = '',
}: {
  open: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`expandable ${open ? 'is-open' : ''} ${className}`} aria-hidden={!open}>
      <div className="expandable-inner">{children}</div>
    </div>
  );
}

/**
 * Crossfade icons with a blur: masks hard edges between two icon states
 * with a quick Gaussian blur + micro-scale morph.
 */
export function MorphIcon({
  active,
  inactiveIcon,
  activeIcon,
  size = 18,
}: {
  active: boolean;
  inactiveIcon: ReactNode;
  activeIcon: ReactNode;
  size?: number;
}) {
  return (
    <span className="morph-icon" style={{ width: size, height: size }} aria-hidden="true">
      <span className={`morph-layer ${active ? 'is-out' : 'is-in'}`}>{inactiveIcon}</span>
      <span className={`morph-layer ${active ? 'is-in' : 'is-out'}`}>{activeIcon}</span>
    </span>
  );
}

/**
 * Rubber band past the edge: applies damped elastic resistance when a user drags
 * past the start or end of a horizontal scroll container, then springs back on release.
 */
export function useHorizontalRubberBand(ref: RefObject<HTMLElement | null>) {
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef<number | null>(null);

  const onTouchStart = (e: TouchEvent) => {
    startX.current = e.touches[0]?.clientX ?? null;
    setDragging(true);
  };

  const onTouchMove = (e: TouchEvent) => {
    const el = ref.current;
    if (!el || startX.current == null) return;
    const x = e.touches[0]?.clientX ?? startX.current;
    const dx = x - startX.current;
    const atLeft = el.scrollLeft <= 1;
    const atRight = el.scrollLeft + el.clientWidth >= el.scrollWidth - 1;

    if ((atLeft && dx > 0) || (atRight && dx < 0)) {
      const sign = dx > 0 ? 1 : -1;
      const abs = Math.abs(dx);
      // Logarithmic rubber-band damping (feels elastic, never hits a hard wall)
      const damped = sign * Math.min(48, (abs * 0.34) / (1 + abs / 180));
      setOffset(damped);
    } else if (offset !== 0) {
      setOffset(0);
    }
  };

  const onTouchEnd = () => {
    startX.current = null;
    setDragging(false);
    setOffset(0);
  };

  return {
    rubberStyle: {
      transform: offset !== 0 ? `translate3d(${offset}px, 0, 0)` : undefined,
      transition: dragging ? 'none' : 'transform 340ms cubic-bezier(0.22, 1.35, 0.36, 1)',
    },
    rubberHandlers: { onTouchStart, onTouchMove, onTouchEnd, onTouchCancel: onTouchEnd },
  };
}

/**
 * Pulse to confirm success: floating tactile confirmation pill with an animated
 * SVG checkmark stroke and gentle scale pulse.
 */
export function ConfirmToast() {
  const item = useFeedback((s) => s.item);
  if (!item) return null;
  return (
    <div key={item.id} className="confirm-toast" role="status" aria-live="polite">
      <svg className="confirm-check" viewBox="0 0 20 20" width="18" height="18" fill="none" aria-hidden="true">
        <circle cx="10" cy="10" r="8.5" stroke="currentColor" strokeWidth="1.6" strokeOpacity="0.35" />
        <path
          d="M6.2 10.3L8.8 12.9L14 7.5"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span>{item.message}</span>
    </div>
  );
}

/**
 * Doherty threshold (< 400 ms): realistic shimmer skeleton shown immediately
 * while cloud account sync or initial load is in flight.
 */
export function AppSkeleton({ label }: { label?: string }) {
  return (
    <div className="app" aria-busy="true" aria-label={label}>
      <div className="topbar">
        <div className="skeleton" style={{ width: 132, height: 22, borderRadius: 8 }} />
      </div>
      <div className="meander" />
      <div className="stack" style={{ gap: 14 }}>
        <div className="card">
          <div className="row" style={{ gap: 16 }}>
            <div className="skeleton" style={{ width: 112, height: 112, borderRadius: '50%', flexShrink: 0 }} />
            <div className="stack" style={{ flex: 1, gap: 10 }}>
              <div className="skeleton" style={{ width: '72%', height: 14 }} />
              <div className="skeleton" style={{ width: '55%', height: 14 }} />
              <div className="skeleton" style={{ width: '84%', height: 14 }} />
            </div>
          </div>
          <div className="grid3" style={{ marginTop: 16 }}>
            <div className="skeleton" style={{ height: 34 }} />
            <div className="skeleton" style={{ height: 34 }} />
            <div className="skeleton" style={{ height: 34 }} />
          </div>
        </div>
        <div className="grid2">
          <div className="skeleton" style={{ height: 46, borderRadius: 999 }} />
          <div className="skeleton" style={{ height: 46, borderRadius: 999 }} />
        </div>
        <div className="card">
          <div className="skeleton" style={{ width: '40%', height: 16, marginBottom: 12 }} />
          <div className="stack" style={{ gap: 10 }}>
            <div className="skeleton" style={{ height: 42 }} />
            <div className="skeleton" style={{ height: 42 }} />
          </div>
        </div>
        {label && <p className="tiny muted" style={{ textAlign: 'center', margin: 0 }}>{label}</p>}
      </div>
    </div>
  );
}
