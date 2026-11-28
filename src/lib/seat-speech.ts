// Spoken copy of a seat label.
//
// Chinese text-to-speech reads 「行」 as xíng inside "第4行第2列", but the
// seat-row reading is háng. Web Speech exposes no SSML/phoneme control, so the
// only reliable fix is to swap the character in the spoken string for 航 —
// a character with a single reading, háng — while the screen keeps showing 行.
//
// Only a 行 that directly follows a number (Arabic or Chinese) is a seat-row
// marker, so words like 行列 or 银行 are left untouched.
const ROW_AFTER_NUMBER = /([0-9０-９〇一二三四五六七八九十百千零两])行/g;

export function spokenSeatLabel(label: string): string {
  return (label || '').replace(ROW_AFTER_NUMBER, '$1航');
}
