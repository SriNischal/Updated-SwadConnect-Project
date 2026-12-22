/**
 * Sample food photography from Unsplash (free under the Unsplash License).
 * Replace with your own CDN / restaurant uploads when the API is ready.
 * If a photo fails to load, <Img> shows a styled placeholder instead.
 */
const u = (id: string) => (w = 800) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=${w}&q=70`;

export const IMG = {
  biryaniServe: u('photo-1782541370275-6761522e39d1'),
  biryaniBowl: u('photo-1792926941013-36e218b1585e'),
  dosa: u('photo-1668236543090-82eba5ee5976'),
  dosaLeaf: u('photo-1694849789325-914b71ab4075'),
  southPlatter: u('photo-1787024231387-edccb8c44700'),
  butterChicken: u('photo-1603894584373-5ac82b2ae398'),
  curryNaan: u('photo-1772730065344-4cf131b39951'),
  tikkaMasala: u('photo-1762922425226-8cfe6987e7b0'),
  momos: u('photo-1784550346608-11efc581d6d7'),
  momosPlates: u('photo-1753179253638-65a35859db6f'),
  thali: u('photo-1789991894901-440c1f00edb3'),
  thaliTray: u('photo-1711153419402-336ee48f2138'),
  paneerPlatter: u('photo-1781332146569-9c5093bc2ca5'),
};

export type ImgKey = keyof typeof IMG;
export const img = (k: ImgKey, w?: number) => IMG[k](w);
