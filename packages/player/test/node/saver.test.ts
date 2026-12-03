import type { Rendition } from 'mattebox';
import { describe, expect, it } from 'vitest';
import { hourly, SAVER_LEVELS, saverCap, saverHold } from '../../src/controls/saver.js';

/** Video renditions of these peak bitrates, in bits per second. */
function ladder(...bitrates: number[]): Rendition[] {
  return bitrates.map((bitrate) => ({
    id: `v-${bitrate}`,
    bitrate,
    codecs: 'avc1.640028',
    mimeType: 'video/mp4',
    segments: [],
  }));
}

describe('the data saver levels', () => {
  it('are balanced at 2500 kbit/s, strong at 1200 and maximum at 500, in that order', () => {
    expect(SAVER_LEVELS).toEqual([
      ['balanced', 2500],
      ['strong', 1200],
      ['maximum', 500],
    ]);
  });

  it('take the cap a page gives, a positive number of kilobits per second', () => {
    expect(saverCap('3000', 2500)).toBe(3000);
    expect(saverCap('800.5', 1200)).toBe(800.5);
    expect(saverCap(' 1500 ', 1200)).toBe(1500);
  });

  it('go away for off', () => {
    expect(saverCap('off', 500)).toBeNull();
  });

  it('keep their default without an attribute, and for a value that is no cap', () => {
    expect(saverCap(null, 2500)).toBe(2500);
    for (const value of ['', ' ', '0', '-300', 'fast', 'OFF', 'none', 'NaN', 'Infinity', '12px']) {
      expect(saverCap(value, 1200)).toBe(1200);
    }
  });
});

describe('the bitrate a cap holds the engine at', () => {
  it('is the cap where a rendition is at it or under', () => {
    expect(saverHold(ladder(6_000_000, 2_500_000, 800_000), 2_500_000)).toBe(2_500_000);
    expect(saverHold(ladder(6_000_000, 2_900_000, 800_000), 1_200_000)).toBe(1_200_000);
    // A rendition at the cap exactly is allowed.
    expect(saverHold(ladder(6_000_000, 500_000), 500_000)).toBe(500_000);
  });

  it('is the lowest bitrate of the stream where no rendition is that low', () => {
    expect(saverHold(ladder(6_000_000, 2_900_000, 800_000), 500_000)).toBe(800_000);
    expect(saverHold(ladder(9_000_000, 6_000_000), 2_500_000)).toBe(6_000_000);
  });
});

describe('the data an hour takes', () => {
  it('is gigabytes with one decimal', () => {
    // The three default caps.
    expect(hourly(2_500_000)).toEqual([1.1, true]);
    expect(hourly(1_200_000)).toEqual([0.5, true]);
    expect(hourly(500_000)).toEqual([0.2, true]);
    expect(hourly(16_800_000)).toEqual([7.6, true]);
    // 0.1 GB an hour is 222 222 bits per second.
    expect(hourly(222_223)).toEqual([0.1, true]);
  });

  it('is whole megabytes under 0.1 GB', () => {
    expect(hourly(222_000)).toEqual([100, false]);
    expect(hourly(180_000)).toEqual([81, false]);
    expect(hourly(64_000)).toEqual([29, false]);
  });
});
