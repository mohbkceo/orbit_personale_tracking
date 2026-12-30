import { afterEach, expect, it, vi } from 'vitest';
import { saveAnnualDraft, readAnnualDraft } from './annualDraft.js';

const info = { fullName: 'Test Example', phone: '0550000000', address: 'Test town' };

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('prefills only the selected plan and discards the draft at checkout', () => {
  const storage = new Map();
  vi.stubGlobal('sessionStorage', {
    getItem: (key) => storage.get(key),
    setItem: (key, value) => storage.set(key, value),
    removeItem: (key) => storage.delete(key),
  });
  saveAnnualDraft('plus', info);
  expect(readAnnualDraft('different')).toBeUndefined();
  expect(readAnnualDraft('plus')).toEqual(info);
  expect(readAnnualDraft('plus', true)).toEqual(info);
  expect(storage.size).toBe(0);
  vi.useFakeTimers();
  saveAnnualDraft('plus', info);
  vi.advanceTimersByTime(600001);
  expect(readAnnualDraft('plus')).toBeUndefined();
  expect(storage.size).toBe(0);
});

it('continues without prefill when storage is unavailable', () => {
  vi.stubGlobal('sessionStorage', undefined);
  saveAnnualDraft('plus', info);
  expect(readAnnualDraft('plus')).toBeUndefined();
});
