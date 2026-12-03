import { create } from 'zustand';

interface FeedbackItem {
  id: number;
  message: string;
}

interface FeedbackState {
  item: FeedbackItem | null;
  show: (message: string) => void;
  clear: () => void;
}

let nextId = 1;
let timer: number | undefined;

export const useFeedback = create<FeedbackState>((set) => ({
  item: null,
  show: (message) => {
    const id = nextId++;
    try {
      navigator.vibrate?.(14);
    } catch {
      /* haptics unavailable */
    }
    if (timer) window.clearTimeout(timer);
    set({ item: { id, message } });
    timer = window.setTimeout(() => {
      set((s) => (s.item?.id === id ? { item: null } : s));
    }, 1850);
  },
  clear: () => {
    if (timer) window.clearTimeout(timer);
    set({ item: null });
  },
}));

/** Trigger a tactile pulse + brief confirmation pill with animated checkmark. */
export function confirmAction(message: string) {
  useFeedback.getState().show(message);
}
