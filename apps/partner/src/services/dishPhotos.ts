import type { CatalogueImageSource } from '@swad/shared';
import { connected } from './connected';

export interface DishPhotoMatch {
  img: string;
  imageSource: CatalogueImageSource;
}

export function previewDishPhotos(dishes: {n: string; sec: string; veg: boolean}[]) {
  return connected.request<{items:DishPhotoMatch[]}>('/partner/menu/photo-matches', {
    dishes: dishes.map(d => ({name:d.n, section:d.sec, veg:d.veg})),
  });
}
