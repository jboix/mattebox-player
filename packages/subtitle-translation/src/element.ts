/**
 * <mbx-subtitle-translation>: the subtitles that show, in a language the
 * source does not have. It sits inside the player, like the live captions.
 * Where the browser has the Translator API, and while a subtitle track it
 * can translate shows, it sets `subtitle-translation="off"` on the player,
 * the track's language in `subtitle-translation-source` and the languages to
 * translate into in `subtitle-translation-languages`, so
 * <mbx-subtitle-translation-items> offers them in the subtitles menu. A
 * language tag in `subtitle-translation` starts the translation into it,
 * and `off` stops it.
 *
 * The translation belongs to the track that shows. The element never
 * shows a track itself: with none to translate, the three attributes are
 * gone and nothing is translated.
 *
 * It translates the cues of the subtitle track that shows, in place: each
 * cue's text becomes its translation before the cue shows, from the
 * playhead to a minute ahead. A cue it did not reach in time shows its
 * own words. Turning the translation off gives every cue its words back.
 * The cues stay the browser's own, so the player places and styles them as
 * it does any subtitle.
 *
 * In place, not in a second track, because the engine shows the selected
 * track and gives no cue of a track that does not show. Wanted: a track of
 * its own, marked as translated. That needs the engine to load a text
 * track without showing it, which `engine.transcript.cues` does only where
 * the transcript stage is installed.
 *
 * The element keeps the language the viewer chose through new sources:
 * the first track of a new source that shows and can be translated into
 * it is. A language the source has subtitles in is never offered, since a
 * person wrote those. The viewer's own off forgets the language.
 *
 * Attributes: `languages` lists the languages to offer, separated by
 * spaces, in place of the list of the languages Chrome translates.
 * `unavailable` is the element's own, and reads `browser` where the
 * browser has no Translator API. The `label-*` attributes replace the
 * element's words.
 */
import type { Mattebox } from 'mattebox';
import { Component } from './component.js';
import type { CueSource } from './cue-text.js';
import { compose, source } from './cue-text.js';
import type { PlayerHost } from './host.js';
import { CANDIDATES, primary, translatable } from './languages.js';
import { LANGUAGES, PROGRESS, SOURCE, style, TRANSLATION } from './shared.js';
import STYLE from './translation.css?inline';
import type { Failure, Translation } from './translator.js';
import { create, supported, translates } from './translator.js';

/** The browser's cue size against the video's height, per WebVTT, which the player's subtitles use too. */
const CUE_SIZE = 0.05;
/** A cue's line height against its font size, as the browsers draw it. */
const LINE_HEIGHT = 1.3;
/** The player's subtitle sizes, as scales of the cue size. */
const SCALES: Readonly<Record<string, number>> = {
  small: 0.75,
  medium: 1,
  large: 1.5,
  xlarge: 2,
};
/** The notice's font size against the cue's, and the smallest it gets, in pixels. */
const NOTICE_SIZE = 0.6;
const NOTICE_MIN = 12;
/** The cue lines the notice leaves room for under itself. */
const CUE_LINES = 2;
/** Pixels between the bar, the subtitles and the notice. */
const AIR = 6;
/** How long a notice stays, such as the one that says a machine translated the words. */
const NOTICE_MS = 5000;
/** How far ahead of the playhead cues are translated, in seconds. */
const AHEAD_S = 60;
/** The translations kept for a pair of languages. A line said twice is translated once. */
const CACHE_MAX = 2000;
/** Past this many changed cues, those the engine removed from the track are forgotten. */
const PRUNE_AT = 500;

/** Why the translation cannot work here: the browser has no Translator API. */
export type Unavailable = 'browser';

/** A subtitle track of the source whose words can be translated. */
interface Subtitle {
  /** Its language, as the translator takes it. */
  readonly lang: string;
  readonly showing: boolean;
}

/** What the source has. */
interface Survey {
  /** The tracks to translate from. */
  readonly sources: readonly Subtitle[];
  /** The primary languages the source has subtitles in. */
  readonly covered: ReadonlySet<string>;
}

/** The video's subtitle and caption tracks. A device that plays in the video's place has none. */
function textTracks(player: PlayerHost): TextTrack[] {
  const list = (player.media as { textTracks?: ArrayLike<TextTrack> }).textTracks;
  return list === undefined
    ? []
    : Array.from(list).filter((track) => track.kind === 'subtitles' || track.kind === 'captions');
}

/** What the engine's source has. */
function engineSurvey(engine: Mattebox): Survey {
  const sources: Subtitle[] = [];
  const covered = new Set<string>();
  const tracks = engine.tracks;
  const active = tracks.active('text')?.id;
  for (const track of tracks.available) {
    if (track.contentType !== 'text' || track.forced === true) continue;
    if (!tracks.selectable(track.id)) continue;
    const lang = translatable(track.lang);
    if (lang === '') continue;
    covered.add(primary(lang));
    // Captions carried in the video roll up word by word: a cue of them is no sentence.
    if (track.instreamId !== undefined) continue;
    sources.push({ lang, showing: track.id === active });
  }
  return { sources, covered };
}

/** What a source the browser plays itself has: the video's own tracks. */
function nativeSurvey(player: PlayerHost): Survey {
  const sources: Subtitle[] = [];
  const covered = new Set<string>();
  for (const track of textTracks(player)) {
    const lang = translatable(track.language);
    if (lang === '') continue;
    covered.add(primary(lang));
    sources.push({ lang, showing: track.mode === 'showing' });
  }
  return { sources, covered };
}

export class MbxSubtitleTranslation extends Component {
  static get observedAttributes(): readonly string[] {
    return ['languages'];
  }

  /** The paragraph the notice goes in, and its text. */
  declare private readonly box: HTMLParagraphElement;
  declare private readonly text: HTMLSpanElement;
  /** What the element says: preparing, that a machine translated the words, or why it stopped. */
  declare private notice: string | null;
  declare private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  /** Whether this element set the player's attributes, and so removes them on detach. */
  declare private offered: boolean;
  /** Bumped on every survey, so a late answer about an old source is dropped. */
  declare private probes: number;
  /** The value this element last wrote to `subtitle-translation`, to tell its own changes from the viewer's. */
  declare private own: string | null;
  /** The language the viewer chose, kept through new sources. Null after the viewer's own off. */
  declare private wanted: string | null;
  /** This source already got the viewer's language, or the viewer chose on it. */
  declare private acted: boolean;
  /** The track whose cues are translated, or null while none is. */
  declare private track: TextTrack | null;
  /** The pair translated now, as `source>target`, or '' while none is. */
  declare private pair: string;
  /** Bumped when the track or the pair changes, so a late translation is dropped. */
  declare private run: number;
  declare private translator: Translation | null;
  /** The pair `translator` was made for. */
  declare private made: string;
  /** A translation is on its way: the translator answers one at a time. */
  declare private busy: boolean;
  /** The cues changed, with their own words, to give back. */
  declare private readonly changed: Map<VTTCue, string>;
  /** The cues with nothing to translate, or that the translator refused. */
  declare private skipped: WeakSet<TextTrackCue>;
  /** The translations of the current pair, by the words translated. */
  declare private readonly cache: Map<string, string>;
  declare private readonly pump: () => void;

  constructor() {
    super();
    this.notice = null;
    this.noticeTimer = undefined;
    this.offered = false;
    this.probes = 0;
    this.own = null;
    this.wanted = null;
    this.acted = false;
    this.track = null;
    this.pair = '';
    this.run = 0;
    this.translator = null;
    this.made = '';
    this.busy = false;
    this.changed = new Map();
    this.skipped = new WeakSet();
    this.cache = new Map();
    this.pump = () => {
      this.translateNext();
    };
    const root = this.attachShadow({ mode: 'open' });
    this.box = document.createElement('p');
    this.box.setAttribute('part', 'notice');
    this.text = document.createElement('span');
    this.text.setAttribute('part', 'text');
    this.box.append(this.text);
    root.append(style(STYLE), this.box);
  }

  override connectedCallback(): void {
    // Not in the constructor: an element made by createElement may not add attributes there.
    // The notice says how the subtitles are made, which a screen reader user learns from the menu's badge.
    this.setAttribute('aria-hidden', 'true');
    this.hidden = true;
    super.connectedCallback();
  }

  override attributeChangedCallback(): void {
    super.attributeChangedCallback();
    if (this.player !== null) this.survey();
  }

  protected override attach(player: PlayerHost): void {
    if (!supported()) {
      this.setAttribute('unavailable', 'browser');
      return;
    }
    this.removeAttribute('unavailable');
    this.observe(player, [TRANSLATION], () => {
      this.sync();
    });
    this.observe(player, ['subtitle-size', 'subtitle-background', 'idle'], () => {
      this.render();
    });
    const media = player.media;
    // New cues arrive as the buffer grows, and a seek moves the minute to translate.
    this.listen(media, ['timeupdate', 'seeking', 'seeked', 'progress'], this.pump);
    // A new source is a new set of subtitles, and the viewer's language applies to it again.
    this.listen(media, ['loadedmetadata', 'emptied'], () => {
      this.acted = false;
      this.survey();
    });
    const list = (media as { textTracks?: EventTarget }).textTracks;
    if (list !== undefined) {
      this.listen(list, ['change', 'addtrack', 'removetrack'], () => {
        this.survey();
      });
    }
    this.follow(player, (engine) => {
      this.acted = false;
      this.survey();
      if (engine === null) return undefined;
      const offSelected = engine.on('tracks:selected', () => {
        this.survey();
      });
      const offChanged = engine.on('tracks:changed', () => {
        this.survey();
      });
      return () => {
        offSelected();
        offChanged();
      };
    });
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(() => {
        this.render();
      });
      observer.observe(player);
      this.keep(() => {
        observer.disconnect();
      });
    }
    this.sync();
  }

  protected override detach(player: PlayerHost): void {
    this.halt();
    this.translator?.destroy();
    this.translator = null;
    this.made = '';
    this.cache.clear();
    clearTimeout(this.noticeTimer);
    this.noticeTimer = undefined;
    this.notice = null;
    this.probes += 1;
    player.removeAttribute(PROGRESS);
    if (this.offered) {
      player.removeAttribute(TRANSLATION);
      player.removeAttribute(LANGUAGES);
      player.removeAttribute(SOURCE);
    }
    this.offered = false;
    this.hidden = true;
  }

  /** What the source has to translate from, and the languages it already has. */
  private look(player: PlayerHost): Survey {
    const engine = player.engine;
    return engine !== null ? engineSurvey(engine) : nativeSurvey(player);
  }

  /**
   * Finds what the track that shows can be translated into, and offers it
   * to the menu or takes the offer back. Then gives the track the
   * language the viewer chose on an earlier source.
   */
  private survey(): void {
    const player = this.player;
    if (player === null || this.hasAttribute('unavailable')) return;
    this.probes += 1;
    const probe = this.probes;
    const { sources, covered } = this.look(player);
    const from = sources.find((each) => each.showing);
    if (from === undefined) {
      this.offer(player, '', []);
      this.update();
      return;
    }
    const set = this.getAttribute('languages');
    const listed = set === null ? CANDIDATES : set.split(/\s+/).map((tag) => translatable(tag));
    const candidates = listed.filter(
      (tag, index) =>
        tag !== '' &&
        listed.indexOf(tag) === index &&
        !covered.has(primary(tag)) &&
        primary(tag) !== primary(from.lang),
    );
    // The menu names the track that shows at once. Its languages follow, when the browser answered.
    if (this.offered && player.getAttribute(SOURCE) !== from.lang) {
      player.setAttribute(SOURCE, from.lang);
    }
    void Promise.all(candidates.map((tag) => translates(from.lang, tag))).then((answers) => {
      if (probe !== this.probes || this.player !== player) return;
      this.offer(
        player,
        from.lang,
        candidates.filter((_, index) => answers[index] === true),
      );
      this.resume(player);
    });
    this.update();
  }

  /**
   * Lists `languages` on the player for the menu, with the language of the
   * track they translate `from`, or takes the offer back when there is none.
   */
  private offer(player: PlayerHost, from: string, languages: readonly string[]): void {
    if (languages.length === 0) {
      if (!this.offered) return;
      this.offered = false;
      // The element's own change: the viewer's language stays, for the next track of a new source.
      this.own = null;
      player.removeAttribute(TRANSLATION);
      player.removeAttribute(LANGUAGES);
      player.removeAttribute(SOURCE);
      return;
    }
    const list = languages.join(' ');
    // Written only on a change: the menu draws itself again on every write.
    if (player.getAttribute(LANGUAGES) !== list) player.setAttribute(LANGUAGES, list);
    if (player.getAttribute(SOURCE) !== from) player.setAttribute(SOURCE, from);
    if (!player.hasAttribute(TRANSLATION)) {
      this.own = 'off';
      player.setAttribute(TRANSLATION, 'off');
    }
    this.offered = true;
  }

  /**
   * Once per source, for the first track of it that shows: the language
   * the viewer chose on an earlier source, where the track can be
   * translated into it.
   */
  private resume(player: PlayerHost): void {
    const wanted = this.wanted;
    if (this.acted || wanted === null || player.getAttribute(TRANSLATION) !== 'off') return;
    this.acted = true;
    if ((player.getAttribute(LANGUAGES) ?? '').split(' ').includes(wanted)) this.turn(wanted);
  }

  /** Sets the player's `subtitle-translation` as this element's own change, where the player offers it. */
  private turn(value: string): void {
    const player = this.player;
    if (player === null || !player.hasAttribute(TRANSLATION)) return;
    if (player.getAttribute(TRANSLATION) === value) return;
    this.own = value;
    player.setAttribute(TRANSLATION, value);
  }

  /** Reads the player's attribute: a change this element did not make is the viewer's, through the menu, or the page's. */
  private sync(): void {
    const player = this.player;
    if (player === null) return;
    const value = player.getAttribute(TRANSLATION);
    const viewer = this.own !== value;
    this.own = null;
    if (viewer && value !== null) {
      this.wanted = value === 'off' ? null : value;
      this.acted = true;
    }
    this.update();
  }

  /** The video's track that shows, when it is one of `sources`, with its language. */
  private showing(
    player: PlayerHost,
    sources: readonly Subtitle[],
  ): { readonly lang: string; readonly track: TextTrack } | null {
    const from = sources.find((each) => each.showing);
    const track = textTracks(player).find((each) => each.mode === 'showing');
    return from === undefined || track === undefined ? null : { lang: from.lang, track };
  }

  /**
   * Makes what runs match the player's attribute and the track that
   * shows. Safe to call at any time: it changes nothing that is already
   * right.
   */
  private update(): void {
    const player = this.player;
    if (player === null) return;
    const value = player.getAttribute(TRANSLATION);
    const target = value === null || value === 'off' ? null : translatable(value);
    if (target === null || target === '') {
      this.halt();
      // No language is chosen: the translator holds a language model in memory for nothing.
      if (value !== null) {
        this.translator?.destroy();
        this.translator = null;
        this.made = '';
        this.cache.clear();
      }
      this.render();
      return;
    }
    const { sources, covered } = this.look(player);
    // The source has subtitles in the language asked for: a person's words need no translation.
    // The viewer finds them in the menu. Off as the element's own change: the language stays, for the next source.
    if (covered.has(primary(target))) {
      this.halt();
      this.turn('off');
      return;
    }
    const from = this.showing(player, sources);
    // No track to translate shows. The element shows none itself: which one is the viewer's to say.
    if (from === null) {
      this.halt();
      return;
    }
    const pair = `${from.lang}>${target}`;
    if (pair === this.pair && from.track === this.track) {
      this.translateNext();
      return;
    }
    this.halt();
    this.begin(player, from.track, from.lang, target, pair);
  }

  /** Starts translating `track` from `lang` to `target`, with the translator of the pair or a new one. */
  private begin(
    player: PlayerHost,
    track: TextTrack,
    lang: string,
    target: string,
    pair: string,
  ): void {
    this.track = track;
    this.pair = pair;
    this.run += 1;
    const run = this.run;
    track.addEventListener('cuechange', this.pump);
    const note = (): void => {
      this.say(
        this.word(
          'label-note',
          'subtitleTranslationNote',
          'Translated automatically by your browser',
        ),
        NOTICE_MS,
      );
    };
    if (this.translator !== null && this.made === pair) {
      note();
      this.translateNext();
      return;
    }
    this.translator?.destroy();
    this.translator = null;
    this.made = '';
    this.cache.clear();
    const preparing = this.word(
      'label-preparing',
      'subtitleTranslationPreparing',
      'Preparing the translation',
    );
    // In the click that chose the language: the download of a language needs a gesture.
    void create(lang, target, (percent) => {
      if (run !== this.run) return;
      // A language the device has reports 100 at once, and needs no words.
      if (percent >= 100) return;
      player.setAttribute(PROGRESS, String(percent));
      this.say(`${preparing} (${percent}%)`, 0);
    }).then((result) => {
      if (run !== this.run) {
        if (typeof result !== 'string') result.destroy();
        return;
      }
      player.removeAttribute(PROGRESS);
      if (typeof result === 'string') {
        this.fail(result);
        return;
      }
      this.translator = result;
      this.made = pair;
      note();
      this.translateNext();
    });
  }

  /** Stops translating the track, and gives every cue its own words back. */
  private halt(): void {
    this.run += 1;
    this.track?.removeEventListener('cuechange', this.pump);
    this.track = null;
    this.pair = '';
    this.changed.forEach((text, cue) => {
      cue.text = text;
    });
    this.changed.clear();
    this.skipped = new WeakSet();
    this.player?.removeAttribute(PROGRESS);
    if (this.notice !== null && this.noticeTimer === undefined) this.say(null, 0);
  }

  /** Stops, says why, and turns the player's attribute off so the menu reads the track that shows. */
  private fail(failure: Failure): void {
    this.halt();
    const words: Record<Failure, string> = {
      language: this.word(
        'label-language',
        'subtitleTranslationLanguage',
        'The translation is not available for this language',
      ),
      download: this.word(
        'label-download',
        'subtitleTranslationDownload',
        'The translation could not be downloaded',
      ),
      error: this.word('label-error', 'subtitleTranslationError', 'The translation stopped'),
    };
    this.say(words[failure], NOTICE_MS);
    // Off as the element's own change: the viewer's language stays, for the next source.
    this.turn('off');
  }

  /** The next cue to translate: the first one from the playhead to a minute ahead that still has its own words. */
  private next(track: TextTrack, now: number): VTTCue | null {
    const cues = track.cues;
    if (cues === null) return null;
    for (let i = 0; i < cues.length; i += 1) {
      const cue = cues[i];
      if (cue === undefined || cue.endTime <= now) continue;
      // The list is in the order of the start times.
      if (cue.startTime > now + AHEAD_S) break;
      if (!(cue instanceof VTTCue) || this.changed.has(cue) || this.skipped.has(cue)) continue;
      return cue;
    }
    return null;
  }

  /** The translator's answer for each part of `from`, from the cache where it has one. */
  private translateParts(translator: Translation, from: CueSource): Promise<string[]> {
    const out: string[] = [];
    let chain: Promise<void> = Promise.resolve();
    for (const part of from.parts) {
      chain = chain.then(() => {
        const cached = this.cache.get(part);
        if (cached !== undefined) {
          out.push(cached);
          return undefined;
        }
        return translator.translate(part).then((text) => {
          if (this.cache.size >= CACHE_MAX) this.cache.clear();
          this.cache.set(part, text);
          out.push(text);
        });
      });
    }
    return chain.then(() => out);
  }

  /** Translates the next cue, then the one after, until the minute ahead is done. One at a time. */
  private translateNext(): void {
    const player = this.player;
    const translator = this.translator;
    const track = this.track;
    if (player === null || translator === null || track === null || this.busy) return;
    if (this.made !== this.pair) return;
    let cue = this.next(track, player.media.currentTime);
    let from = cue === null ? null : source(cue.text);
    // A cue with no words is passed over without a turn of the translator.
    while (cue !== null && from === null) {
      this.skipped.add(cue);
      cue = this.next(track, player.media.currentTime);
      from = cue === null ? null : source(cue.text);
    }
    if (cue === null || from === null) return;
    const one = cue;
    const parts = from;
    const run = this.run;
    this.busy = true;
    this.translateParts(translator, parts)
      .then(
        (translated) => {
          if (run !== this.run) return;
          this.changed.set(one, one.text);
          one.text = compose(parts, translated);
          if (this.changed.size > PRUNE_AT) this.prune();
          // The player places a cue when it starts to show, from the lines its text takes.
          // Wanted: the player measures a cue again when its text changes. A `cuechange` is what it listens to.
          const now = player.media.currentTime;
          if (one.startTime <= now && now < one.endTime)
            track.dispatchEvent(new Event('cuechange'));
        },
        () => {
          // The translator refused the text: the cue keeps its own words.
          if (run === this.run) this.skipped.add(one);
        },
      )
      .then(() => {
        this.busy = false;
        this.translateNext();
      });
  }

  /** Forgets the changed cues the engine removed from the track: nothing shows them again. */
  private prune(): void {
    this.changed.forEach((_, cue) => {
      if (cue.track === null) this.changed.delete(cue);
    });
  }

  /** Shows `text` over the picture, for `ms` or until replaced; null clears it. */
  private say(text: string | null, ms: number): void {
    clearTimeout(this.noticeTimer);
    this.noticeTimer = undefined;
    this.notice = text;
    if (text !== null && ms > 0) {
      this.noticeTimer = setTimeout(() => {
        this.noticeTimer = undefined;
        this.notice = null;
        this.render();
      }, ms);
    }
    this.render();
  }

  protected override render(): void {
    const player = this.player;
    if (player === null) return;
    const text = this.notice;
    this.hidden = text === null;
    if (text === null) return;
    if (this.text.textContent !== text) this.text.textContent = text;
    const look = player.getAttribute('subtitle-background');
    this.setAttribute('background', look === 'none' || look === 'solid' ? look : 'dark');
    const box = player.media.getBoundingClientRect();
    const scale = SCALES[player.getAttribute('subtitle-size') ?? ''] ?? 1;
    const cue = box.height * CUE_SIZE * scale;
    this.style.setProperty(
      '--mbx-subtitle-translation-size',
      `${Math.max(NOTICE_MIN, Math.round(cue * NOTICE_SIZE))}px`,
    );
    // Above the room of two subtitle lines, which sit above the bar while it shows, and a line off the edge otherwise.
    // The player exposes no measure of what the bar covers or of where a cue is, so the bar's whole box counts.
    const line = cue * LINE_HEIGHT;
    const bar = player.querySelector('mbx-control-bar');
    const shown =
      bar !== null && player.getAttribute('controls') === 'custom' && !player.hasAttribute('idle');
    const floor = shown
      ? player.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + AIR
      : line;
    this.style.setProperty(
      '--mbx-subtitle-translation-lift',
      `${Math.round(floor + CUE_LINES * line + AIR)}px`,
    );
  }
}
