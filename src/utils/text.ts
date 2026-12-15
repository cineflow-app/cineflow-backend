/**
 * Normalizes Vietnamese & Latin text for accent-insensitive search:
 * - Converts đ/Đ -> d
 * - Strips Unicode combining diacritics (NFD)
 * - Lowercases and collapses whitespace
 */
export function normalizeVietnamese(input: string): string {
  return input
    .replace(/[đĐ]/g, 'd')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function buildMovieSearchText(
  title: string,
  description: string,
  genreNames: string[] = [],
): string {
  return normalizeVietnamese([title, genreNames.join(' '), description].join(' ')).slice(0, 4000);
}
