import { useEffect, useRef, useState, type ReactNode, type TouchEvent } from 'react';
import { createPortal } from 'react-dom';
import { IconClose } from './Icons';
import { t } from '../../i18n';

let openSheetCount = 0;

export function Sheet({ title, onClose, children, footer, leading }: {
  title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; leading?: ReactNode;
}) {
  const [dragY, setDragY] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startY = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    openSheetCount += 1;
    document.body.style.overflow = 'hidden';
    document.body.classList.add('sheet-open');
    return () => {
      window.removeEventListener('keydown', onKey);
      openSheetCount = Math.max(0, openSheetCount - 1);
      if (openSheetCount === 0) {
        document.body.style.overflow = '';
        document.body.classList.remove('sheet-open');
      }
    };
  }, [onClose]);

  const onTouchStart = (e: TouchEvent) => {
    startY.current = e.touches[0]?.clientY ?? null;
    setDragging(true);
  };

  const onTouchMove = (e: TouchEvent) => {
    if (startY.current == null) return;
    const dy = (e.touches[0]?.clientY ?? startY.current) - startY.current;
    if (dy >= 0) {
      setDragY(dy);
    } else {
      // Rubber-band resistance when pulling upward past the top edge
      const abs = Math.abs(dy);
      setDragY(-Math.min(22, (abs * 0.22) / (1 + abs / 140)));
    }
  };

  const onTouchEnd = () => {
    const finalY = dragY;
    startY.current = null;
    setDragging(false);
    setDragY(0);
    if (finalY > 92) onClose();
  };

  return createPortal(
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        style={{
          transform: dragY !== 0 ? `translate3d(0, ${dragY}px, 0)` : undefined,
          transition: dragging ? 'none' : 'transform 320ms cubic-bezier(0.22, 1.35, 0.36, 1)',
        }}
      >
        <div
          className="sheet-handle-zone"
          onTouchStart={onTouchStart}
          onTouchMove={onTouchMove}
          onTouchEnd={onTouchEnd}
          onTouchCancel={onTouchEnd}
        >
          <span className="sheet-handle" aria-hidden="true" />
        </div>
        <div className="sheet-head">
          {leading}
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label={t('Close')}><IconClose /></button>
        </div>
        <div className="sheet-body">{children}</div>
        {footer && <div className="sheet-foot">{footer}</div>}
      </div>
    </div>,
    document.body,
  );
}
