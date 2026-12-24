/**
 * Bundled, original AI-generated food photography for the demo catalogue.
 * These are illustrative dishes, not photographs supplied by real restaurants.
 * Connected catalogue responses use uploaded photos or labelled illustrations from this library.
 */
const local = (name: string) => (_width = 800) => `${import.meta.env.BASE_URL}food/${name}.webp`;

export const IMG = {
  biryaniServe: local('biryani'),
  biryaniBowl: local('biryani'),
  dosa: local('dosa'),
  dosaLeaf: local('dosa'),
  southPlatter: local('idli-vada'),
  butterChicken: local('butter-chicken'),
  curryNaan: local('butter-chicken'),
  tikkaMasala: local('chicken-tikka'),
  momos: local('momos'),
  momosPlates: local('momos'),
  thali: local('thali'),
  thaliTray: local('thali'),
  paneerPlatter: local('paneer-bowl'),
  chole: local('chole-bhature'),
  gulab: local('gulab-jamun'),
  muttonBiryani: local('mutton-biryani'),
  eggBiryani: local('egg-biryani'),
  vegBiryani: local('veg-biryani'),
  chicken65: local('chicken-65'),
  paneerButter: local('paneer-butter-masala'),
  rajmaRice: local('rajma-rice'),
  pesarattu: local('pesarattu'),
  doubleKaMeetha: local('double-ka-meetha'),
  chickenBowl: local('chicken-bowl'),
  paneerTikka: local('paneer-tikka'),
  naan: local('naan'),
  miniTiffin: local('mini-tiffin'),
};
export type ImgKey = keyof typeof IMG;
export const img = (k: ImgKey, w?: number) => IMG[k](w);
