import { describe, expect, it } from 'vitest';
import {
  formatDateToSpanish,
  formatInputDateForApi,
  formatSpanishDateForInput,
  parseSpanishDate,
} from '../src/utils/dateUtils';

describe('dateUtils', () => {
  it('parses valid Spanish dates', () => {
    const parsed = parseSpanishDate('05/01/2025');
    expect(parsed).not.toBeNull();
    expect(parsed?.getUTCFullYear()).toBe(2025);
    expect(parsed?.getUTCMonth()).toBe(0);
    expect(parsed?.getUTCDate()).toBe(5);
  });

  it('rejects invalid Spanish dates', () => {
    const parsed = parseSpanishDate('32/01/2025');
    expect(parsed).toBeNull();
  });

  it('formats to Spanish date', () => {
    expect(formatDateToSpanish('2025-02-14')).toBe('14/02/2025');
  });

  it('converts Spanish date to input format', () => {
    expect(formatSpanishDateForInput('14/02/2025')).toBe('2025-02-14');
  });

  it('converts input date to API format', () => {
    expect(formatInputDateForApi('2025-02-14')).toBe('14/02/2025');
  });
});
