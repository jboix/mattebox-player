/**
 * <mbx-preferences>: keeps the viewer's choices from one programme to the
 * next, and with `storage-key` from one visit to the next. It saves the
 * volume and mute, the playback rate, the quality pin as a height, the
 * data saver, the audio and subtitle tracks as a language and a kind, and
 * the subtitle look. It puts them back at each load. It renders nothing.
 *
 * Only the viewer's changes are saved: the element ignores what it put
 * back itself, a forced subtitle track the engine chose, the rate of a
 * scan or of a live catch-up, and the `muted` a page sets for autoplay.
 * `except` names the keys the element leaves alone.
 *
 * Live captions count as a subtitle choice, of kind `live`, read from the
 * player's `live-captions-language`, which a live captions package sets
 * while they run. At the next load, a source with subtitles in that
 * language shows them; else the element sets the attribute again, and the
 * package turns live captions back on where the audio is in that language.
 *
 * The data saver is the player's `saver` attribute, which the quality
 * menu reads and writes. It holds a level: `balanced`, `strong` or
 * `maximum`. The element saves the level, or null once the viewer turned
 * the data saver off.
 */
import type { Mattebox } from 'mattebox';
import { Component } from './component.js';
import type { PlayerHost } from './host.js';
import type { PreferenceStore, Preferences, SaverLevel, TrackChoice } from './store.js';
import { preferences } from './store.js';
import { best, engineChoice, nativeChoice } from './tracks.js';

/** The keys the element saves, in the words `except` takes. */
const KEYS = [
  'volume',
  'muted',
  'rate',
  'quality',
  'saver',
  'audio',
  'subtitles',
  'subtitle-look',
] as const;
const SIZE = 'subtitle-size';
/** The player's attributes for live captions: on or off, and the language the viewer wants them in. */
const LIVE = 'live-captions';
const LIVE_LANGUAGE = 'live-captions-language';
/** The kind a subtitle choice takes for live captions. */
const LIVE_KIND = 'live';
const BACKGROUND = 'subtitle-background';
/** The player's attribute for the level of the data saver. */
const SAVER = 'saver';
/**
 * The levels the player knows. The list is written here again
 * because the element takes nothing from the player at runtime.
 */
const LEVELS: readonly unknown[] = ['balanced', 'strong', 'maximum'] satisfies SaverLevel[];

/** `value` when it is a level, or null: any other word, and a number, is off. */
function saverLevel(value: unknown): SaverLevel | null {
  return LEVELS.includes(value) ? (value as SaverLevel) : null;
}

/** What the element reads of the engine's trick play and live namespaces. */
interface Moving {
  readonly trick?: { readonly rate: number; readonly scrubbing: boolean };
  readonly live?: { readonly edge: number | null };
}

/** What the element reads and writes of a native `AudioTrack` or `TextTrack`. */
interface NativeTrack {
  readonly kind: string;
  readonly language: string;
  enabled?: boolean;
  mode?: string;
}

type Kind = 'audio' | 'subtitles';

const same = (a: unknown, b: unknown): boolean => JSON.stringify(a) === JSON.stringify(b);

export class MbxPreferences extends Component {
  static get observedAttributes(): readonly string[] {
    return ['storage-key'];
  }

  /** The store the element reads and writes: the memory one, or the one of `storage-key`. */
  declare store: PreferenceStore;
  declare private engine: Mattebox | null;
  /** The tracks the element put back for this load, which are not the viewer's choice. Absent before. */
  declare private put: Partial<Record<Kind, TrackChoice | null>>;
  /** The pin the element last saw, to tell the viewer's pick. */
  declare private pinned: string | null;
  /** The video loads, and its rate is the reset of the load until the element puts the stored one back. */
  declare private loading: boolean;
  declare private offEngine: (() => void) | null;
  /** The keys this element saved in its current store, which go along when `storage-key` changes. */
  declare private saved: Set<string>;

  constructor() {
    super();
    this.store = preferences();
    this.engine = null;
    this.put = {};
    this.pinned = null;
    this.loading = true;
    this.offEngine = null;
    this.saved = new Set();
  }

  attributeChangedCallback(): void {
    const key = this.getAttribute('storage-key');
    const next = preferences(key === null ? {} : { key });
    if (next === this.store) return;
    // The choices the viewer made before the key arrived, such as before a consent, go along.
    for (const name of this.saved) {
      next.set(name as keyof Preferences, this.store.get(name as keyof Preferences) as never);
    }
    this.saved = new Set();
    this.store = next;
  }

  /** Whether the element keeps `key`: every key, less the ones `except` names. */
  private keeps(key: (typeof KEYS)[number]): boolean {
    return !(this.getAttribute('except') ?? '').split(/\s+/).includes(key);
  }

  /** The stored value of `key`, or undefined when the element leaves it alone. */
  private stored<K extends (typeof KEYS)[number]>(key: K): Preferences[K] | undefined {
    return this.keeps(key) ? this.store.get(key) : undefined;
  }

  private save<K extends (typeof KEYS)[number]>(key: K, value: Preferences[K]): void {
    if (!this.keeps(key)) return;
    this.store.set(key, value);
    this.saved.add(key);
  }

  protected attach(player: PlayerHost): void {
    const video = player.media;
    const volume = this.stored('volume');
    if (volume !== undefined) video.volume = volume;
    // A page that mutes for autoplay decides the mute itself, until the
    // viewer unmutes. The player reflects the mute to `muted`, so the
    // page's own is the one there at attach.
    let pageMuted = player.hasAttribute('muted');
    const muted = this.stored('muted');
    if (muted !== undefined && !pageMuted) video.muted = muted;
    const look = this.stored('subtitle-look');
    if (look?.size !== undefined) player.setAttribute(SIZE, look.size);
    if (look?.background !== undefined) player.setAttribute(BACKGROUND, look.background);
    // A viewer who never chose keeps what the page's markup says. A stored
    // value that is no level, such as a number, counts as no choice.
    const saver: unknown = this.stored('saver');
    if (saver === null) player.removeAttribute(SAVER);
    else if (saverLevel(saver) !== null) player.setAttribute(SAVER, saver as string);

    this.on(video, 'volumechange', () => {
      this.save('volume', video.volume);
      pageMuted = pageMuted && video.muted;
      if (!pageMuted) this.save('muted', video.muted);
    });
    const watch = new MutationObserver(() => {
      const size = player.getAttribute(SIZE);
      const background = player.getAttribute(BACKGROUND);
      this.save('subtitle-look', {
        ...(size === null ? {} : { size }),
        ...(background === null ? {} : { background }),
      });
    });
    watch.observe(player, { attributes: true, attributeFilter: [SIZE, BACKGROUND] });
    this.keep(() => {
      watch.disconnect();
    });
    const saving = new MutationObserver(() => {
      this.save('saver', saverLevel(player.getAttribute(SAVER)));
    });
    saving.observe(player, { attributes: true, attributeFilter: [SAVER] });
    this.keep(() => {
      saving.disconnect();
    });
    // Live captions in a language replace the subtitles; their off leaves the subtitles as they are.
    const live = new MutationObserver(() => {
      const language = player.getAttribute(LIVE_LANGUAGE);
      const now =
        language === null
          ? this.engine === null
            ? this.nativeActive(player, 'subtitles')
            : this.engineActive(this.engine, 'subtitles')
          : { language, kind: LIVE_KIND };
      if (same(now, this.put.subtitles)) return;
      this.put.subtitles = now;
      this.save('subtitles', now as TrackChoice);
    });
    live.observe(player, { attributes: true, attributeFilter: [LIVE_LANGUAGE] });
    this.keep(() => {
      live.disconnect();
    });

    this.on(video, 'loadstart', () => {
      this.loading = true;
      this.put = {};
    });
    this.on(video, 'loadedmetadata', () => {
      const rate = this.stored('rate');
      if (rate !== undefined) video.playbackRate = rate;
      this.loading = false;
      if (this.engine === null) this.restoreNative(player);
    });
    this.on(video, 'ratechange', () => {
      const moving = (this.engine ?? {}) as Moving;
      const trick = moving.trick;
      const live = moving.live?.edge != null || video.duration === Number.POSITIVE_INFINITY;
      if (this.loading || live || (trick !== undefined && (trick.rate !== 1 || trick.scrubbing))) {
        return;
      }
      this.save('rate', video.playbackRate);
    });
    for (const name of ['audioTracks', 'textTracks'] as const) {
      const list = (video as unknown as Record<string, EventTarget | undefined>)[name];
      if (list !== undefined) this.on(list, 'change', () => this.noteNative(player));
    }
    this.on(player, 'sourcechange', () => {
      this.follow(player.engine);
    });
    this.follow(player.engine);
    this.keep(() => {
      this.follow(null);
    });
  }

  /** Puts the stored tracks and pin back on each engine once its manifest lists them, and saves the viewer's changes. */
  private follow(engine: Mattebox | null): void {
    this.offEngine?.();
    this.offEngine = null;
    this.engine = engine;
    if (engine === null) return;
    let offChanged = (): void => undefined;
    let offSelected = (): void => undefined;
    const offPinned = engine.on('quality:pinned', () => {
      this.notePin();
    });
    const ready = (): void => {
      offChanged();
      this.restoreEngine(engine);
      offSelected = engine.on('tracks:selected', () => {
        this.noteEngine(engine);
      });
    };
    if (engine.tracks.available.length > 0) ready();
    else offChanged = engine.on('tracks:changed', ready);
    this.offEngine = () => {
      offChanged();
      offSelected();
      offPinned();
    };
  }

  private restoreEngine(engine: Mattebox): void {
    const tracks = engine.tracks;
    for (const kind of ['audio', 'subtitles'] as const) {
      const type = kind === 'audio' ? 'audio' : 'text';
      const list = tracks.available.filter(
        (track) => track.contentType === type && tracks.selectable(track.id) && !track.forced,
      );
      const wanted = this.stored(kind);
      // Inside the engine's own listener a selection queues, so what the
      // element put back is what it asked for, not what `active` says yet.
      this.put[kind] = this.engineActive(engine, kind);
      if (wanted === null) {
        if (!(tracks.active('text')?.forced ?? false)) tracks.deselect('text');
        this.put[kind] = null;
      } else if (wanted !== undefined) {
        const active = tracks.active(type);
        const index = best(
          list.map(engineChoice),
          wanted,
          active === null ? -1 : list.indexOf(active),
        );
        const pick = list[index];
        if (pick !== undefined) {
          tracks.select(pick.id);
          this.put[kind] = engineChoice(pick);
        } else if (wanted.kind === LIVE_KIND) {
          // No subtitles in the language: live captions, where the audio is in it.
          if (!(tracks.active('text')?.forced ?? false)) tracks.deselect('text');
          this.put[kind] = null;
          this.wantLive(wanted.language);
        }
      }
    }
    const height = this.stored('quality');
    const quality = engine.quality;
    if (typeof height === 'number') {
      // The tallest at or under the height the viewer pinned, else the shortest.
      const fit = [...quality.selectable]
        .filter((rendition) => rendition.height !== undefined)
        .sort((a, b) => (b.height as number) - (a.height as number));
      const pick =
        fit.find((rendition) => (rendition.height as number) <= height) ?? fit[fit.length - 1];
      if (pick !== undefined) {
        // Before the pin, which the engine announces: put back, not chosen.
        // The stored height stays for a stream that has it.
        this.pinned = pick.id;
        quality.pin(pick.id);
        return;
      }
    }
    this.pinned = quality.pinned;
  }

  /** Asks the live captions package for live captions in `language`, as the viewer's choice. */
  private wantLive(language: string): void {
    const player = this.player;
    if (player === null || player.getAttribute(LIVE_LANGUAGE) === language) return;
    // Put back, not chosen: the attribute's observer then finds nothing new to save.
    this.put.subtitles = { language, kind: LIVE_KIND };
    player.setAttribute(LIVE_LANGUAGE, language);
  }

  /** Whether live captions run, which turns the subtitle track off without the viewer choosing off. */
  private live(): boolean {
    return this.player?.getAttribute(LIVE) === 'on';
  }

  /** The active track of `kind` as a choice: null for subtitles off, or for a forced track. */
  private engineActive(engine: Mattebox, kind: Kind): TrackChoice | null {
    const track = engine.tracks.active(kind === 'audio' ? 'audio' : 'text');
    return track === null || track.forced === true ? null : engineChoice(track);
  }

  private noteEngine(engine: Mattebox): void {
    for (const kind of ['audio', 'subtitles'] as const) {
      const now = this.engineActive(engine, kind);
      // A forced track replaces "off" on its own; the viewer's "off" came first.
      if (kind === 'subtitles' && now === null && engine.tracks.active('text') !== null) continue;
      if (kind === 'audio' && now === null) continue;
      if (kind === 'subtitles' && now === null && this.live()) continue;
      if (same(now, this.put[kind])) continue;
      this.put[kind] = now;
      this.save(kind, now as TrackChoice);
    }
  }

  private notePin(): void {
    const quality = this.engine?.quality;
    if (quality === undefined || quality.pinned === this.pinned) return;
    this.pinned = quality.pinned;
    const height = quality.renditions.find((rendition) => rendition.id === this.pinned)?.height;
    this.save('quality', height ?? null);
  }

  /** The native session's audio and subtitle tracks, as Safari lists them. */
  private native(player: PlayerHost, kind: Kind): NativeTrack[] {
    const name = kind === 'audio' ? 'audioTracks' : 'textTracks';
    const list = (player.media as unknown as Record<string, ArrayLike<NativeTrack> | undefined>)[
      name
    ];
    const tracks = list === undefined ? [] : Array.from(list);
    return kind === 'audio'
      ? tracks
      : tracks.filter((track) => track.kind === 'subtitles' || track.kind === 'captions');
  }

  private nativeActive(player: PlayerHost, kind: Kind): TrackChoice | null {
    const on = this.native(player, kind).find((track) =>
      kind === 'audio' ? track.enabled === true : track.mode === 'showing',
    );
    return on === undefined ? null : nativeChoice(on);
  }

  private restoreNative(player: PlayerHost): void {
    for (const kind of ['audio', 'subtitles'] as const) {
      const tracks = this.native(player, kind);
      const wanted = this.stored(kind);
      const live = kind === 'subtitles' && wanted?.kind === LIVE_KIND;
      if (wanted !== undefined && (tracks.length > 0 || live)) {
        const choices = tracks.map(nativeChoice);
        const index = wanted === null ? -1 : best(choices, wanted);
        // One audio track plays; a subtitle track shows, or none for off or for live captions.
        if (index !== -1 || (kind === 'subtitles' && (wanted === null || live))) {
          tracks.forEach((track, at) => {
            if (kind === 'audio') track.enabled = at === index;
            else track.mode = at === index ? 'showing' : 'disabled';
          });
        }
      }
      this.put[kind] = this.nativeActive(player, kind);
      // Subtitles in the language show instead; without them, live captions.
      if (live && wanted != null && this.put[kind] === null) this.wantLive(wanted.language);
    }
  }

  private noteNative(player: PlayerHost): void {
    if (this.engine !== null || this.loading) return;
    for (const kind of ['audio', 'subtitles'] as const) {
      const now = this.nativeActive(player, kind);
      if ((kind === 'audio' && now === null) || same(now, this.put[kind])) continue;
      if (kind === 'subtitles' && now === null && this.live()) continue;
      this.put[kind] = now;
      this.save(kind, now as TrackChoice);
    }
  }
}
