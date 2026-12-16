/**
 * Small previews for whiteboard images. Stored images are served by the
 * storage image renderer at a reduced width (about 15KB instead of 200-700KB),
 * which keeps a full classroom of phones from saturating the room's Wi-Fi.
 */
const PUBLIC_OBJECT = '/storage/v1/object/public/';
const PUBLIC_RENDER = '/storage/v1/render/image/public/';
const RENDERABLE = /\.(jpe?g|png|webp)$/i;

/** Returns a reduced-size URL, or null when the image cannot be resized (external link, gif, svg…). */
export function boardThumbUrl(url: string | null | undefined, width = 320): string | null {
  if (!url) return null;
  const at = url.indexOf(PUBLIC_OBJECT);
  if (at < 0) return null;
  const [path = '', query] = url.slice(at + PUBLIC_OBJECT.length).split('?');
  if (!path || !RENDERABLE.test(path)) return null;
  const w = Math.max(64, Math.min(1024, Math.round(width)));
  const params = `width=${w}&quality=60&resize=contain`;
  return `${url.slice(0, at)}${PUBLIC_RENDER}${path}?${query ? `${query}&` : ''}${params}`;
}

/** Appends a page of rows to a list, skipping ids already present (new cards shift offsets). */
export function appendUniqueById<T extends { id: string }>(prev: T[], page: T[]): T[] {
  const seen = new Set(prev.map(r => r.id));
  const out = prev.slice();
  for (const row of page) {
    if (!seen.has(row.id)) { seen.add(row.id); out.push(row); }
  }
  return out;
}
