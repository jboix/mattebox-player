/**
 * <mattebox-player>: a real <video> as a light-DOM child, so the integrator
 * can reach it, and the error surface in shadow DOM. The element never
 * forwards or wraps a media element member: play, pause, seek, volume and
 * the rest live on the video, where the browser, Picture-in-Picture and the
 * OS media session already find them.
 *
 * The controls are elements the page places inside, beside the video, and
 * the stage slots them over the picture. The element appends none of its
 * own: the composition is the page's in every mode, and `none` hides every
 * child but the video. The element reflects the video's state as
 * attributes on itself, `paused`, `playing`, `ended`, `muted`, `audio`,
 * `started` and `waiting`, for the page's stylesheet and the controls
 * alike.
 *
 * No class fields, `#private` or otherwise: the ES2015 build would lower
 * them into runtime helpers, and the emit check bans helpers. Statics are
 * getters and instance state is declared, then assigned in the constructor.
 */

import type {
  Connector,
  FramePacking,
  Handler,
  Player,
  PlayerError,
  Programme,
  ProgrammeSource,
  Projection,
  Session,
  Source,
  SourceVideoTrack,
} from '@mattebox/player-core';
import {
  createPlayer,
  inferType,
  matteboxHandler,
  nativeHandler,
  preferNativeHls,
  seek,
} from '@mattebox/player-core';
import type { KernelConfig, Mattebox, Stage } from 'mattebox';
import type { AttachEmeOptions } from 'mattebox/eme';
import type { Announcer } from './announcer.js';
import { announcer } from './announcer.js';
import { type BreakMarks, createBreakMarks } from './controls/breaks.js';
import type { Caption, CaptionLayer, Captions } from './controls/captions.js';
import { captionLayer } from './controls/captions.js';
import { type Chapter, chapters as chaptersOf } from './controls/chapters.js';
import type { DrawerOptions } from './controls/drawer.js';
import { drawer } from './controls/drawer.js';
import type { Marker, Markers } from './controls/markers.js';
import { createMarkers } from './controls/markers.js';
import { fraction, spans } from './controls/ranges.js';
import { createDataSaver, type DataSaver, SAVER_ATTRIBUTES } from './controls/saver.js';
import { live as liveOf, span } from './controls/session.js';
import { createSpots, type Spots } from './controls/spots.js';
import { languageName } from './controls/track-names.js';
import type { Block, PlayerAddon, PlayerHost } from './host.js';
import type { LocaleSource } from './locales.js';
import { addLocale, load, onLocales, registered, wordsNow } from './locales.js';
import type { Media } from './media.js';
import { createMedia } from './media.js';
import type { Messages, Words } from './messages.js';
import { namespaces } from './namespaces.js';
import { drmGuard, resolvePreset } from './presets.js';
import type { CastOptions, CastTarget, Remote, RemoteLoad, TextFile } from './remote.js';
import { STYLE } from './style.js';
import type { ErrorSurface } from './surface.js';
import { errorSurface } from './surface.js';
import { ERROR_SCREEN, PLAYER } from './tags.js';
import { textIn } from './text.js';
import type { Tracker, TrackerRunner, Trackers } from './trackers.js';
import { createTrackers } from './trackers.js';
import type { Chosen } from './video-sources.js';
import {
  chosen,
  holdFrame,
  markupVideoTracks,
  onNextFrame,
  restore,
  resume,
  versionSource,
} from './video-sources.js';

/**
 * `off` keeps HLS on the engine in Safari. Anything else lets Safari play
 * HLS itself: FairPlay, AirPlay, Low-Latency HLS and the platform's
 * fullscreen then work as Apple built them. Changing it reloads.
 */
const NATIVE_HLS = 'native-hls';

/**
 * Attributes forwarded onto the video as attributes, never as properties.
 * `disablepictureinpicture` also hides the browser's own picture-in-picture
 * toggle, which Firefox draws over every video that lacks it.
 */
const FORWARDED = ['autoplay', 'muted', 'poster', 'crossorigin', 'disablepictureinpicture'];

const LICENSE_URL = 'license-url';

/** The language the page chose, over the nearest `lang`. */
const LANGUAGE = 'language';

/** Carried through a switch: the play state from before it, `playing` or `paused`. */
const SWITCHING = 'switching';

/** Whether the browser has EME, so a source may bring DRM. */
function emeAvailable(): boolean {
  return drmGuard().without === undefined;
}

/** `source` without its DRM, for a browser without EME. Every other field stays. */
function withoutDrm({ drm: _, ...rest }: Source): Source {
  return rest;
}
const CERTIFICATE_URL = 'certificate-url';

/** Everything else the element watches. Changing any of them reloads. */
const OWN = ['src', 'type', 'preset', LICENSE_URL, CERTIFICATE_URL, 'thumbnails', NATIVE_HLS];

/**
 * The chapters file URL. A session with the engine's `chapters` namespace
 * loads it there: through the engine's transport, so request hooks apply,
 * and in every format the engine reads. Any other session gets a
 * `<track kind="chapters">` on the video, hidden so its cues load and
 * nothing is drawn. The seek bar and the chapters menu read either.
 * Changing it never reloads the source.
 */
const CHAPTERS = 'chapters';

/**
 * The one attribute whose meaning the element owns: `native` keeps the
 * browser's controls on the video, `custom` swaps them for the controls the
 * page placed inside, `none` takes the browser's off and hides every child
 * but the video. Anything else is `native`. Changing it never touches the
 * session.
 */
const CONTROLS = 'controls';

/**
 * Inline playback, on until the page writes `playsinline="false"`, the way
 * `spellcheck` and `draggable` are on until told otherwise. An iPhone takes
 * a video without `playsinline` to its own fullscreen on play, where no
 * control the page placed shows. Changing it never reloads.
 */
const PLAYSINLINE = 'playsinline';

/**
 * The size tier the controls draw for: `compact` on a small player, such
 * as a phone held upright, `wide` on a large one, such as a TV or
 * fullscreen, and `regular` between. The element measures itself and sets
 * the attribute, so a stylesheet matches `mattebox-player[layout="compact"]`.
 * A page that writes one of the three values fixes it, and removing the
 * attribute hands it back. The player's own box decides, not the screen:
 * a small embed on a desktop is compact, and a phone in fullscreen is not.
 */
const LAYOUT = 'layout';
const LAYOUTS = ['compact', 'regular', 'wide'];
/** Set by the seek bar while the stream can be sought: every stream but a live one with a short window. */
const SEEKABLE = 'seekable';

/**
 * Where a compact player shows a menu or the playlist. Without the
 * attribute they are sheets inside the player, over the picture. With it,
 * they open in a drawer over the page, from the foot of the viewport, where
 * a list has the room a small player lacks. A player that is not compact
 * has room for its popups and ignores the attribute. It is a boolean
 * attribute, read when a control opens. A control's own `drawer` wins over
 * the player's, and `drawer="off"` on either keeps the sheet inside the
 * player.
 */
const DRAWER = 'drawer';
/** Under either, the player is compact. */
const COMPACT_WIDTH = 480;
const COMPACT_HEIGHT = 320;
/** From both, the player is wide. */
const WIDE_WIDTH = 1280;
const WIDE_HEIGHT = 700;

/** The video's state, as attributes on the element, read on the events the video fires for it. */
const STATE_EVENTS = [
  'play',
  'pause',
  'ended',
  // A seek back from the end leaves `ended` with no play, pause or ended event.
  'seeked',
  'emptied',
  'volumechange',
  'loadedmetadata',
  'resize',
  'playing',
  'waiting',
  'canplay',
];

/** What moves the position or the buffer, besides the events of the state. */
const POSITION_EVENTS = ['timeupdate', 'progress', 'durationchange'];

/**
 * How long the position waits to be written while the clock moves it. A
 * write restyles every control, about seven times the work of the rest of
 * a `timeupdate`. A change of state writes at once.
 */
const PLACE_MS = 1000;

/**
 * How long the video waits for data before the live region says so. A
 * seek within the buffer waits for less, and saying it would only be noise.
 */
const LOADING_MS = 1000;

/** A track's name for the live region: its name in the stream, else its language's in `locale`. */
function trackName(name: string | undefined, lang: string | undefined, locale: string): string {
  return name || (lang && (languageName(lang, locale || undefined) ?? lang)) || '';
}

/** The stages that register a key system, which a native session's DRM offers. */
const KEY_SYSTEMS = ['eme-fairplay', 'eme-cenc'];

/** Every stage the engine ships. A narrower preset is optimization. */
const DEFAULT_PRESET = 'full';

/**
 * What the element dispatches. `error` is also a standard DOM event name, so
 * without these overloads a listener on it is typed as `ErrorEvent` and the
 * payload needs a double cast. They are declarations only: no runtime bytes.
 */
export interface MatteboxPlayerEventMap {
  sourcechange: CustomEvent<Session | null>;
  /** A device plays in the video's place, or stopped: the target, or null. */
  castingchange: CustomEvent<CastTarget | null>;
  /** The size tier changed: `compact`, `regular` or `wide`. */
  layoutchange: CustomEvent<string>;
  error: CustomEvent<PlayerError>;
  /** The markers changed: set by the page, or cleared by a new source. */
  markerschange: CustomEvent<readonly Marker[]>;
  /** Playback reached a blocked range and moved past it. */
  blocked: CustomEvent<Marker>;
  /** The page called `block()` or `unblock()`, or a new source cleared the block: the block, or null. */
  blockchange: CustomEvent<Block | null>;
  /** A load resolved what it plays, before the session: the programme, or null at unload. */
  programmechange: CustomEvent<Programme | null>;
  /** A tracker was added, removed, started or stopped: the trackers. */
  trackerschange: CustomEvent<readonly Tracker[]>;
  /** An owner set its captions: every owner's captions, from the top. */
  captionschange: CustomEvent<readonly Caption[]>;
}

export interface MatteboxPlayerElement {
  addEventListener<K extends keyof MatteboxPlayerEventMap>(
    type: K,
    listener: (this: MatteboxPlayerElement, event: MatteboxPlayerEventMap[K]) => void,
    options?: boolean | AddEventListenerOptions,
  ): void;
  addEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | AddEventListenerOptions,
  ): void;
  removeEventListener<K extends keyof MatteboxPlayerEventMap>(
    type: K,
    listener: (this: MatteboxPlayerElement, event: MatteboxPlayerEventMap[K]) => void,
    options?: boolean | EventListenerOptions,
  ): void;
  removeEventListener(
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: boolean | EventListenerOptions,
  ): void;
}

export interface MatteboxPlayerOptions {
  /** The whole chain, in order. Takes precedence over `stages` and the `preset` attribute. */
  readonly handlers?: readonly Handler[];
  /** Stages for the mattebox handler. Takes precedence over the `preset` attribute. */
  readonly stages?: readonly Stage[];
  /**
   * Kernel tuning for the engines the elements build, `traceCapacity` among
   * it. A page decision, like the stages, so not an attribute. Ignored with
   * `handlers`, which carry their own.
   */
  readonly config?: Partial<KernelConfig>;
  /**
   * DRM for a native session, as `attachEme` from `mattebox/eme` takes it:
   * `keySystems`, `licenseUrl`, `licenseUrls`, `requestHook`. Without
   * `keySystems` the session offers the key-system stages of the engine's
   * stack. The `license-url` attribute overrides `licenseUrl`, and
   * `certificate-url` gives the FairPlay certificate. Ignored
   * with `handlers`, which carry their own.
   */
  readonly drm?: AttachEmeOptions;
  /**
   * One per source type, such as `srgssr/urn`: a source of that type is a
   * programme id, or data you give, which the connector resolves to what
   * plays. Kept with `handlers`.
   */
  readonly connectors?: readonly Connector[];
  /**
   * Packages that add to every player, such as `ads()` from
   * `@mattebox/player-ads`: their stages join the stack, and each runs on
   * every player that connects. Ignored with `handlers`, apart from what
   * they run on the player.
   */
  readonly addons?: readonly PlayerAddon[];
}

/**
 * What `define()` recorded, for the elements the parser creates. It is the
 * one value shared across elements, because a page that writes only markup
 * still has to be able to say what the engine carries.
 */
let defaults: MatteboxPlayerOptions = {};

/**
 * The interface above merges only `addEventListener` and `removeEventListener`
 * overloads, which the class inherits from HTMLElement. The rule it suppresses
 * guards against properties an interface declares and a constructor never
 * assigns, and there are none.
 */
// biome-ignore lint/suspicious/noUnsafeDeclarationMerging: method overloads only, no properties
export class MatteboxPlayerElement extends HTMLElement implements PlayerHost {
  static get observedAttributes(): readonly string[] {
    return [
      ...FORWARDED,
      ...OWN,
      CONTROLS,
      CHAPTERS,
      PLAYSINLINE,
      LAYOUT,
      LANGUAGE,
      'lang',
      SEEKABLE,
      ...SAVER_ATTRIBUTES,
    ];
  }

  /**
   * Registers the words of a language for every player on the page. Each
   * source is a set of words or a function that loads one, which runs only
   * when a player shows that language. Later sources go over earlier ones,
   * so a page changes a shipped word by registering its own after it.
   * Players that show the language take the new words at once.
   */
  static addLocale(language: string, ...sources: readonly LocaleSource[]): void {
    addLocale(language, sources);
  }

  /**
   * Registers the element once, and records the stages markup-only pages
   * get. The controls register through their own entries, the package's
   * root entry importing every one; a control connected before its player
   * is defined waits for the definition.
   */
  static define(options?: MatteboxPlayerOptions): void {
    if (options !== undefined) defaults = options;
    if (customElements.get(PLAYER) === undefined) {
      customElements.define(PLAYER, MatteboxPlayerElement);
    }
  }

  declare private readonly node: HTMLVideoElement;
  /** `player.media`: the video, or the device that plays in its place. */
  declare private readonly playback: Media;
  /** Wraps the slot: the picture, and the controls over it or under it. */
  declare private readonly stage: HTMLDivElement;
  /** Whether the element gave itself a tabindex for the bar, to take back with it. */
  declare private focusable: boolean;
  declare private readonly surface: ErrorSurface;
  declare private readonly voice: Announcer;
  /** The words of the language shown, empty for English. */
  declare private words: Words;
  /** The language tag the player resolved, or empty without one. */
  declare private shown: string;
  /** Bumped on every resolution, so a slow loader does not win over a later choice. */
  declare private wordsEpoch: number;
  /** Ends the watch on registrations and on the page's `lang`. */
  declare private unwatch: (() => void) | null;
  /** Runs out when the video has waited `LOADING_MS`. */
  declare private slow: ReturnType<typeof setTimeout> | undefined;
  /** The wait before the position is written, while one runs. */
  declare private due: ReturnType<typeof setTimeout> | undefined;
  /** The audio track the live region last saw, so it says only a change. Undefined before the first play. */
  declare private heardAudio: string | undefined;
  /** The subtitle track it last saw: null for off, undefined before the first play. */
  declare private heardText: string | null | undefined;
  /** Stops listening to the current engine's track selection. */
  declare private offTracks: (() => void) | null;
  declare private readonly marks: Markers;
  declare private readonly breakMarks: BreakMarks;
  declare private readonly spotMarks: Spots;
  declare private readonly saving: ReturnType<typeof createDataSaver>;
  /** The chapters track element, while the `chapters` attribute names one and the engine takes none. */
  declare private track: HTMLTrackElement | null;
  /** The chapters URL the current session's engine was given, or null. */
  declare private given: string | null;
  /** The sources the page set from script, or null. */
  declare private list: readonly ProgrammeSource[] | null;
  declare private readonly tracking: TrackerRunner;
  /** The sources of the last run, as text: what tells a new `<source>` child from the ones already tried. */
  declare private tried: string;
  /** The options this element was constructed with, or null for the ones `define()` recorded. */
  declare private readonly own: MatteboxPlayerOptions | null;
  declare private core: Player | null;
  declare private current: Session | null;
  declare private failure: PlayerError | null;
  /** What `block()` set, or null. */
  declare private stop: Block | null;
  /** Whether an attribute change is the element's own reflection, which must not write back to the video. */
  declare private reflecting: boolean;
  /** Watches the element's box for `layout`, while connected. */
  declare private sizes: ResizeObserver | null;
  /** Draws the captions the owners give, over the picture. */
  declare private readonly layer: CaptionLayer;
  /** Stops the caption layer following the picture and the bar, while connected. */
  declare private unlayer: (() => void) | null;
  /** Whether the page wrote `layout`, so the element leaves it alone. */
  declare private fixed: boolean;
  /** The video has played once since its source was set: `started`, which tells a first play from a pause. */
  declare private started: boolean;
  /** The video waits for data: `waiting`, set on `waiting`, cleared once it can play. */
  declare private waiting: boolean;
  declare private offs: Array<() => void>;
  /** Where `interrupt` left the programme: its time, whether it played, its tracks. */
  declare private interruption: { at: number | null; playing: boolean; had: Chosen | null } | null;
  /** The device a cast package handed over with `cast()`, or null. */
  declare private device: Remote | null;
  /** The device plays in the video's place: the playback members are its own, and the video stays paused. */
  declare private away: boolean;
  /** Ends the cast that runs. */
  declare private uncast: (() => void) | null;
  /** The device that plays, for the `casting` attribute: the remote's target, or AirPlay's. */
  declare private target: CastTarget | null;
  /** The position and play state the next session takes to the device, set by a switch. */
  declare private handoff: { at: number | null; playing: boolean } | null;
  /** The session was live when the engine was suspended. A suspended engine no longer says. */
  declare private frozenLive: boolean;
  /** The add-ons attached to this player, with what each returned, run when it leaves the page. */
  declare private attached: Map<PlayerAddon, (() => void) | undefined>;
  /** Everything the element does to the player runs here, so it runs in order. */
  declare private queue: Promise<void>;
  /** Whether a run is queued and not yet started, so a burst of changes loads once. */
  declare private pending: boolean;
  /** The source the versions of `videoSources` belong to: the one that played before a switch. */
  declare private original: Source | null;
  /** The version that plays, or null for the programme itself. */
  declare private version: SourceVideoTrack | null;
  /** True while a version loads, so its `sourcechange` keeps the programme. */
  declare private switching: boolean;
  /** The source `switchSource` loaded, which a retry loads again, or null. */
  declare private switched: Source | null;
  /** Ends the hold of a switch: the poster and `switching` go back. Null without one. */
  declare private held: (() => void) | null;

  constructor(options?: MatteboxPlayerOptions) {
    super();
    this.own = options ?? null;
    this.focusable = false;
    this.track = null;
    this.given = null;
    this.list = null;
    this.tried = '';
    this.core = null;
    this.current = null;
    this.failure = null;
    this.stop = null;
    this.reflecting = false;
    this.sizes = null;
    this.fixed = false;
    this.started = false;
    this.waiting = false;
    this.offs = [];
    this.attached = new Map();
    this.interruption = null;
    this.device = null;
    this.away = false;
    this.uncast = null;
    this.target = null;
    this.handoff = null;
    this.frozenLive = false;
    this.queue = Promise.resolve();
    this.pending = false;
    this.original = null;
    this.version = null;
    this.switching = false;
    this.switched = null;
    this.held = null;
    this.words = {};
    this.shown = '';
    this.wordsEpoch = 0;
    this.unwatch = null;
    this.slow = undefined;
    this.due = undefined;
    this.heardAudio = undefined;
    this.heardText = undefined;
    this.offTracks = null;

    this.node = document.createElement('video');
    this.playback = createMedia(this.node);
    // Native until the `controls` attribute says otherwise, which arrives
    // through attributeChangedCallback: a constructor must not read attributes.
    this.node.controls = true;
    // Inline is the default, and the player's own attribute has not arrived
    // yet. Set as an attribute: not every browser has the `playsInline`
    // property. The fullscreen button still reaches the iPhone's fullscreen,
    // through `webkitEnterFullscreen`.
    this.node.setAttribute(PLAYSINLINE, '');
    // Through `media`, so the state follows the device while one plays.
    for (const name of STATE_EVENTS) {
      this.playback.media.addEventListener(name, () => {
        const was = this.waiting;
        this.note(name);
        this.reflect();
        this.tell(name, was);
      });
    }
    for (const name of POSITION_EVENTS) {
      this.playback.media.addEventListener(name, () => {
        // One write for the events of a second, with the values at its end.
        if (this.due !== undefined) return;
        this.due = setTimeout(() => {
          this.due = undefined;
          this.place();
        }, PLACE_MS);
      });
    }
    // A native session's tracks; an engine session's are on `tracks:selected`.
    const lists = this.node as { audioTracks?: EventTarget; textTracks: EventTarget };
    for (const list of [lists.audioTracks, lists.textTracks]) {
      list?.addEventListener('change', () => {
        this.tracks();
      });
    }
    // An error over a picture that then plays is wrong by definition.
    this.node.addEventListener('playing', () => {
      this.failure = null;
      this.reflect();
    });
    // While a device plays, the video never does: an `autoplay` or a page's
    // `play()` on the node is taken back.
    this.node.addEventListener('play', () => {
      if (this.away) this.node.pause();
    });
    // Safari plays the video on an AirPlay device and keeps the video reporting it.
    this.node.addEventListener('webkitcurrentplaybacktargetiswirelesschanged', () => {
      if (this.device !== null) return;
      const wireless =
        (this.node as { webkitCurrentPlaybackTargetIsWireless?: boolean })
          .webkitCurrentPlaybackTargetIsWireless === true;
      this.aim(wireless ? { kind: 'airplay', name: '' } : null);
    });
    // Through `media`: a blocked range is skipped on the device too.
    this.marks = createMarkers(this.playback.media, (name, detail) => this.emit(name, detail));
    this.breakMarks = createBreakMarks((list) => this.emit('breakschange', list));
    this.spotMarks = createSpots((list) => this.emit('spotschange', list));
    this.saving = createDataSaver(this);
    this.tracking = createTrackers(this, () => this.emit('trackerschange', this.tracking.list));
    this.stage = document.createElement('div');
    this.stage.setAttribute('part', 'stage');
    const slot = document.createElement('slot');
    // The parser connects the element before its children exist, so the
    // first run finds no `<source>`. A video starts its selection when a
    // `<source>` arrives and nothing is loaded, and so does this.
    slot.addEventListener('slotchange', () => {
      if (this.current === null && JSON.stringify(this.wanted()) !== this.tried) this.reload();
    });
    this.layer = captionLayer(this, this.node, (list) => this.emit('captionschange', list));
    this.unlayer = null;
    // Before the slot: a control the page placed at the layer's z-index, such
    // as the skip button, draws over the text and stays whole.
    this.stage.append(this.layer.root, slot);
    this.surface = errorSurface(
      () => {
        this.retry();
      },
      () => this.words.retry ?? 'Retry',
    );

    this.voice = announcer(this, (id) => this.words[id]);

    const root = this.attachShadow({ mode: 'open' });
    const style = document.createElement('style');
    style.textContent = STYLE;
    root.append(style, this.stage, this.surface.root, this.voice.root);
  }

  /**
   * What plays: the video, with everything the browser already does. While
   * a device plays in its place, the playback members are the device's.
   * A proxy and not the node: a page that needs the node reads the
   * `<video>` child of the player.
   */
  get media(): HTMLVideoElement {
    return this.playback.media;
  }

  /**
   * The programme's chapters, in order: the engine's when its session holds
   * some, else the video's chapters track. Read again on each access.
   */
  get chapters(): readonly Chapter[] {
    return chaptersOf(this.node, this.engine);
  }

  /** The ranges the page named in this source: credits to skip, parts that must not play. */
  get markers(): Markers {
    return this.marks;
  }

  /** Where the programme's ad breaks are, which the seek bar draws: each add-on gives its own. */
  get breaks(): BreakMarks {
    return this.breakMarks;
  }

  /** The moments add-ons point at, which the seek bar draws: each add-on gives its own. */
  get spots(): Spots {
    return this.spotMarks;
  }

  /** The levels of Data saver, the one in force, and its cap: the `saver` attributes. */
  get dataSaver(): DataSaver {
    return this.saving;
  }

  /** The text add-ons draw over the picture, in the look of the subtitles: each add-on gives its own. */
  get captions(): Captions {
    return this.layer.captions;
  }

  /**
   * The sources to try in order, set from script. The `src` attribute wins
   * over them, and they win over the `<source>` children. Setting them
   * loads, and null returns to the children.
   */
  get sources(): readonly ProgrammeSource[] | null {
    return this.list;
  }

  set sources(value: readonly ProgrammeSource[] | null) {
    this.list = value;
    // Markers, a block and an interruption belong to a source, as for `src`.
    if (this.marks.list.length > 0) this.marks.set([]);
    this.interruption = null;
    this.unblock();
    this.reload();
  }

  /**
   * The language the page chose for this player, which wins over the
   * nearest `lang` attribute. Empty follows `lang`. Setting it changes the
   * words of every control at once.
   */
  get language(): string {
    return this.getAttribute(LANGUAGE) ?? '';
  }

  set language(value: string) {
    if (value === '') this.removeAttribute(LANGUAGE);
    else this.setAttribute(LANGUAGE, value);
  }

  /** The language tag the words come from: `language`, else the nearest `lang`. Empty without either. */
  get locale(): string {
    return this.shown;
  }

  /** The word of `id` in the player's language, or undefined, where the control's English applies. */
  message(id: keyof Messages): string | undefined {
    return this.words[id];
  }

  /**
   * Shows a control's nodes in a drawer over the page and returns the
   * function that closes it. Null when the sheet stays inside the player:
   * without `drawer` on the control or on the player, on a player that is
   * not compact, or in a browser without a modal dialog.
   */
  drawer(nodes: readonly HTMLElement[], options: DrawerOptions): (() => void) | null {
    if (this.getAttribute(LAYOUT) !== 'compact') return null;
    // The control is the host of the shadow root its nodes are in. Its own
    // `drawer` decides, and the player's where it has none.
    const root = nodes[0]?.getRootNode();
    const control = root instanceof ShadowRoot ? root.host : null;
    const asked = control?.getAttribute(DRAWER) ?? this.getAttribute(DRAWER);
    return asked === null || asked === 'off' ? null : drawer(nodes, options);
  }

  /** Follows registrations and the document's `lang` until disconnect. */
  private watchLanguage(): void {
    const off = onLocales(() => {
      this.relocale();
    });
    // The page's language usually sits on <html>; a lang on another
    // ancestor is read at connect, and `language` covers a change there.
    const watch = new MutationObserver(() => {
      this.relocale();
    });
    watch.observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
    this.unwatch = () => {
      off();
      watch.disconnect();
    };
    this.relocale();
  }

  /** Resolves the language, takes its words, and tells the controls with `localechange`. */
  private relocale(): void {
    const tag = this.getAttribute(LANGUAGE) ?? this.closest('[lang]')?.getAttribute('lang') ?? '';
    const epoch = ++this.wordsEpoch;
    const take = (words: Words): void => {
      if (epoch !== this.wordsEpoch) return;
      this.shown = tag;
      this.words = words;
      this.showBlock();
      this.emit('localechange', tag);
    };
    const key = registered(tag);
    if (key === null) {
      take({});
      return;
    }
    const now = wordsNow(key);
    if (now !== null) {
      take(now);
      return;
    }
    // The words on screen stay until the language arrives; a loader that
    // fails leaves them.
    load(key).then(take, () => undefined);
  }

  /**
   * Loads the sources again, in the order a load reads them: the `src`
   * attribute, the `sources` property, then the `<source>` children. The
   * error screens' Retry calls it. On a version of `videoSources`, it
   * loads that version again.
   */
  retry(): void {
    const again =
      this.version === null ? this.switched : versionSource(this.version, emeAvailable());
    if (again === null) this.reload();
    else this.swap(again, null, false, null, false);
  }

  /**
   * Loads `source` in place of the one that plays, from the same position
   * and in the same play state, with the same audio and subtitle choice.
   * Use it for the same programme at another URL, such as its HLS and
   * DASH manifests. The last frame and the controls hold until the new
   * load shows a frame there. The markers stay, and the versions are the
   * ones `source` names. A new `src`, `sources` or `<source>` load
   * replaces it.
   */
  switchSource(source: Source): void {
    const media = this.playback.media;
    const at = Number.isFinite(media.duration) ? media.currentTime : null;
    const playing = !media.paused;
    const had = chosen(this.current?.engine ?? null);
    const clean = emeAvailable() ? source : withoutDrm(source);
    const was = this.version;
    this.original = clean;
    this.switched = clean;
    this.version = null;
    if (was !== null) this.emit('videosourcechange', null);
    this.swap(clean, at, playing, had, true);
  }

  /**
   * Plays `source` on the video in the programme's place, such as an ad of
   * `@mattebox/player-ads`. The programme, its markers and its trackers
   * stay, no `sourcechange` fires, and the controls drive the source as
   * they drive the programme. An error of the source is not the
   * programme's: listen to the video. `resume()` plays the programme again
   * where it stopped. Resolves once the source is loaded; rejects when no
   * handler plays it.
   */
  interrupt(source: Source): Promise<void> {
    const media = this.playback.media;
    this.interruption ??= {
      at: Number.isFinite(media.duration) ? media.currentTime : null,
      playing: !media.paused,
      had: chosen(this.current?.engine ?? null),
    };
    return this.queued(async () => {
      const core = await this.ensure();
      await core.interrupt(source);
      this.current = core.session;
      this.saving.follow(this.engine);
      if (this.away) this.hand(source, null, true, false);
      else this.node.play().catch(() => undefined);
    });
  }

  /**
   * Plays the programme again where `interrupt` left it, in the play state
   * it had, or as `options` says: `at` another position, such as its end
   * after a post-roll, and `playing`.
   */
  resume(options: { readonly at?: number | null; readonly playing?: boolean } = {}): Promise<void> {
    const left = this.interruption;
    if (left === null) return Promise.resolve();
    this.interruption = null;
    const at = options.at === undefined ? left.at : options.at;
    const playing = options.playing ?? left.playing;
    return this.queued(async () => {
      const core = await this.ensure();
      await core.resume(at ?? undefined);
      this.current = core.session;
      restore(this.current?.engine ?? null, left.had);
      this.saving.follow(this.engine);
      const session = this.current;
      // A cast that started during the interruption takes the programme here.
      if (this.device !== null && session !== null) this.hand(session.source, at, playing, true);
      else if (playing) this.node.play().catch(() => undefined);
    });
  }

  /** `interrupt` plays in the programme's place. */
  get interrupted(): boolean {
    return this.interruption !== null;
  }

  /** Runs `task` in the element's queue, and says how it went. */
  private queued(task: () => Promise<void>): Promise<void> {
    return new Promise((resolve, reject) => {
      this.enqueue(() => task().then(resolve, reject));
    });
  }

  /** The other versions of the picture the source names at their own URLs, for the video menu. */
  get videoSources(): readonly SourceVideoTrack[] {
    return this.original?.videoTracks ?? [];
  }

  /**
   * How the playing picture maps onto a sphere, for 360° video: the
   * source's `projection`, else the manifest's, else null for a flat one.
   * A version of `videoSources` is flat.
   */
  get projection(): Projection | null {
    if (this.version !== null) return null;
    const given = this.original?.projection;
    if (given !== undefined) return given;
    const track = this.current?.engine?.tracks.active('video');
    for (const rendition of track?.renditions ?? []) {
      if (rendition.projection !== undefined) return rendition.projection;
    }
    return null;
  }

  /**
   * How the playing frame holds a picture for each eye, for stereoscopic
   * video: the source's `framePacking`, else the stream's, else null for a
   * frame with one picture. A version of `videoSources` has one picture.
   */
  get framePacking(): FramePacking | null {
    if (this.version !== null) return null;
    const given = this.original?.framePacking;
    if (given !== undefined) return given;
    const track = this.current?.engine?.tracks.active('video');
    for (const rendition of track?.renditions ?? []) {
      if (rendition.framePacking !== undefined) return rendition.framePacking;
    }
    return null;
  }

  /** The version of `videoSources` that plays, or null for the source itself. */
  get videoSource(): SourceVideoTrack | null {
    return this.version;
  }

  /**
   * Plays a version of `videoSources`, or the source itself for null, from
   * the same position and in the same play state, with the same audio and
   * subtitle choice. A live source joins the version at its live edge.
   * Fires `videosourcechange`.
   */
  selectVideoSource(track: SourceVideoTrack | null): void {
    const programme = this.original;
    if (programme === null || track === this.version) return;
    if (track !== null && programme.videoTracks?.includes(track) !== true) return;
    const media = this.playback.media;
    const at = Number.isFinite(media.duration) ? media.currentTime : null;
    const playing = !media.paused;
    const had = chosen(this.current?.engine ?? null);
    this.version = track;
    this.emit('videosourcechange', track);
    this.swap(
      track === null ? programme : versionSource(track, emeAvailable()),
      at,
      playing,
      had,
      true,
    );
  }

  /**
   * Loads `source` under the programme that plays, and puts the position,
   * play state and tracks back. With `hold`, the last frame stays as the
   * poster and the player carries `switching`, the play state from
   * before, so the controls show that state through the load.
   */
  private swap(
    source: Source,
    at: number | null,
    playing: boolean,
    had: Chosen | null,
    hold: boolean,
  ): void {
    const media = this.node;
    this.held?.();
    let release: (() => void) | null = null;
    if (hold) {
      // Taken now, while the frame of the source that played is still on screen.
      const frame = holdFrame(media);
      const done = (): void => {
        frame?.();
        if (this.held !== done) return;
        this.held = null;
        this.removeAttribute(SWITCHING);
        this.reflect();
      };
      this.held = done;
      this.setAttribute(SWITCHING, playing ? 'playing' : 'paused');
      release = done;
    }
    this.enqueue(async () => {
      const core = await this.ensure();
      this.switching = true;
      if (this.away) this.handoff = { at, playing };
      try {
        await core.load([source]);
      } catch {
        // Reported on the error event, as for any load.
        release?.();
        return;
      } finally {
        this.switching = false;
      }
      // On a device the new session took the position with it.
      if (this.away) release?.();
      else {
        const session = this.current;
        resume(media, at, playing, () => this.current === session);
        if (release !== null) onNextFrame(media, at, release);
      }
      restore(this.current?.engine ?? null, had);
    });
  }

  /** The device that plays in the video's place, its kind and its name, or null. The `casting` attribute carries the kind. */
  get casting(): CastTarget | null {
    return this.target;
  }

  /**
   * Hands playback to a device, for a cast package. From here `media`
   * reads the device for the members `remote.media` has, the video stays
   * paused, and every load goes to the device. Returns the function that
   * ends the cast: the video takes the device's position and play state
   * back, with no new load. A second call ends the cast before it.
   */
  cast(remote: Remote, options: CastOptions = {}): () => void {
    this.uncast?.();
    this.device = remote;
    this.aim(remote.target);
    const session = this.current;
    if (this.interruption !== null) {
      // An ad ends on the page. `resume()` hands the programme over.
    } else if (options.adopted === true || session === null) {
      this.freeze();
      this.away = true;
      this.playback.attach(remote.media);
    } else {
      this.hand(session.source, this.position(), !this.node.paused, true);
    }
    const end = (): void => {
      if (this.device !== remote) return;
      const time = remote.media.currentTime;
      const playing = !remote.media.paused;
      const away = this.away;
      this.device = null;
      this.away = false;
      this.uncast = null;
      this.playback.detach();
      this.aim(null);
      if (!away) return;
      this.current?.engine?.resume();
      // Live rejoins at its edge: the device's time is on the device's timeline.
      if (this.current !== null && !this.frozenLive && Number.isFinite(time)) {
        seek(this.node, time);
      }
      if (playing) this.node.play().catch(() => undefined);
    };
    this.uncast = end;
    return end;
  }

  /**
   * Where the video is, for a device: seconds on demand, and for live null
   * at the edge or the clock time behind it. Read before the engine is
   * suspended, which no longer says where the edge is.
   */
  private position(): number | { readonly date: number } | null {
    const node = this.node;
    const engine = this.current?.engine ?? null;
    const edge = liveOf(engine);
    if (edge !== undefined) {
      if (edge.atEdge) return null;
      const date =
        engine === null ? null : (namespaces(engine).pdt?.toWallClock(node.currentTime) ?? null);
      return date === null ? null : { date };
    }
    return Number.isFinite(node.duration) ? node.currentTime : null;
  }

  /** Pauses the video and stops the engine's requests. The source stays loaded, for the chapters and the thumbnails. */
  private freeze(): void {
    const engine = this.current?.engine ?? null;
    this.frozenLive = liveOf(engine) !== undefined;
    this.node.pause();
    engine?.suspend();
  }

  /** The device plays `source` in the video's place: the programme's own, or one that interrupts it. */
  private hand(source: Source, at: RemoteLoad['at'], playing: boolean, own: boolean): void {
    const remote = this.device;
    if (remote === null) return;
    this.freeze();
    if (!this.away) {
      this.away = true;
      this.playback.attach(remote.media);
    }
    const addons: Record<string, unknown> = {};
    if (own) {
      for (const addon of this.attached.keys()) {
        const data = addon.remoteData?.(this);
        if (data !== undefined) addons[addon.name] = data;
      }
    }
    // What belongs to the programme stays with it: an ad that interrupts takes none of it.
    const chapters = own ? this.getAttribute(CHAPTERS) : null;
    const thumbnails = own ? this.getAttribute('thumbnails') : null;
    const load: RemoteLoad = {
      programme: own ? this.programme : null,
      at,
      playing,
      live: this.frozenLive,
      markers: own ? this.marks.list : [],
      ...(chapters === null ? {} : { chapters }),
      ...(thumbnails === null ? {} : { thumbnails }),
      textTracks: own ? this.textFiles() : [],
      addons,
    };
    remote.load(source, load).catch(() => {
      // The cast goes on, so the viewer can end it.
      if (this.device !== remote) return;
      this.report({
        category: 'remote',
        code: 'REMOTE_LOAD_FAILED',
        fatal: false,
        recoverable: true,
        handler: this.current?.handler ?? null,
      });
    });
  }

  /** The subtitle and caption files the page gave the video as `<track>` children. */
  private textFiles(): TextFile[] {
    const files: TextFile[] = [];
    for (const track of Array.from(this.node.querySelectorAll<HTMLTrackElement>('track[src]'))) {
      if (track.kind !== 'subtitles' && track.kind !== 'captions') continue;
      // The engine's own tracks are children too, each with this empty file.
      if (track.src === 'data:text/vtt,WEBVTT') continue;
      files.push({ url: track.src, kind: track.kind, label: track.label, language: track.srclang });
    }
    return files;
  }

  /** Sets the device that plays: the `casting` attribute carries its kind, and `castingchange` the target. */
  private aim(target: CastTarget | null): void {
    if (this.target === null && target === null) return;
    this.target = target;
    if (target === null) this.removeAttribute('casting');
    else this.setAttribute('casting', target.kind);
    this.emit('castingchange', target);
  }

  /** The core, or null until the first source has been set up: resolving a preset is asynchronous. */
  get player(): Player | null {
    return this.core;
  }

  /** The engine feeding the video, or null for a native session and before the first load. */
  get engine(): Mattebox | null {
    return this.current?.engine ?? null;
  }

  /**
   * The fatal error of the current load, or null once a load starts or
   * playback resumes. The `error` event says when; this says what, for a
   * control that attaches after the event, such as an error screen parsed
   * after a source that failed while the page was still loading.
   */
  get error(): PlayerError | null {
    return this.failure;
  }

  /**
   * Shows why the programme does not play, in place of the video, and
   * stops the load: the reason the page's content API gave, such as a
   * geographic or an age restriction. The error screen shows the title,
   * else "Not available", and the message, with no retry. Each text can
   * be given by language tag, and follows the player's language. A new
   * `src` or `sources` clears it. Fires `blockchange`.
   */
  block(block: Block): void {
    this.refuse(block);
    this.enqueue(() => this.teardown());
  }

  /** Shows the block, for `block()` and for a programme a connector blocked, which loaded nothing. */
  private refuse(block: Block): void {
    this.stop = block;
    this.node.pause();
    clearTimeout(this.slow);
    const [title, message] = this.blockWords(block);
    // An error screen in the player is an alert of its own, read already.
    if (this.querySelector(ERROR_SCREEN) === null) {
      this.voice.tell(message === '' ? title : `${title}. ${message}`);
    }
    this.showBlock();
    this.reflect();
    this.emit('blockchange', block);
  }

  /** Removes the block. Nothing plays until a source loads: set one, or call `retry()`. */
  unblock(): void {
    if (this.stop === null) return;
    this.stop = null;
    this.surface.clear();
    this.reflect();
    this.emit('blockchange', null);
  }

  /** What `block()` set, or null. */
  get blocked(): Block | null {
    return this.stop;
  }

  /**
   * What the current load resolved to: the sources, and what a connector
   * said of the programme. Null before a load and after an unload.
   */
  get programme(): Programme | null {
    return this.core?.programme ?? null;
  }

  /**
   * The page's trackers. Each starts at every programme and stops at its
   * end; one added or removed during a programme starts or stops at once.
   */
  get trackers(): Trackers {
    return this.tracking;
  }

  /**
   * Applies what the load resolved, before any session: the markers, the
   * poster, the block. The page's own `poster` and markers set after the
   * source win. Then the trackers start on the programme.
   */
  private programmed(programme: Programme | null): void {
    const metadata = programme?.metadata;
    if (metadata?.markers !== undefined) this.marks.set(metadata.markers);
    if (!this.hasAttribute('poster')) {
      if (metadata?.poster === undefined) this.node.removeAttribute('poster');
      else this.node.poster = metadata.poster;
    }
    if (programme?.block !== undefined) this.refuse(programme.block);
    this.emit('programmechange', programme);
    this.tracking.begin(programme);
  }

  /** A block's title and message in the player's language: the title defaults to the `blocked` word. */
  private blockWords(block: Block): [string, string] {
    return [
      block.title === undefined
        ? (this.words.blocked ?? 'Not available')
        : textIn(block.title, this.shown),
      block.message === undefined ? '' : textIn(block.message, this.shown),
    ];
  }

  /** Puts the block on the row under the video, under native controls. */
  private showBlock(): void {
    if (this.stop === null || this.getAttribute(CONTROLS) === 'custom') return;
    const [title, message] = this.blockWords(this.stop);
    this.surface.inform(title, message);
  }

  connectedCallback(): void {
    // First, so everything the page placed draws over it in the order of
    // the document. Chromium draws a cue in a layer of the video's that is
    // not held inside the video: after a child that covers the picture, as
    // a 360° view does, the cue showed over that child.
    if (this.node.parentNode !== this) this.prepend(this.node);
    for (const name of FORWARDED) this.forward(name);
    this.reflect();
    if (typeof ResizeObserver !== 'undefined') {
      this.sizes = new ResizeObserver(() => {
        this.measure();
      });
      this.sizes.observe(this);
    }
    this.measure();
    this.unlayer = this.layer.watch();
    this.watchLanguage();
    this.attachAddons();
    this.reload();
  }

  /**
   * Attaches each add-on of the options once. At connect, and again at each
   * load: a page that imports the player registers it before its own
   * `define()` gives the add-ons, and the players already on the page
   * connected then.
   */
  private attachAddons(): void {
    for (const addon of this.options.addons ?? []) {
      if (!this.attached.has(addon)) this.attached.set(addon, addon.attach?.(this));
    }
  }

  /** Sets `layout` from the element's box, unless the page fixed it. */
  private measure(): void {
    if (this.fixed) return;
    const width = this.clientWidth;
    const height = this.clientHeight;
    // Not laid out yet: no tier until there is a box to judge.
    if (width === 0 || height === 0) return;
    const layout =
      width < COMPACT_WIDTH || height < COMPACT_HEIGHT
        ? 'compact'
        : width >= WIDE_WIDTH && height >= WIDE_HEIGHT
          ? 'wide'
          : 'regular';
    if (this.getAttribute(LAYOUT) === layout) return;
    this.reflecting = true;
    this.setAttribute(LAYOUT, layout);
    this.reflecting = false;
    this.emit('layoutchange', layout);
  }

  /** The two states the video does not hold: whether it has played once, and whether it waits for data. */
  private note(event: string): void {
    if (event === 'playing') {
      // The tracks the video starts playing with are what a change is from.
      if (!this.started) this.tracks();
      this.started = true;
      this.waiting = false;
    } else if (event === 'waiting') {
      // Not `stalled`: a paused video with a full buffer fires it too, when
      // nothing more is appended for three seconds. video.js reads `waiting` alone.
      this.waiting = true;
    } else if (event === 'canplay' || (event === 'pause' && this.away)) {
      // A device reports no `canplay`: its pause ends the wait.
      this.waiting = false;
    } else if (event === 'emptied') {
      // A new source starts over: the title shows again before its first play.
      // A switch is the same programme, so it keeps its start.
      if (this.held === null) this.started = false;
      this.waiting = false;
      this.heardAudio = undefined;
      this.heardText = undefined;
    }
  }

  /** Says a play or a pause, and a wait once it has lasted `LOADING_MS`. */
  private tell(event: string, was: boolean): void {
    // The load of a switch pauses and plays the video, and the viewer did neither.
    if (event === 'play' && this.held === null) this.voice.say('playing', 'saidPlaying', 'Playing');
    // The end of the video pauses it too, and that is no pause to say.
    if (event === 'pause' && !this.playback.media.ended && this.held === null) {
      this.voice.say('paused', 'saidPaused', 'Paused');
    }
    if (this.waiting === was) return;
    clearTimeout(this.slow);
    if (this.waiting) {
      this.slow = setTimeout(() => {
        this.voice.say('loading', 'loading', 'Loading');
      }, LOADING_MS);
    }
  }

  /**
   * Says a change of the audio or the subtitle track, once the video has
   * played: the tracks a load starts with are no change. A forced track
   * reads as off, as in the subtitles menu.
   */
  private tracks(): void {
    const engine = this.current?.engine ?? null;
    let audio: string;
    let text: string | null;
    if (engine !== null) {
      const sound = engine.tracks.active('audio');
      const words = engine.tracks.active('text');
      audio = sound === null ? '' : trackName(sound.name, sound.lang, this.locale);
      text =
        words === null || words.forced === true
          ? null
          : trackName(words.name, words.lang, this.locale);
    } else {
      const video = this.node as {
        audioTracks?: ArrayLike<{ enabled: boolean; label: string; language: string }>;
      };
      const sound = Array.from(video.audioTracks ?? []).find((track) => track.enabled);
      const words = Array.from(this.node.textTracks).find(
        (track) =>
          (track.kind === 'subtitles' || track.kind === 'captions') && track.mode === 'showing',
      );
      audio = sound === undefined ? '' : trackName(sound.label, sound.language, this.locale);
      text = words === undefined ? null : trackName(words.label, words.language, this.locale);
    }
    const { heardAudio, heardText } = this;
    this.heardAudio = audio;
    this.heardText = text;
    if (!this.started) return;
    if (heardAudio !== undefined && audio !== heardAudio) {
      this.voice.say('audio', 'saidAudio', 'Audio: {track}', audio);
    }
    if (heardText !== undefined && text !== heardText) {
      if (text === null) this.voice.say('subtitles-off', 'saidSubtitlesOff', 'Subtitles off');
      else this.voice.say('subtitles', 'saidSubtitles', 'Subtitles: {track}', text);
    }
  }

  /** The video's state on the element, for `mattebox-player[paused]` and the like. */
  private reflect(): void {
    const video = this.playback.media;
    this.reflecting = true;
    // Through a switch, the play state from before it.
    const held = this.getAttribute(SWITCHING);
    const paused = held === null ? video.paused : held === 'paused';
    this.toggleAttribute('paused', paused);
    this.toggleAttribute('playing', !paused);
    this.toggleAttribute('ended', video.ended);
    // `muted` is also forwarded: the page's attribute sets the video, and
    // the video's state sets the attribute. Reflection never forwards, so
    // a read can only ever change the attribute, never the video.
    this.toggleAttribute('muted', video.muted);
    this.toggleAttribute('audio', this.audio());
    const projection = this.projection;
    if (projection === null) this.removeAttribute('projection');
    else this.setAttribute('projection', projection);
    const framePacking = this.framePacking;
    if (framePacking === null) this.removeAttribute('frame-packing');
    else this.setAttribute('frame-packing', framePacking);
    this.toggleAttribute('started', this.started);
    this.toggleAttribute('waiting', this.waiting);
    this.toggleAttribute('error', this.failure !== null);
    this.toggleAttribute('blocked', this.stop !== null);
    this.reflecting = false;
    this.place();
  }

  /**
   * The position and the end of the buffer around it, each from 0 to 1 of
   * the span the seek bar maps, as `--mbx-progress` and `--mbx-buffered` on
   * the element. A page's ring or dial follows them in CSS, with no seek
   * bar. Read on the events the seek bar reads, so the two agree.
   *
   * A style write on the element restyles every control, since they all
   * inherit from it. So a value is written to three decimals, and only
   * when it changed: a paused video writes nothing, and a long programme
   * writes a thousand times from its start to its end. While the clock
   * moves the position, it is written once per `PLACE_MS`. A change of
   * state, such as a seek, a pause or the end, writes at once.
   */
  private place(): void {
    const video = this.playback.media;
    let at = 1;
    let end = 1;
    // A live stream that no seek bar offers to seek has one place, its end.
    // Every other stream has the span the seek bar maps.
    if (liveOf(this.engine) === undefined || this.hasAttribute(SEEKABLE)) {
      const range = span(video, this.engine);
      const time = video.currentTime;
      at = end = fraction(time, range);
      for (const part of spans(video.buffered)) {
        if (part.start <= time && time <= part.end) end = Math.max(at, fraction(part.end, range));
      }
    }
    for (const [name, part] of [
      ['--mbx-progress', at],
      ['--mbx-buffered', end],
    ] as const) {
      const value = String(Math.round(part * 1000) / 1000);
      if (this.style.getPropertyValue(name) !== value) this.style.setProperty(name, value);
    }
  }

  /**
   * Whether the source has no picture. Once the metadata is in, the video's
   * size decides: zero by zero is sound alone, and `resize` catches a stream
   * that moves to or from an audio-only rendition. Before that, the type the
   * page wrote or the URL implies is the hint, so an mp3 is `audio` from
   * the start rather than from its metadata.
   */
  private audio(): boolean {
    const video = this.node;
    if (video.readyState >= HTMLMediaElement.HAVE_METADATA) {
      return video.videoWidth === 0 && video.videoHeight === 0;
    }
    const src = this.getAttribute('src');
    const type = this.getAttribute('type') ?? (src === null ? undefined : inferType(src));
    return type?.startsWith('audio/') === true;
  }

  disconnectedCallback(): void {
    this.sizes?.disconnect();
    this.sizes = null;
    this.unlayer?.();
    this.unlayer = null;
    this.unwatch?.();
    this.unwatch = null;
    // A single-page app must not leave a pipeline attached to a video it
    // navigated away from. Reconnecting loads the `src` again. A move is no
    // removal: as HTML's media element waits for a stable state before it
    // pauses, the teardown waits a microtask and runs only if the element is
    // still out of the document.
    queueMicrotask(() => {
      if (this.isConnected) return;
      for (const off of this.attached.values()) off?.();
      this.attached.clear();
      this.enqueue(() => this.teardown());
    });
  }

  attributeChangedCallback(name: string): void {
    if (name === SEEKABLE) {
      // The seek bar's word on a live stream decides where the position is.
      this.place();
      return;
    }
    if (SAVER_ATTRIBUTES.includes(name)) {
      this.saving.apply();
      return;
    }
    if (name === LANGUAGE || name === 'lang') {
      this.relocale();
      return;
    }
    if (FORWARDED.includes(name)) {
      if (!this.reflecting) this.forward(name);
      return;
    }
    if (name === CONTROLS) {
      this.mode();
      return;
    }
    if (name === CHAPTERS) {
      this.chaptersAttribute();
      return;
    }
    if (name === LAYOUT) {
      // The element's own write is not the page's.
      if (this.reflecting) return;
      const value = this.getAttribute(LAYOUT);
      this.fixed = value !== null && LAYOUTS.includes(value);
      if (this.fixed) this.emit('layoutchange', value);
      else this.measure();
      return;
    }
    if (name === PLAYSINLINE) {
      // On the video it is a boolean attribute, so off is absent.
      this.node.toggleAttribute(PLAYSINLINE, this.getAttribute(PLAYSINLINE) !== 'false');
      return;
    }
    // The preset decides the chain, so it is the one attribute that rebuilds it.
    if (name === 'preset') this.enqueue(() => this.discard());
    // The source's type is the hint for `audio` until its metadata arrives.
    // Only `audio`: a full reflection here would drop a `muted` the page
    // wrote before its own callback forwards it.
    if (name === 'src' || name === 'type') this.toggleAttribute('audio', this.audio());
    // Markers belong to a source. Cleared here, not on `emptied`, which
    // arrives later and would clear the ones the page sets right after.
    if (name === 'src' && this.marks.list.length > 0) this.marks.set([]);
    if (name === 'src') this.interruption = null;
    if (name === 'src') this.unblock();
    this.reload();
  }

  /**
   * Applies the `controls` attribute: the video's own controls and the
   * tabindex. The controls themselves are elements the page placed, and
   * they attach on their own; the element appends none.
   */
  private mode(): void {
    const value = this.getAttribute(CONTROLS);
    const custom = value === 'custom';
    this.node.controls = !custom && value !== 'none';
    // Under custom controls the error screen element carries a fatal error.
    if (custom) this.surface.clear();
    else this.showBlock();
    if (!custom) {
      if (this.focusable) this.removeAttribute('tabindex');
      this.focusable = false;
    } else if (!this.hasAttribute('tabindex')) {
      // A bare video is not focusable, so without this a click on it would
      // leave the shortcuts nowhere to listen. A page that set its own
      // tabindex keeps it.
      this.tabIndex = 0;
      this.focusable = true;
    }
  }

  /** Hands the `chapters` attribute to the engine, or keeps a hidden chapters track on the video for it. */
  private chaptersAttribute(): void {
    const url = this.getAttribute(CHAPTERS);
    const engine = this.current?.engine ?? null;
    const api = engine === null ? undefined : namespaces(engine).chapters;
    if (api !== undefined) {
      this.track?.remove();
      this.track = null;
      if (url === this.given) return;
      this.given = url;
      // An empty list removes the chapters the attribute loaded.
      if (url === null) api.set([]);
      else void api.load(url).catch(() => undefined);
      return;
    }
    if (url === null) {
      this.track?.remove();
      this.track = null;
      return;
    }
    const held = this.track;
    if (held !== null && held.parentNode === this.node && held.getAttribute('src') === url) return;
    // A new element each time: one removed mid-load, as the engine's attach
    // does, stays in its error state, and neither a new `src` nor a second
    // insertion starts it loading again.
    held?.remove();
    const track = document.createElement('track');
    track.kind = 'chapters';
    track.src = url;
    this.track = track;
    this.node.append(track);
    // Set after the insertion: a track element's mode exists once it is in
    // a media element, and `hidden` is what makes its cues load unseen.
    track.track.mode = 'hidden';
  }

  private forward(name: string): void {
    const value = this.getAttribute(name);
    if (value === null) this.node.removeAttribute(name);
    else this.node.setAttribute(name, value);
    // A video reads `muted` into its state only when it is created, and this
    // one was created before any attribute reached it. Muted autoplay and
    // the autoplay policy read the state, so the attribute alone would not do.
    if (name === 'muted') this.node.muted = value !== null;
  }

  private enqueue(task: () => Promise<void>): void {
    this.queue = this.queue.then(task, task).catch(() => undefined);
  }

  /**
   * One run per burst. The parser sets every attribute and then connects the
   * element before any queued task starts, and each of those would load on
   * its own; the flag folds them into the one run that sees the final state.
   */
  private reload(): void {
    if (this.pending) return;
    this.pending = true;
    this.enqueue(() => {
      this.pending = false;
      return this.run();
    });
  }

  private emit(name: string, detail: unknown): void {
    this.dispatchEvent(new CustomEvent(name, { detail, bubbles: true, composed: true }));
  }

  private report(error: PlayerError): void {
    if (error.fatal) {
      this.failure = error;
      clearTimeout(this.slow);
      // An error screen in the player is an alert of its own, read already.
      if (this.querySelector(ERROR_SCREEN) === null) {
        this.voice.say('error', 'playbackFailed', 'Playback failed');
      }
      // Under custom controls the error screen element is the surface, and
      // the element's own row under the video stays quiet.
      if (this.getAttribute(CONTROLS) !== 'custom') this.surface.show(error);
      this.reflect();
    }
    this.emit('error', error);
  }

  private async run(): Promise<void> {
    this.unmount();
    // The last programme's poster goes now, not when the next programme's
    // metadata comes, which a connector fetches first. The page's own stays.
    if (!this.hasAttribute('poster')) this.node.removeAttribute('poster');
    if (!this.isConnected) return;
    const sources = this.wanted();
    this.tried = JSON.stringify(sources);
    if (sources.length === 0) return;

    const core = await this.ensure();
    this.failure = null;
    this.surface.clear();
    this.reflect();

    try {
      await core.load(sources);
    } catch {
      // The core already reported it on the error event, which the surface
      // and the element's own event both carry. Nothing to add here.
      return;
    }
    if (!this.isConnected) await core.unload();
  }

  /**
   * What to load, ranked as a video ranks them: the `src` attribute, then
   * the `sources` property, then the `<source>` children in their order.
   * A child carries its own `license-url` and `certificate-url`.
   */
  private wanted(): readonly ProgrammeSource[] {
    // The `<mbx-video-track>` children are versions of the `src` or `<source>` picture.
    const versions = markupVideoTracks(this);
    const withVersions = versions.length === 0 ? {} : { videoTracks: versions };
    const url = this.getAttribute('src');
    if (url !== null) {
      const type = this.getAttribute('type');
      return [{ url, ...(type === null ? {} : { type }), ...withVersions }];
    }
    // A browser without EME gets no DRM stage, and a source must not bring DRM back.
    const eme = emeAvailable();
    if (this.list !== null) {
      return eme
        ? this.list
        : this.list.map((source) => ('url' in source ? withoutDrm(source) : source));
    }
    const found: Source[] = [];
    for (const child of Array.from(this.children)) {
      const src = child.localName === 'source' ? child.getAttribute('src') : null;
      if (src === null) continue;
      const type = child.getAttribute('type');
      const license = child.getAttribute(LICENSE_URL);
      const certificate = child.getAttribute(CERTIFICATE_URL);
      found.push({
        url: src,
        ...(type === null ? {} : { type }),
        ...withVersions,
        ...(!eme || (license === null && certificate === null)
          ? {}
          : {
              drm: {
                ...(license === null ? {} : { licenseUrl: license }),
                ...(certificate === null ? {} : { certificateUrl: certificate }),
              },
            }),
      });
    }
    return found;
  }

  /** Sets a session up. It runs for every session, the one that replaces a failed source included. */
  private adopt(session: Session): void {
    this.given = null;
    this.configure(session);
    // A content API's chapters, unless the `chapters` attribute names a file.
    const chapters = this.core?.programme?.metadata?.chapters;
    if (chapters !== undefined && session.engine !== null && this.getAttribute(CHAPTERS) === null) {
      namespaces(session.engine).chapters?.set(chapters);
    }
    // The engine's attach empties the media element to reset its resource
    // selection (`kernel/mse.ts`), and the chapters track goes with the
    // `<source>` children it means. Wanted: the track to survive attach.
    // Had to: put it back once the session is in. The surface that would
    // make it one call: an attach that removes `<source>` children alone.
    // A session with the engine's chapters takes the URL there instead.
    this.chaptersAttribute();
  }

  private async ensure(): Promise<Player> {
    if (this.core !== null) return this.core;
    const connectors = this.options.connectors;
    const core = createPlayer(this.node, {
      handlers: await this.chain(),
      ...(connectors === undefined ? {} : { connectors }),
    });
    this.offs.push(
      core.on('programme', (programme) => {
        this.programmed(programme);
      }),
      core.on('sourcechange', (session) => {
        // Before the event goes out, so a control that reads `engine` on
        // `sourcechange` sees the session the event is about.
        this.current = session;
        // A version loads under the programme it belongs to; any other load is a programme of its own.
        if (!this.switching) {
          const was = this.version;
          this.original = session?.source ?? null;
          this.switched = null;
          this.version = null;
          this.held?.();
          if (was !== null) this.emit('videosourcechange', null);
        }
        this.offTracks?.();
        this.offTracks = session?.engine?.on('tracks:selected', () => this.tracks()) ?? null;
        if (session !== null && this.isConnected) this.adopt(session);
        this.saving.follow(this.engine);
        const handoff = this.handoff;
        this.handoff = null;
        // During a cast every session goes to the device, and plays there.
        if (session !== null && this.away) {
          this.hand(
            session.source,
            handoff?.at ?? session.source.start ?? null,
            handoff?.playing ?? true,
            true,
          );
        }
        this.emit('sourcechange', session);
      }),
      core.on('error', (error) => {
        this.report(error);
      }),
    );
    this.core = core;
    return core;
  }

  /**
   * An add-on or an element inside the player needs the engine, so Safari's
   * own HLS is not the default. Read at each load: an element may come later.
   */
  private needsEngine(): boolean {
    if ((this.options.addons ?? []).some((addon) => addon.engine === true)) return true;
    for (const element of this.querySelectorAll('*')) {
      if ((element as { needsEngine?: unknown }).needsEngine === true) return true;
    }
    return false;
  }

  /**
   * Read at each use, not once in the constructor. Importing the package
   * registers the element, and the parser's elements are constructed then,
   * before the page's own `define()` call can run.
   */
  private get options(): MatteboxPlayerOptions {
    return this.own ?? defaults;
  }

  private async chain(): Promise<readonly Handler[]> {
    if (this.options.handlers !== undefined) return this.options.handlers;
    const config = this.options.config === undefined ? {} : { config: this.options.config };
    // The stack is read at load time: a preset builds its stages only when asked.
    const native = (stages: () => readonly Stage[]): Handler =>
      nativeHandler({
        // Read on every load, so the attribute applies without a new chain.
        prefer: (source, env) => {
          const asked = this.getAttribute(NATIVE_HLS);
          if (asked === 'off') return false;
          if (asked !== 'on' && this.needsEngine()) return false;
          return preferNativeHls(source, env);
        },
        drm: () => this.drm(stages),
      });
    if (this.isConnected) this.attachAddons();
    // The add-ons' stages, fresh for this chain, join whatever stack it builds.
    const added = (this.options.addons ?? []).flatMap((addon) => addon.stages?.() ?? []);
    if (this.options.stages !== undefined) {
      const own = this.options.stages;
      const stages = [...own, ...added.filter((stage) => !own.some((o) => o.name === stage.name))];
      return [matteboxHandler({ stages, ...config }), native(() => stages)];
    }
    const name = this.getAttribute('preset') ?? DEFAULT_PRESET;
    const preset = await resolvePreset(name);
    if (preset === null) {
      this.report({
        category: 'config',
        code: 'CONFIG_INVALID',
        fatal: true,
        recoverable: false,
        handler: null,
        context: { preset: name },
      });
      return [nativeHandler()];
    }
    // With a preset, the handler merges these stages into its own by name.
    const extra = added.length === 0 ? {} : { stages: added };
    return [
      matteboxHandler({ preset, ...extra, ...config, ...drmGuard() }),
      native(() => preset.stages()),
    ];
  }

  /**
   * The DRM a native session attaches: the page's `drm` option, the
   * key-system stages of the engine's stack, and the `license-url`
   * attribute. None on a browser without EME, as for the engine.
   */
  private drm(stages: () => readonly Stage[]): AttachEmeOptions | undefined {
    if (drmGuard().without !== undefined) return undefined;
    const keySystems = stages().filter((stage) => KEY_SYSTEMS.includes(stage.name));
    const license = this.getAttribute(LICENSE_URL);
    const certificate = this.getAttribute(CERTIFICATE_URL);
    const page = this.options.drm;
    if (keySystems.length === 0 && license === null && page === undefined) return undefined;
    return {
      keySystems,
      ...page,
      ...(license === null ? {} : { licenseUrl: license }),
      ...(certificate === null ? {} : { certificateUrl: certificate }),
    };
  }

  /** What the attributes ask of the session's namespaces, once there is one. */
  private configure(session: Session): void {
    const engine = session.engine;
    if (engine === null) return;

    const optional = namespaces(engine);

    // The attributes are the default. A source's own URL is already on the
    // engine: the handler set it from `source.drm` before the load.
    const own = session.source.drm;
    const license = this.getAttribute(LICENSE_URL);
    // After the session exists, not before: passing a license URL up front
    // means constructing eme-core, and importing a stage to configure it
    // would bundle it.
    if (license !== null && own?.licenseUrl === undefined) optional.drm?.setLicenseUrl(license);
    const certificate = this.getAttribute(CERTIFICATE_URL);
    if (certificate !== null && own?.certificateUrl === undefined) {
      optional.drm?.setCertificateUrl(certificate);
    }

    const track = this.getAttribute('thumbnails');
    if (track !== null && optional.thumbnails !== undefined) {
      // Loaded here; drawn by the seek bar's preview under `controls="custom"`.
      // Native controls expose no scrub position to anchor a preview to, so
      // under `native` the track only answers `engine.thumbnails.at(time)` for
      // the app. See docs/guide/03-the-element.md.
      void optional.thumbnails.load(track).catch(() => undefined);
    }
  }

  private unmount(): void {
    this.current = null;
  }

  private async teardown(): Promise<void> {
    this.unmount();
    if (this.core !== null) await this.core.unload();
  }

  /** Drops the player itself, so the next run builds a chain from the new preset. */
  private async discard(): Promise<void> {
    await this.teardown();
    for (const off of this.offs) off();
    this.offs = [];
    this.core = null;
  }
}
