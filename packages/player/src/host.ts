/**
 * What a control sees of the player it sits in: the video, the engine, the
 * core, and the element itself for its events and attributes. Declared
 * here and not imported from the element, because the element registers
 * the controls and a control that imported the element would close a cycle.
 * `MatteboxPlayerElement` implements it.
 *
 * This is the whole surface a control gets. A control that needs more
 * has found a gap in the player's public API, and the gap is the bug.
 */
import type {
  Block,
  Player,
  PlayerError,
  Programme,
  ProgrammeSource,
  Source,
  SourceVideoTrack,
} from '@mattebox/player-core';
import type { Mattebox, Stage } from 'mattebox';
import type { BreakMarks } from './controls/breaks.js';
import type { Captions } from './controls/captions.js';
import type { DrawerOptions } from './controls/drawer.js';
import type { Markers } from './controls/markers.js';
import type { Spots } from './controls/spots.js';
import type { Messages } from './messages.js';
import type { CastOptions, CastTarget, Remote } from './remote.js';
import { PLAYER } from './tags.js';

export type { Block };

export interface Tracker {
  /** What the diagnostics panel calls it. */
  readonly name: string;
  /** The id of the tracker's current session, which the diagnostics panel shows for support. */
  readonly session?: string | undefined;
  /** The id of the device the tracker reports, which the diagnostics panel shows too. */
  readonly device?: string | undefined;
  /** At the start of each programme, or at once when added during one. */
  start(programme: Programme, player: PlayerHost): void;
  /** At the end of the programme, at unload, or when removed during one. */
  stop(): void;
}

export interface Trackers {
  /** Adds a tracker; during a programme, it starts at once. */
  add(tracker: Tracker): void;
  /** Removes a tracker; during a programme, it stops at once. False when it was not there. */
  delete(tracker: Tracker): boolean;
  has(tracker: Tracker): boolean;
  /** The trackers, in the order they were added. */
  readonly list: readonly Tracker[];
}

/** A chapter of the programme, in seconds. */
export interface Chapter {
  readonly start: number;
  readonly end: number;
  readonly title: string;
  /** The URL of the chapter's picture. Only the engine's chapters carry one. */
  readonly image?: string;
}

export interface PlayerHost extends HTMLElement {
  /** What plays: the video, or the device that plays in its place. Not a DOM node. */
  readonly media: HTMLVideoElement;
  readonly engine: Mattebox | null;
  readonly player: Player | null;
  /** The fatal error of the current load, or null: a control attached after the event still sees it. */
  readonly error: PlayerError | null;
  /** What `block()` set, or null: a control attached after `blockchange` still sees it. */
  readonly blocked: Block | null;
  /** The ranges the page named: credits to skip, parts that must not play. */
  readonly markers: Markers;
  /** The programme's chapters, in order: the engine's, else the video's chapters track. */
  readonly chapters: readonly Chapter[];
  /** Where the programme's ad breaks are, for the seek bar, by owner. */
  readonly breaks: BreakMarks;
  /** The moments add-ons point at on the seek bar, such as what a search found, by owner. */
  readonly spots: Spots;
  /** The text add-ons draw over the picture, such as live captions, in the look of the subtitles, by owner. */
  readonly captions: Captions;
  /** What the current load resolved to, with what a connector said of the programme; null without one. */
  readonly programme: Programme | null;
  /** The sources to load when there is no `src` attribute; setting it loads them. */
  sources: readonly ProgrammeSource[] | null;
  /** The page's trackers, started at each programme. */
  readonly trackers: Trackers;
  /** Loads the sources again, in the order a load reads them. */
  retry(): void;
  /** The other versions of the picture the source names at their own URLs. */
  readonly videoSources: readonly SourceVideoTrack[];
  /** The version of `videoSources` that plays, or null for the source itself. */
  readonly videoSource: SourceVideoTrack | null;
  selectVideoSource(track: SourceVideoTrack | null): void;
  /** Loads another source of the same programme in place, holding the frame and the controls. */
  switchSource(source: Source): void;
  /** Plays a source in the programme's place, such as an ad; no `sourcechange` fires. */
  interrupt(source: Source): Promise<void>;
  /** Plays the programme again where `interrupt` left it. */
  resume(options?: { readonly at?: number | null; readonly playing?: boolean }): Promise<void>;
  /** `interrupt` plays in the programme's place. */
  readonly interrupted: boolean;
  /** The device that plays in the video's place, or null. The `casting` attribute carries its kind. */
  readonly casting: CastTarget | null;
  /** Hands playback to a device, for a cast package. Returns the function that ends the cast. */
  cast(remote: Remote, options?: CastOptions): () => void;
  /** The language tag the words come from, or empty for English. */
  readonly locale: string;
  /**
   * The word of `id` in the player's language, or undefined, where the
   * control's own English applies. The player fires `localechange` when
   * the words change.
   */
  message(id: keyof Messages): string | undefined;
  /**
   * Shows a control's nodes in a drawer over the page, and returns the
   * function that closes it and puts them back. The nodes are siblings, in
   * order, in the control's shadow root. Null when the sheet stays inside
   * the player: without `drawer` on the control or on the player, on a
   * player that is not compact, or in a browser without a modal dialog.
   */
  drawer(nodes: readonly HTMLElement[], options: DrawerOptions): (() => void) | null;
}

/**
 * A package that adds to every player: the engine stages it needs, which
 * join whatever stack the player builds, and what it does on each player.
 * `@mattebox/player-ads` is one: it adds the `interstitials` stage and
 * draws the ad controls.
 */
export interface PlayerAddon {
  readonly name: string;
  /** Fresh stages for each engine. A stage the stack has already, by name, is not added twice. */
  stages?(): readonly Stage[];
  /**
   * The add-on needs the engine: where MediaSource plays HLS, Safari's own
   * HLS is not preferred, since it reports nothing the add-on reads. An
   * element inside the player asks the same with a `needsEngine` property
   * that is true. `native-hls="on"` on the player prefers it again.
   */
  readonly engine?: boolean;
  /** Runs when a player connects, and the function it returns when it leaves the page. */
  attach?(player: PlayerHost): (() => void) | undefined;
  /**
   * What the add-on sends with a load to a device that plays in the
   * video's place, as plain JSON: it goes under the add-on's `name`. The
   * page of the device reads it. Undefined sends nothing.
   */
  remoteData?(player: PlayerHost): unknown;
}

/**
 * The player's `<video>` node, for an API that takes the element itself,
 * such as an observer, or to tell a click on it. `player.media` is not a
 * node. Null before the player is in the page.
 */
export function videoOf(player: HTMLElement): HTMLVideoElement | null {
  return player.querySelector<HTMLVideoElement>(':scope > video');
}

/** The parent, or the host of the shadow root `node` sits in, or null at the document. */
function above(node: Node): Node | null {
  const parent = node.parentNode;
  if (parent !== null) return parent;
  return node instanceof ShadowRoot ? node.host : null;
}

/**
 * The nearest player above `node`, through shadow hosts, or null outside
 * one. The element found may not be upgraded yet; the caller waits for the
 * definition before reading it.
 */
export function findPlayer(node: Node): HTMLElement | null {
  let current: Node | null = node;
  while (current !== null) {
    if (current instanceof HTMLElement && current.localName === PLAYER) return current;
    current = above(current);
  }
  return null;
}
