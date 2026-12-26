/**
 * Data saver: three fixed levels, each a cap on the bitrate. Nothing here
 * reads a height. The player holds the level and applies its cap, so a
 * level works on a page without a quality menu. The menu shows the levels
 * and writes the viewer's choice to the player.
 */
import type { Mattebox, Rendition } from 'mattebox';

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

/** The player's attribute that holds the level, and the start of the ones that hold the caps. */
export const SAVER = 'saver';
/** Every attribute of the player that Data saver reads. */
export const SAVER_ATTRIBUTES: readonly string[] = [
  SAVER,
  ...SAVER_LEVELS.map(([name]) => `${SAVER}-${name}`),
];
/** The name of the player's constraint in `engine.quality.constraints`. */
const CAP = 'mbx-data-saver';

/** The data saver of a player, for a control that offers its levels. */
export interface DataSaver {
  /**
   * The levels the page offers, each with its cap in kilobits per second.
   * Empty without an engine, and on a stream of one bitrate, which has
   * nothing to be held under.
   */
  readonly levels: ReadonlyArray<readonly [level: SaverLevel, cap: number]>;
  /** The level in force, or null for none. */
  readonly level: SaverLevel | null;
}

interface SaverPlayer {
  readonly engine: Mattebox | null;
  getAttribute(name: string): string | null;
}

/**
 * The data saver of `player`. The element calls `follow` with each engine,
 * and null for none, and `apply` when one of the attributes changes.
 */
export function createDataSaver(player: SaverPlayer): DataSaver & {
  apply(): void;
  follow(engine: Mattebox | null): void;
} {
  let followed: Mattebox | null = null;
  let offs: ReadonlyArray<() => void> = [];
  /** Whether the engine was given a cap, which is then released. */
  let capped = false;
  const levels = (): DataSaver['levels'] => {
    const list = player.engine?.quality.selectable ?? [];
    if (new Set(list.map((rendition) => rendition.bitrate)).size < 2) return [];
    const offered: Array<readonly [SaverLevel, number]> = [];
    for (const [name, fallback] of SAVER_LEVELS) {
      const cap = saverCap(player.getAttribute(`${SAVER}-${name}`), fallback);
      if (cap !== null) offered.push([name, cap]);
    }
    return offered;
  };
  // Another word, a number or a level the page turned off is no level. The
  // attribute stays as it is, for a page that offers the level.
  const current = () => {
    const wanted = player.getAttribute(SAVER);
    return wanted === null ? undefined : levels().find(([name]) => name === wanted);
  };
  const apply = (): void => {
    const quality = player.engine?.quality;
    if (quality === undefined) return;
    const level = current();
    // A pin plays what it names: the cap holds the automatic choice only.
    if (level === undefined || quality.pinned !== null) {
      if (capped) quality.release(CAP);
      capped = false;
      return;
    }
    // Engine gap: a cap no rendition meets is dropped, and the whole ladder
    // plays (engine guide chapter 05). A data saver wants the lowest
    // rendition then, as a pin outside the allowed set takes the nearest.
    // So this reads the bitrates and raises the cap to the lowest. A
    // constraint that falls back to the nearest rendition would make this
    // one call.
    const maxBitrate = saverHold(quality.selectable, level[1] * 1000);
    // Engine gap: `unload` drops every constraint, and a load takes none.
    // The cap is registered again at each session, once the manifest is
    // read, so the first segment may be fetched above it.
    if (quality.constraints.get(CAP)?.maxBitrate !== maxBitrate) {
      quality.constrain(CAP, { maxBitrate });
    }
    capped = true;
  };
  return {
    get levels() {
      return levels();
    },
    get level() {
      return current()?.[0] ?? null;
    },
    apply,
    follow(engine) {
      if (engine !== followed) {
        for (const off of offs) off();
        followed = engine;
        capped = false;
        offs =
          engine === null
            ? []
            : [
                engine.on('tracks:changed', apply),
                // A switch of the video track, such as to the I-frame track
                // for a scrub, changes the renditions without this list.
                engine.on('tracks:selected', apply),
                engine.on('quality:constraints-unsatisfiable', apply),
                engine.on('quality:pinned', apply),
              ];
      }
      apply();
    },
  };
}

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
