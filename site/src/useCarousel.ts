import { useCallback, useState } from 'react';

/** 1 when moving forward (Next), -1 when moving back (Previous). */
export type Direction = 1 | -1;

interface CarouselState {
  index: number;
  /** The index shown before the last change, or null before any change. */
  previous: number | null;
  direction: Direction;
}

/** Index state for a carousel of `count` items that wraps around at both ends. */
export function useCarousel(count: number) {
  const [state, setState] = useState<CarouselState>({ index: 0, previous: null, direction: 1 });

  const next = useCallback(() => setState((s) => nextState(s, 1, count)), [count]);
  const prev = useCallback(() => setState((s) => nextState(s, -1, count)), [count]);

  /** Jump straight to `to`; the slide direction follows its position relative to the current item. */
  const goTo = useCallback(
    (to: number) => setState((s) => (to === s.index ? s : { index: to, previous: s.index, direction: to > s.index ? 1 : -1 })),
    [],
  );

  return { ...state, next, prev, goTo };
}

function nextState(s: CarouselState, direction: Direction, count: number): CarouselState {
  if (count < 2) return s;
  return { index: (s.index + direction + count) % count, previous: s.index, direction };
}
