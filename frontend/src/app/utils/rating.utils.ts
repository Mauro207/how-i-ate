/**
 * Utility functions for rating-related operations
 */

/**
 * Converts a numeric rating to an array for star display
 * @param rating The rating value (typically 0-5)
 * @returns Array of 0s and 1s where 1 represents a filled star
 */
export function getStarArray(rating: number): number[] {
  return Array(5).fill(0).map((_, i) => i < Math.round(rating) ? 1 : 0);
}

/** Voto arrotondato al quarto di punto: 7.25 → "7+", 7.75 → "8-", altrimenti un decimale. */
export function formatRating(rating: number): string {
  const rounded = Math.round(rating * 4) / 4;
  const whole = Math.floor(rounded);
  const remainder = +(rounded - whole).toFixed(2);

  if (remainder === 0.25) return `${whole}+`;
  if (remainder === 0.75) return `${whole + 1}-`;

  return rounded.toFixed(1);
}
