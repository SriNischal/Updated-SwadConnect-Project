import { useLayoutEffect, type RefObject } from 'react';

/** Measure floating elements rather than assuming a fixed height. */
export function useMeasuredHeight<T extends HTMLElement>(ref: RefObject<T | null>, property: string) {
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const root = document.documentElement;
    const update = () => root.style.setProperty(property, `${Math.ceil(element.getBoundingClientRect().height)}px`);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    window.addEventListener('resize', update);
    return () => {
      observer.disconnect();
      window.removeEventListener('resize', update);
      root.style.removeProperty(property);
    };
  }, [ref, property]);
}
