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
import type { DataSaver } from './controls/saver.js';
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
  /** The levels of Data saver and the one in force. A control writes the player's `saver` attribute to change it. */
  readonly dataSaver: DataSaver;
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
 * The first element from `node` up, through shadow hosts, that decides its
 * player: a player, or a custom element with a `for` attribute. A custom
 * element only, because a `<label for>` around a control names a field.
 */
function decider(node: Node): HTMLElement | null {
  for (let current: Node | null = node; current !== null; current = above(current)) {
    if (!(current instanceof HTMLElement)) continue;
    if (current.localName === PLAYER) return current;
    if (current.localName.includes('-') && current.hasAttribute('for')) return current;
  }
  return null;
}

/** The player with `id` in the tree of `node`, else in the trees around it. */
function named(node: Node, id: string): HTMLElement | null {
  let root = node.getRootNode();
  for (;;) {
    const found = 'getElementById' in root ? (root as Document).getElementById(id) : null;
    if (found !== null) return found.localName === PLAYER ? found : null;
    if (!(root instanceof ShadowRoot)) return null;
    root = root.host.getRootNode();
  }
}

/**
 * Follows the player of a connected `node`, and returns the function that
 * stops. The player is the nearest one above the node. A `for` attribute
 * names another by its id, as `<label for>` names a field: on the node, or
 * on a custom element around it.
 *
 * `fn` gets the player once it is defined and upgraded, and null when the
 * node loses it. `outside` says a `for` decides and the node is not inside
 * the player it names. The node then carries `outside`, for its stylesheet
 * and the page's, also while the player it names is not in the page.
 *
 * A node inside its player follows its own `for` and nothing else, since a
 * move connects it again. A node outside one depends on the page: the
 * lookup runs again when an element comes or goes, and when an `id` or a
 * `for` changes.
 */
export function followPlayer(
  node: HTMLElement,
  fn: (player: PlayerHost | null, outside: boolean) => void,
): () => void {
  let current: HTMLElement | null = null;
  let wide: boolean | null = null;
  /** Bumped at each change, so a late upgrade answers only for the player still found. */
  let epoch = 0;
  const observer = new MutationObserver(() => {
    look();
  });
  const watch = (all: boolean): void => {
    if (all === wide) return;
    wide = all;
    observer.disconnect();
    observer.observe(node, { attributes: true, attributeFilter: ['for'] });
    if (!all) return;
    for (let root = node.getRootNode(); ; root = (root as ShadowRoot).host.getRootNode()) {
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['id', 'for'],
      });
      if (!(root instanceof ShadowRoot)) break;
    }
  };
  const look = (): void => {
    const from = decider(node);
    const direct = from !== null && from.localName === PLAYER;
    watch(!direct);
    const found = direct || from === null ? from : named(from, from.getAttribute('for') ?? '');
    // Outside: a `for` decides, and it does not name the player the node is in.
    let outside = from !== null && !direct;
    for (let up: Node | null = node; up !== null && outside; up = above(up)) outside = up !== found;
    node.toggleAttribute('outside', outside);
    if (found === current) return;
    if (current !== null) fn(null, false);
    current = found;
    epoch += 1;
    if (found === null) return;
    const mine = epoch;
    const ready = (): void => {
      if (mine !== epoch) return;
      // Defined, and this instance upgraded: `media` is on the prototype.
      customElements.upgrade(found);
      if ('media' in found) fn(found as PlayerHost, outside);
    };
    if ('media' in found) ready();
    else void customElements.whenDefined(PLAYER).then(ready);
  };
  look();
  return () => {
    epoch += 1;
    observer.disconnect();
    node.removeAttribute('outside');
  };
}
