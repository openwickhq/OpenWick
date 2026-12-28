// The picture beside the home page headline: Van Gogh's Starry Night, one of twelve other paintings, or
// a photo of your own (Settings → Appearance → Home page picture). The choice and a photo are kept on
// this computer, like the theme; a photo is scaled down first. Every painting is in the public domain
// (Wikimedia Commons, linked from its card), cropped near square to fit the frame (880 by 898, in
// public/img/art). `bright` ones are dimmed a little in the dark theme, so they fade into the page
// like the others.
import { locx } from "./i18n.js";

const KEY = "ow.homePicture";
const ART_KEY = "ow.homeArt";

export const PAINTINGS = [
  { id: "starry", img: "/img/art/starry.webp", title: locx("Vincent van Gogh, The Starry Night, 1889"), note: locx("The view from his window in Saint-Rémy, before sunrise."), page: "https://commons.wikimedia.org/wiki/File:Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg" },
  { id: "pearl", img: "/img/art/pearl.webp", title: locx("Johannes Vermeer, Girl with a Pearl Earring, about 1665"), note: locx("Painted in Delft, which had a chamber of the Dutch East India Company, the first listed company."), page: "https://commons.wikimedia.org/wiki/File:1665_Girl_with_a_Pearl_Earring.jpg" },
  { id: "wave", bright: true, img: "/img/art/wave.webp", title: locx("Hokusai, The Great Wave off Kanagawa, about 1831"), note: locx("From Thirty-six Views of Mount Fuji. The mountain sits small under the wave."), page: "https://commons.wikimedia.org/wiki/File:Tsunami_by_hokusai_19th_century.jpg" },
  { id: "tulips", img: "/img/tulips-2x.webp", title: locx("Hans Bollongier, Floral Still Life, 1639"), note: locx("Painted two years after tulip mania, the first famous market bubble, burst."), page: "https://commons.wikimedia.org/wiki/File:Stilleven_met_bloemen_Rijksmuseum_SK-A-799.jpeg" },
  { id: "sierra", bright: true, img: "/img/art/sierra.webp", title: locx("Albert Bierstadt, Among the Sierra Nevada, California, 1868"), note: locx("Painted in Rome from sketches made on trips to the American West."), page: "https://commons.wikimedia.org/wiki/File:Albert_Bierstadt_-_Among_the_Sierra_Nevada,_California_-_Google_Art_Project.jpg" },
  { id: "virgin", img: "/img/art/virgin.webp", title: locx("Sassoferrato, The Virgin in Prayer, 1640s"), note: locx("Its blue is ultramarine, ground from lapis lazuli and once costlier than gold."), page: "https://commons.wikimedia.org/wiki/File:Sassoferrato_-_Jungfrun_i_bön.jpg" },
  { id: "shakyamuni", img: "/img/art/shakyamuni.webp", title: locx("Buddha Shakyamuni as Lord of the Munis, western Tibet, mid-17th century"), note: locx("The Buddha touches the earth to witness his awakening, ringed by rows of smaller Buddhas."), page: "https://commons.wikimedia.org/wiki/File:Buddha_Shakyamuni_as_Lord_of_the_Munis.jpg" },
  { id: "lotus", img: "/img/art/lotus.webp", title: locx("The Cosmic Lotus, Mahakala and the Ten Sikh Gurus, 1839"), note: locx("The universe drawn as a lotus of twelve petals, with the ten Sikh Gurus among them."), page: "https://commons.wikimedia.org/wiki/File:The_Cosmic_Lotus_Mahakala_and_the_Ten_Sikh_Gurus.jpg" },
  { id: "kujaku", img: "/img/art/kujaku.webp", title: locx("Kujaku Myoo, the Peacock Wisdom King, 12th century"), note: locx("Painted on silk in Heian Japan. The peacock, said to eat poisons, stood for protection."), page: "https://commons.wikimedia.org/wiki/File:Kujaku_Myoo_edit.jpg" },
  { id: "trinity", img: "/img/art/trinity.webp", title: locx("Andrei Rublev, The Trinity, 1420s"), note: locx("The three angels who visited Abraham, painted for a monastery outside Moscow."), page: "https://commons.wikimedia.org/wiki/File:Andrey_Rublev_-_Св._Троица_-_Google_Art_Project.jpg" },
  { id: "shiva", img: "/img/art/shiva.webp", title: locx("Shiva and Parvati on a Terrace, India, about 1800"), note: locx("Wreathed in snakes, Shiva turns towards Parvati beside a river of lotuses."), page: "https://commons.wikimedia.org/wiki/File:6_Śiva_and_Pārvatī_seated_on_a_terrace._1800_(circa)_BM.jpg" },
  { id: "vasantika", bright: true, img: "/img/art/vasantika.webp", title: locx("Raja Ravi Varma, Vasantika, printed about 1910"), note: locx("A spirit of spring. Ravi Varma's press printed his paintings so that many could afford them."), page: "https://commons.wikimedia.org/wiki/File:Raja_Ravi_Varma,_Vasantika_(oleographic_print).jpg" },
  { id: "qianlong", bright: true, img: "/img/art/qianlong.webp", title: locx("Giuseppe Castiglione, The Qianlong Emperor in Ceremonial Armour, 1739"), note: locx("Painted by an Italian Jesuit at the Qing court, mixing European and Chinese styles."), page: "https://commons.wikimedia.org/wiki/File:The_Qianlong_Emperor_in_Ceremonial_Armour_on_Horseback.jpg" },
];
const BY_ID = Object.fromEntries(PAINTINGS.map((p) => [p.id, p]));

// With none picked, the light themes hang the Sierra Nevada and the dark ones the Pearl Earring.
const themeBase = () => (globalThis.document?.documentElement.dataset.theme === "dark" ? "dark" : "light");
export const defaultPainting = (base = themeBase()) => BY_ID[base === "dark" ? "pearl" : "sierra"];
export const paintingPicked = () => {
  try {
    return !!BY_ID[localStorage.getItem(ART_KEY)];
  } catch {
    return false;
  }
};
// The painting picked (the theme's default when none is), for when no photo of your own is set.
export function homePainting(base) {
  try {
    return BY_ID[localStorage.getItem(ART_KEY)] || defaultPainting(base);
  } catch {
    return defaultPainting(base);
  }
}

// Picks a painting, which also puts away a photo of your own.
export function setHomePainting(id) {
  if (!BY_ID[id]) return;
  try {
    localStorage.removeItem(KEY);
    localStorage.setItem(ART_KEY, id);
  } catch {
    /* nothing kept */
  }
}

export function homePicture() {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

// A photo file, scaled to at most 1100 px on its longer side and saved as JPEG (about 150 to 300 kB).
// Rejects when the file isn't a picture or there's no room left to keep it.
export async function setHomePicture(file) {
  if (!file || !/^image\//.test(file.type)) throw new Error("not a picture");
  const bmp = await createImageBitmap(file);
  const k = Math.min(1, 1100 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * k);
  c.height = Math.round(bmp.height * k);
  c.getContext("2d").drawImage(bmp, 0, 0, c.width, c.height);
  bmp.close?.();
  const url = c.toDataURL("image/jpeg", 0.86);
  localStorage.setItem(KEY, url);
  return url;
}
