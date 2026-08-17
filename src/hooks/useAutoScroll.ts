/**
 * useAutoScroll
 * Purpose: Extracts the auto-scrolling logic from UI components,
 * decoupling the DOM manipulation for scrolling from the rendering logic.
 */
import { useEffect, useRef } from 'react';

export function useAutoScroll<T extends HTMLElement>(dependencies: any[]) {
  const ref = useRef<T>(null);

  useEffect(() => {
    ref.current?.scrollIntoView({ behavior: 'smooth' });
  }, dependencies);

  return ref;
}
