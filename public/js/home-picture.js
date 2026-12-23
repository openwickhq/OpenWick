// The picture beside the home page headline: the 1639 tulip painting, or a photo of your own
// (Settings → Appearance → Home page picture). A photo is scaled down and kept on this computer,
// like the theme, and hangs in the painting's frame.
const KEY = "ow.homePicture";

export function homePicture() {
  try {
    return localStorage.getItem(KEY) || null;
  } catch {
    return null;
  }
}

export function clearHomePicture() {
  try {
    localStorage.removeItem(KEY);
  } catch {
    /* nothing kept */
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
