import { describe, it, expect } from 'vitest';
import { buildMovieSearchText, normalizeVietnamese } from '../src/utils/text.js';

describe('Vietnamese accent-insensitive search utils', () => {
  it('strips Vietnamese diacritics and maps đ/Đ to d', () => {
    expect(normalizeVietnamese('Bố Già — Web Drama Full')).toBe('bo gia web drama full');
    expect(normalizeVietnamese('Chuyển Sinh Thành Quý Tộc Mùa 3')).toBe(
      'chuyen sinh thanh quy toc mua 3',
    );
    expect(normalizeVietnamese('Đất Rừng Phương Nam')).toBe('dat rung phuong nam');
    expect(normalizeVietnamese('Mặt Nạ Chu Sa Tập 9 (Vietsub)')).toBe(
      'mat na chu sa tap 9 vietsub',
    );
  });

  it('builds combined normalized movie search text with genres', () => {
    const text = buildMovieSearchText('Bố Già', 'Phim gia đình cảm động', ['Phim Việt Nam', 'Hài hước']);
    expect(text).toContain('bo gia');
    expect(text).toContain('phim viet nam');
    expect(text).toContain('hai huoc');
    expect(text).toContain('cam dong');
  });
});
