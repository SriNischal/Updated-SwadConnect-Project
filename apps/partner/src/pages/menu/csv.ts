import type { Dish } from '../../types';

/** CSV columns: name, price, prep, section, veg (first row is a header). */
export function parseMenuCsv(text: string): Omit<Dish, 'id'>[] {
  return text
    .split(/\r?\n/)
    .slice(1)
    .map((line) => line.split(',').map((c) => c.trim()))
    .filter((c) => c[0])
    .map((c) => ({
      n: c[0],
      price: +c[1] || 0,
      prep: +c[2] || 15,
      sec: c[3] || '',
      veg: /^(y|yes|veg|true)$/i.test(c[4] || ''),
      best: false,
      on: true,
    }));
}
