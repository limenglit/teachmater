import { describe, it, expect } from 'vitest';
import { spokenSeatLabel } from './seat-speech';

describe('spoken seat label', () => {
  it('makes TTS say háng for the row number', () => {
    expect(spokenSeatLabel('第4行第2列')).toBe('第4航第2列');
    expect(spokenSeatLabel('第10行第3列')).toBe('第10航第3列');
    expect(spokenSeatLabel('第四行第二列')).toBe('第四航第二列');
  });

  it('leaves labels that never mention 行 alone', () => {
    expect(spokenSeatLabel('第3排第5号')).toBe('第3排第5号');
    expect(spokenSeatLabel('第2桌第1航第4号')).toBe('第2桌第1航第4号');
  });

  it('keeps 行 that is not a seat row', () => {
    expect(spokenSeatLabel('银行')).toBe('银行');
    expect(spokenSeatLabel('')).toBe('');
  });
});
