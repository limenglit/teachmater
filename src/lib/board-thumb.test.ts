import { describe, it, expect } from 'vitest';
import { boardThumbUrl, appendUniqueById } from './board-thumb';

describe('boardThumbUrl', () => {
  const base = 'https://x.example.co/storage/v1/object/public/board-media/b1/a.jpg';
  it('points stored images at the reduced-size renderer', () => {
    expect(boardThumbUrl(base)).toBe('https://x.example.co/storage/v1/render/image/public/board-media/b1/a.jpg?width=320&quality=60&resize=contain');
  });
  it('works for relayed same-origin links and keeps existing query', () => {
    expect(boardThumbUrl('/api/public/sb/storage/v1/object/public/m/a.PNG?v=2', 200))
      .toBe('/api/public/sb/storage/v1/render/image/public/m/a.PNG?v=2&width=200&quality=60&resize=contain');
  });
  it('returns null for images that cannot be resized', () => {
    expect(boardThumbUrl('https://other.site/pic.jpg')).toBeNull();
    expect(boardThumbUrl('https://x.example.co/storage/v1/object/public/m/a.gif')).toBeNull();
    expect(boardThumbUrl('https://x.example.co/storage/v1/object/public/m/a.mp4')).toBeNull();
    expect(boardThumbUrl('')).toBeNull();
    expect(boardThumbUrl(null)).toBeNull();
  });
  it('clamps the width', () => {
    expect(boardThumbUrl(base, 5000)).toContain('width=1024');
    expect(boardThumbUrl(base, 1)).toContain('width=64');
  });
});

describe('appendUniqueById', () => {
  it('skips rows already shown', () => {
    const out = appendUniqueById([{ id: 'a' }, { id: 'b' }], [{ id: 'b' }, { id: 'c' }]);
    expect(out.map(r => r.id)).toEqual(['a', 'b', 'c']);
  });
});
