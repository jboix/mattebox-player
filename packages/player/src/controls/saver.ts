/**
 * What the Data saver page offers: three fixed levels, each a cap on the
 * bitrate. Nothing here reads a height. Pure, node-tested.
 */
import type { Rendition } from 'mattebox';

/**
 * The levels, lightest first, each with its default cap in kilobits per
 * second. A level is the same word and the same cap on every stream, so a
 * preference keeps it, and the page reads the same whatever plays.
 */
export const SAVER_LEVELS = [
  ['balanced', 2500],
  ['strong', 1200],
  ['maximum', 500],
] as const;

/** A level's word, as the player's `saver` attribute holds it. */
export type SaverLevel = (typeof SAVER_LEVELS)[number][0];

/**
 * The cap a page gives a level, in kilobits per second, from the value of
 * its attribute: a positive number, or null for `off`, which takes the
 * level away. Any other value, and no attribute, gives `fallback`.
 */
export function saverCap(value: string | null, fallback: number): number | null {
  if (value === 'off') return null;
  const cap = Number(value);
  return Number.isFinite(cap) && cap > 0 ? cap : fallback;
}

/**
 * The bitrate the engine is held at for a cap, both in bits per second:
 * the cap, or the lowest bitrate of the stream where no rendition is at
 * the cap or under. The level then saves the most the stream allows.
 */
export function saverHold(renditions: readonly Rendition[], cap: number): number {
  return Math.max(cap, Math.min(...renditions.map((rendition) => rendition.bitrate)));
}

/**
 * The data an hour at `bitrate` takes: gigabytes with one decimal, or
 * whole megabytes under 0.1 GB. A gigabyte is 1000 megabytes, as a mobile
 * plan counts it.
 */
export function hourly(bitrate: number): readonly [amount: number, gigabytes: boolean] {
  const megabytes = (bitrate * 3600) / 8e6;
  return megabytes < 100
    ? [Math.round(megabytes), false]
    : [Math.round(megabytes / 100) / 10, true];
}
