// The picture beside the home page headline: the 1639 tulip painting, one of ten other paintings, or
// a photo of your own (Settings → Appearance → Home page picture). The choice and a photo are kept on
// this computer, like the theme; a photo is scaled down first. Every painting is in the public domain
// (Wikimedia Commons, linked from its card), cropped to the frame in public/img/art. `bright` ones are
// dimmed a little in the dark theme, so they fade into the page like the tulips.
import { locx } from "./i18n.js";

const KEY = "ow.homePicture";
const ART_KEY = "ow.homeArt";

export const PAINTINGS = [
  { id: "tulips", img: "/img/tulips-2x.webp", title: locx("Hans Bollongier, Floral Still Life, 1639"), note: locx("Painted two years after tulip mania, the first famous market bubble, burst."), page: "https://commons.wikimedia.org/wiki/File:Stilleven_met_bloemen_Rijksmuseum_SK-A-799.jpeg" },
  { id: "wave", bright: true, img: "/img/art/wave.webp", title: locx("Hokusai, The Great Wave off Kanagawa, about 1831"), note: locx("From Thirty-six Views of Mount Fuji. The mountain sits small under the wave."), page: "https://commons.wikimedia.org/wiki/File:Tsunami_by_hokusai_19th_century.jpg" },
  { id: "railway", bright: true, img: "/img/art/railway.webp", title: locx("J. M. W. Turner, Rain, Steam and Speed, 1844"), note: locx("Painted as Britain's railway mania, a famous investment boom, was taking off."), page: "https://commons.wikimedia.org/wiki/File:Turner_-_Rain,_Steam_and_Speed_-_National_Gallery_file.jpg" },
  { id: "wanderer", bright: true, img: "/img/art/wanderer.webp", title: locx("Caspar David Friedrich, Wanderer above the Sea of Fog, about 1817"), note: locx("A traveller looks out over a landscape he can only partly see."), page: "https://commons.wikimedia.org/wiki/File:Caspar_David_Friedrich_-_Wanderer_above_the_sea_of_fog.jpg" },
  { id: "sierra", bright: true, img: "/img/art/sierra.webp", title: locx("Albert Bierstadt, Among the Sierra Nevada, California, 1868"), note: locx("Painted in Rome from sketches made on trips to the American West."), page: "https://commons.wikimedia.org/wiki/File:Albert_Bierstadt_-_Among_the_Sierra_Nevada,_California_-_Google_Art_Project.jpg" },
  { id: "papa", img: "/img/art/papa.webp", title: locx("Raja Ravi Varma, There Comes Papa, 1893"), note: locx("Ravi Varma also had his paintings printed, so that many could afford them."), page: "https://commons.wikimedia.org/wiki/File:Raja_Ravi_Varma,_There_Comes_Papa_(1893).jpg" },
  { id: "spring", img: "/img/art/spring.webp", title: locx("Guo Xi, Early Spring, 1072"), note: locx("A hanging scroll in ink on silk, painted for the Song dynasty court."), page: "https://commons.wikimedia.org/wiki/File:Guo_Xi_-_Early_Spring_(large).jpg" },
  { id: "starry", img: "/img/art/starry.webp", title: locx("Vincent van Gogh, The Starry Night, 1889"), note: locx("The view from his window in Saint-Rémy, before sunrise."), page: "https://commons.wikimedia.org/wiki/File:Van_Gogh_-_Starry_Night_-_Google_Art_Project.jpg" },
  { id: "sunrise", bright: true, img: "/img/art/sunrise.webp", title: locx("Claude Monet, Impression, Sunrise, 1872"), note: locx("The port of Le Havre at dawn. The painting gave Impressionism its name."), page: "https://commons.wikimedia.org/wiki/File:Monet_-_Impression,_Sunrise.jpg" },
  { id: "delft", bright: true, img: "/img/art/delft.webp", title: locx("Johannes Vermeer, View of Delft, about 1660"), note: locx("Delft had a chamber of the Dutch East India Company, the first listed company."), page: "https://commons.wikimedia.org/wiki/File:Vermeer-view-of-delft.jpg" },
  { id: "ruysch", img: "/img/art/ruysch.webp", title: locx("Rachel Ruysch, Still Life with Flowers on a Marble Tabletop, 1716"), note: locx("Ruysch was among the best-paid painters of her time."), page: "https://commons.wikimedia.org/wiki/File:Rachel_Ruysch_-_Still_life_with_flowers_on_a_marble_tabletop.jpg" },
];
const BY_ID = Object.fromEntries(PAINTINGS.map((p) => [p.id, p]));

// The painting picked (the tulips when none is), for when no photo of your own is set.
export function homePainting() {
  try {
    return BY_ID[localStorage.getItem(ART_KEY)] || PAINTINGS[0];
  } catch {
    return PAINTINGS[0];
  }
}

// Picks a painting, which also puts away a photo of your own.
export function setHomePainting(id) {
  if (!BY_ID[id]) return;
  try {
    localStorage.removeItem(KEY);
    if (id === PAINTINGS[0].id) localStorage.removeItem(ART_KEY);
    else localStorage.setItem(ART_KEY, id);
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
