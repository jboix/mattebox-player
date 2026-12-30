/**
 * <mbx-subtitle-translation> in a real player, over a fake Translator, so
 * every browser runs the suite. Chrome's own translator needs a language
 * download; what is asserted here is the offer, the handoff to the
 * translator, the cues' words and the notices.
 *
 * The video is the player's own, made deterministic, and the engine is one
 * a test holds: the tracks it offers and the one that shows. Its text
 * tracks are real ones on the video, as the engine's are.
 */
import { MatteboxPlayerElement } from '@mattebox/player';
import { nativeHandler } from '@mattebox/player-core';
import type { MbxSubtitleTranslation } from '@mattebox/player-subtitle-translation';
import '@mattebox/player-subtitle-translation';
import { afterEach, describe, expect, it } from 'vitest';
import { violations } from '../../../../test/browser/axe.js';
import { fakeMedia } from '../../../player/test/browser/helpers.js';

/** What the fake translator was asked, and how a test drives it. */
const ctx = {
  /** The pairs translators were created for, as `source>target`. */
  created: [] as string[],
  /** The texts translated. */
  translated: [] as string[],
  destroyed: 0,
  /** The name of the error `create()` rejects with, or null. */
  fail: null as string | null,
  /** A download in progress: the part done, and what ends it. Null when the device has the language. */
  download: null as { readonly loaded: number; readonly done: Promise<void> } | null,
  /** A text `translate()` rejects. */
  refused: '',
};

interface CreateOptions {
  readonly sourceLanguage: string;
  readonly targetLanguage: string;
  readonly monitor?: (monitor: EventTarget) => void;
}

class FakeTranslator {
  declare private readonly target: string;

  constructor(target: string) {
    this.target = target;
  }

  /** Kannada is the one language this browser lacks. The answer for a pair never changes, as in a browser. */
  static async availability(options: CreateOptions): Promise<string> {
    return options.targetLanguage === 'kn' ? 'unavailable' : 'downloadable';
  }

  static async create(options: CreateOptions): Promise<FakeTranslator> {
    ctx.created.push(`${options.sourceLanguage}>${options.targetLanguage}`);
    if (ctx.fail !== null) throw new DOMException('refused', ctx.fail);
    const download = ctx.download;
    if (download !== null) {
      const monitor = new EventTarget();
      options.monitor?.(monitor);
      monitor.dispatchEvent(
        Object.assign(new Event('downloadprogress'), { loaded: download.loaded }),
      );
      await download.done;
    }
    return new FakeTranslator(options.targetLanguage);
  }

  async translate(text: string): Promise<string> {
    if (text === ctx.refused) throw new DOMException('too long', 'QuotaExceededError');
    ctx.translated.push(text);
    return `[${this.target}] ${text}`;
  }

  destroy(): void {
    ctx.destroyed += 1;
  }
}

const globals = globalThis as { Translator?: unknown };
globals.Translator = FakeTranslator;

afterEach(() => {
  for (const node of document.querySelectorAll('mattebox-player')) node.remove();
  globals.Translator = FakeTranslator;
  ctx.created = [];
  ctx.translated = [];
  ctx.destroyed = 0;
  ctx.fail = null;
  ctx.download = null;
  ctx.refused = '';
});

interface FakeTrack {
  readonly id: string;
  readonly contentType: 'text';
  readonly lang: string;
  readonly forced?: boolean;
  readonly instreamId?: string;
}

const EN: FakeTrack = { id: 'subs:en', contentType: 'text', lang: 'en' };
const FR: FakeTrack = { id: 'subs:fr', contentType: 'text', lang: 'fra' };
const DE: FakeTrack = { id: 'subs:de', contentType: 'text', lang: 'de' };
const CC: FakeTrack = { id: 'cc1', contentType: 'text', lang: 'en', instreamId: 'CC1' };

/**
 * What the element reads of an engine. Each track has a text track on the
 * video with no language, as the engine's own have, and the one selected
 * shows.
 */
function fakeEngine(video: HTMLVideoElement, tracks: readonly FakeTrack[], audio = 'en') {
  const listeners = new Map<string, Set<() => void>>();
  const natives = new Map<string, TextTrack>();
  let showing: string | null = null;
  const native = (id: string): TextTrack => {
    let track = natives.get(id);
    if (track === undefined) {
      track = video.addTextTrack('subtitles', `mattebox:${id}`);
      track.mode = 'disabled';
      natives.set(id, track);
    }
    return track;
  };
  const show = (id: string | null): void => {
    showing = id;
    for (const track of tracks) native(track.id).mode = track.id === id ? 'showing' : 'disabled';
    for (const listener of listeners.get('tracks:selected') ?? []) listener();
  };
  for (const track of tracks) native(track.id);
  const engine = {
    on(name: string, listener: () => void): () => void {
      const set = listeners.get(name) ?? new Set();
      listeners.set(name, set);
      set.add(listener);
      return () => set.delete(listener);
    },
    tracks: {
      all: tracks,
      video: { available: [], active: null },
      audio: { available: [], active: { lang: audio } },
      text: {
        available: tracks,
        get active() {
          return tracks.find((track) => track.id === showing) ?? null;
        },
        select: show,
        off: () => {
          show(null);
        },
      },
    },
  };
  return {
    engine,
    show,
    /** The id of the track that shows. */
    showing: () => showing,
    /** Adds a cue to a track, as a loaded segment does. */
    cue(id: string, start: number, end: number, text: string): VTTCue {
      const cue = new VTTCue(start, end, text);
      native(id).addCue(cue);
      return cue;
    },
    /** The track is retired with its source, as the engine does on a new load. */
    retire(): void {
      for (const track of natives.values()) {
        track.mode = 'hidden';
        for (const cue of Array.from(track.cues ?? [])) track.removeCue(cue);
        track.mode = 'disabled';
      }
    },
  };
}

type Fake = ReturnType<typeof fakeEngine>;

interface Mounted {
  readonly player: MatteboxPlayerElement;
  readonly element: MbxSubtitleTranslation;
  readonly media: ReturnType<typeof fakeMedia>;
  /** An engine over the player's video. It plays once `source` is called with it. */
  engine(tracks: readonly FakeTrack[], audio?: string): Fake;
  /** Another source plays on `fake`. */
  source(fake: Fake | null): Promise<void>;
  /** The notice on screen, or '' while there is none. */
  notice(): string;
}

/** A player with the element inside, and no source yet. */
function mount(attributes: Record<string, string> = {}): Mounted {
  const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
  player.setAttribute('controls', 'custom');
  player.style.cssText = 'display: block; width: 960px; height: 540px;';
  const media = fakeMedia(player.media);
  let current: Fake | null = null;
  // The session's engine is the core's to make. The test stands in for it.
  Object.defineProperty(player, 'engine', {
    configurable: true,
    get: () => current?.engine ?? null,
  });
  const element = document.createElement('mbx-subtitle-translation');
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  player.append(element);
  document.body.append(player);
  return {
    player,
    element,
    media,
    engine: (tracks, audio) => fakeEngine(player.media, tracks, audio),
    async source(fake) {
      current = fake;
      player.dispatchEvent(new CustomEvent('sourcechange'));
      await media.metadata(120);
    },
    // The element draws nothing itself: its words are in the player's caption layer.
    notice: () =>
      player.captions.list
        .filter((caption) => caption.notice)
        .map((caption) => caption.text)
        .join('\n'),
  };
}

/** The languages the player lists for the menu. */
const offered = (player: HTMLElement): string[] =>
  (player.getAttribute('subtitle-translation-languages') ?? '').split(' ').filter(Boolean);

describe('<mbx-subtitle-translation>', () => {
  it('offers the languages the browser translates into, without those the source has', async () => {
    const { player, engine, source } = mount();
    expect(player.hasAttribute('subtitle-translation')).toBe(false);
    const fake = engine([EN, FR]);
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    // The menu names the track that shows.
    expect(player.getAttribute('subtitle-translation-source')).toBe('en');
    const list = offered(player);
    expect(list).toContain('de');
    expect(list).toContain('zh-Hant');
    // The source has subtitles in English and French, written by a person.
    expect(list).not.toContain('en');
    expect(list).not.toContain('fr');
    // The browser has no Kannada.
    expect(list).not.toContain('kn');
    expect(ctx.created).toEqual([]);
  });

  it('offers the languages the page lists', async () => {
    const { player, engine, source } = mount({ languages: 'de pt-BR en kn' });
    const fake = engine([EN]);
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => offered(player)).toEqual(['de', 'pt']);
  });

  it('offers nothing while no track shows, and shows none itself', async () => {
    const { player, engine, source } = mount();
    const fake = engine([EN, FR]);
    const cue = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    await source(fake);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(player.hasAttribute('subtitle-translation')).toBe(false);
    expect(player.hasAttribute('subtitle-translation-source')).toBe(false);
    // A page asks for a language: which track to translate is the viewer's to say.
    player.setAttribute('subtitle-translation', 'de');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(fake.showing()).toBeNull();
    expect(cue.text).toBe('The ferry leaves.');
    expect(ctx.created).toEqual([]);
    player.removeAttribute('subtitle-translation');
    // A track shows, then stops: the offer comes and goes with it.
    fake.show('subs:fr');
    await expect.poll(() => player.getAttribute('subtitle-translation-source')).toBe('fr');
    expect(player.getAttribute('subtitle-translation')).toBe('off');
    fake.show(null);
    await expect.poll(() => player.hasAttribute('subtitle-translation')).toBe(false);
    expect(player.hasAttribute('subtitle-translation-source')).toBe(false);
    expect(player.hasAttribute('subtitle-translation-languages')).toBe(false);
  });

  it('offers nothing for a source without subtitles to translate', async () => {
    const { player, engine, source } = mount();
    // Captions carried in the video, and a track without a language, are no source.
    const fake = engine([CC, { ...EN, forced: true }, { ...FR, lang: 'und' }]);
    await source(fake);
    fake.show('cc1');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(player.hasAttribute('subtitle-translation')).toBe(false);
    fake.show('subs:fr');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(player.hasAttribute('subtitle-translation')).toBe(false);
    expect(player.hasAttribute('subtitle-translation-languages')).toBe(false);
  });

  it('says so where the browser has no Translator API, and offers nothing', async () => {
    delete globals.Translator;
    const { player, element, engine, source } = mount();
    await source(engine([EN]));
    await expect.poll(() => element.getAttribute('unavailable')).toBe('browser');
    expect(player.hasAttribute('subtitle-translation')).toBe(false);
  });

  it('translates the cues from the playhead to a minute ahead, and no further', async () => {
    const { player, engine, source } = mount();
    const fake = engine([EN]);
    const past = fake.cue('subs:en', 0, 2, 'Before the start.');
    const now = fake.cue('subs:en', 10, 14, 'The ferry leaves\nat dawn.');
    const soon = fake.cue('subs:en', 40, 44, '<i>Meanwhile, at sea.</i>');
    const notes = fake.cue('subs:en', 50, 52, '♪');
    const far = fake.cue('subs:en', 100, 104, 'The bus waits.');
    await source(fake);
    fake.show('subs:en');
    player.media.currentTime = 12;
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => soon.text).toBe('<i>[de] Meanwhile, at sea.</i>');
    expect(now.text).toBe('[de] The ferry leaves at dawn.');
    expect(ctx.created).toEqual(['en>de']);
    // What is behind the playhead and what is past the minute keep their words.
    expect(past.text).toBe('Before the start.');
    expect(far.text).toBe('The bus waits.');
    // Notes alone are not sent to the translator.
    expect(notes.text).toBe('♪');
    expect(ctx.translated).toEqual(['The ferry leaves at dawn.', 'Meanwhile, at sea.']);
    // The playhead moves on, and the next minute is translated.
    player.media.currentTime = 60;
    await expect.poll(() => far.text).toBe('[de] The bus waits.');
  });

  it('translates a cue that arrives later', async () => {
    const { player, engine, source, media } = mount();
    const fake = engine([EN]);
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'es');
    await expect.poll(() => ctx.created).toEqual(['en>es']);
    const late = fake.cue('subs:en', 20, 24, 'A late line.');
    // A loaded segment grows the buffer.
    await media.buffer(60);
    await expect.poll(() => late.text).toBe('[es] A late line.');
  });

  it('gives every cue its own words back when the translation is turned off', async () => {
    const { player, engine, source } = mount();
    const fake = engine([EN]);
    const first = fake.cue('subs:en', 1, 4, 'Salt &amp; pepper.');
    const second = fake.cue('subs:en', 5, 8, '- Are you coming?\n- Not today.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => second.text).toBe('[de] - Are you coming?\n[de] - Not today.');
    expect(first.text).toBe('[de] Salt &amp; pepper.');
    player.setAttribute('subtitle-translation', 'off');
    await expect.poll(() => second.text).toBe('- Are you coming?\n- Not today.');
    expect(first.text).toBe('Salt &amp; pepper.');
    // No language is chosen: the translator is freed.
    expect(ctx.destroyed).toBe(1);
  });

  it('gives the words back although the track stopped showing first', async () => {
    const { player, engine, source } = mount();
    const fake = engine([EN]);
    const cue = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => cue.text).toBe('[de] The ferry leaves.');
    // As the menu's Off does: the attribute, then the track.
    player.setAttribute('subtitle-translation', 'off');
    fake.show(null);
    await expect.poll(() => cue.text).toBe('The ferry leaves.');
  });

  it('shows no track when the one it translates goes off while a language is chosen', async () => {
    const { player, engine, source } = mount();
    const fake = engine([FR, EN]);
    const cue = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => cue.text).toBe('[de] The ferry leaves.');
    // The track goes off first, as a control other than the menu may do it.
    fake.show(null);
    await expect.poll(() => player.hasAttribute('subtitle-translation')).toBe(false);
    expect(fake.showing()).toBeNull();
    expect(cue.text).toBe('The ferry leaves.');
  });

  it('follows the track that shows, and translates from its language', async () => {
    const { player, engine, source } = mount();
    const fake = engine([EN, FR]);
    const english = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    const french = fake.cue('subs:fr', 1, 4, 'Le ferry part.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => english.text).toBe('[de] The ferry leaves.');
    fake.show('subs:fr');
    await expect.poll(() => french.text).toBe('[de] Le ferry part.');
    expect(player.getAttribute('subtitle-translation-source')).toBe('fr');
    expect(english.text).toBe('The ferry leaves.');
    expect(ctx.created).toEqual(['en>de', 'fr>de']);
  });

  it('turns itself off when the track that shows is in the language asked for', async () => {
    const { player, engine, source } = mount({ languages: 'de es' });
    const fake = engine([EN]);
    const cue = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'en');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(player.getAttribute('subtitle-translation')).toBe('off');
    expect(cue.text).toBe('The ferry leaves.');
    expect(ctx.created).toEqual([]);
  });

  it('shows the download of a language, then says a machine translated the words', async () => {
    let finish = (): void => {};
    ctx.download = {
      loaded: 0.4,
      done: new Promise((resolve) => {
        finish = resolve;
      }),
    };
    const { player, engine, source, notice } = mount();
    const fake = engine([EN]);
    const cue = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => player.getAttribute('subtitle-translation-progress')).toBe('40');
    expect(notice()).toBe('Preparing the translation (40%)');
    // The subtitles keep their own words while the language downloads.
    expect(cue.text).toBe('The ferry leaves.');
    finish();
    await expect.poll(() => cue.text).toBe('[de] The ferry leaves.');
    expect(player.hasAttribute('subtitle-translation-progress')).toBe(false);
    expect(notice()).toBe('Translated automatically by your browser');
  });

  it('draws its notice in the player’s caption layer, and takes it away with itself', async () => {
    const { player, element, engine, source, notice } = mount();
    const fake = engine([EN]);
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => notice()).toBe('Translated automatically by your browser');
    expect(player.captions.list).toEqual([
      { text: 'Translated automatically by your browser', notice: true },
    ]);
    const layer = player.shadowRoot?.querySelector('[part~="captions"]');
    expect(layer?.textContent).toContain('Translated automatically by your browser');
    // The element has no box of its own.
    expect(element.shadowRoot).toBeNull();
    expect(element.hidden).toBe(true);
    element.remove();
    expect(player.captions.list).toEqual([]);
  });

  it('says why a translation could not start, and turns itself off', async () => {
    ctx.fail = 'NetworkError';
    const { player, element, engine, source, notice } = mount();
    const fake = engine([EN]);
    const cue = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => notice()).toBe('The translation could not be downloaded');
    expect(player.getAttribute('subtitle-translation')).toBe('off');
    expect(cue.text).toBe('The ferry leaves.');
    // The page names the notice.
    ctx.fail = 'NotSupportedError';
    element.setAttribute('label-language', 'No hi ha traducció');
    player.setAttribute('subtitle-translation', 'es');
    await expect.poll(() => notice()).toBe('No hi ha traducció');
  });

  it('leaves a cue the translator refuses with its own words, and goes on', async () => {
    ctx.refused = 'A line too long.';
    const { player, engine, source } = mount();
    const fake = engine([EN]);
    const refused = fake.cue('subs:en', 1, 4, 'A line too long.');
    const next = fake.cue('subs:en', 5, 8, 'The ferry leaves.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => next.text).toBe('[de] The ferry leaves.');
    expect(refused.text).toBe('A line too long.');
  });

  it('keeps the language through a new source, and translates its track once it shows', async () => {
    const { player, engine, source } = mount();
    const first = engine([EN]);
    await source(first);
    first.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => ctx.created).toEqual(['en>de']);
    // The next programme: no subtitle shows at first.
    first.retire();
    const second = engine([{ ...EN, id: 'next:en' }]);
    const cue = second.cue('next:en', 1, 4, 'A new programme.');
    await source(second);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(second.showing()).toBeNull();
    expect(player.hasAttribute('subtitle-translation')).toBe(false);
    second.show('next:en');
    await expect.poll(() => cue.text).toBe('[de] A new programme.');
    expect(player.getAttribute('subtitle-translation')).toBe('de');
    // The same pair: the translator made for the first source is used again.
    expect(ctx.created).toEqual(['en>de']);
  });

  it("leaves a new source's own subtitles in the language to the viewer", async () => {
    const { player, engine, source } = mount();
    const first = engine([EN]);
    await source(first);
    first.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => ctx.created).toEqual(['en>de']);
    first.retire();
    const second = engine([{ ...EN, id: 'next:en' }, DE]);
    await source(second);
    second.show('next:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    await new Promise((resolve) => setTimeout(resolve, 50));
    // A person wrote German subtitles for this source: German is not offered, and nothing is switched.
    expect(offered(player)).not.toContain('de');
    expect(player.getAttribute('subtitle-translation')).toBe('off');
    expect(second.showing()).toBe('next:en');
  });

  it("forgets the language after the viewer's own off", async () => {
    const { player, engine, source } = mount();
    const first = engine([EN]);
    await source(first);
    first.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => ctx.created).toEqual(['en>de']);
    player.setAttribute('subtitle-translation', 'off');
    await expect.poll(() => ctx.destroyed).toBe(1);
    first.retire();
    const second = engine([{ ...EN, id: 'next:en' }]);
    await source(second);
    second.show('next:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(player.getAttribute('subtitle-translation')).toBe('off');
  });

  it('translates the subtitles of a source the browser plays itself', async () => {
    const { player, source } = mount();
    const video = player.media;
    const track = video.addTextTrack('subtitles', 'English', 'en-US');
    const cue = new VTTCue(1, 4, 'The ferry leaves.');
    track.addCue(cue);
    track.mode = 'showing';
    await source(null);
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    expect(offered(player)).not.toContain('en');
    player.setAttribute('subtitle-translation', 'ja');
    await expect.poll(() => cue.text).toBe('[ja] The ferry leaves.');
    expect(ctx.created).toEqual(['en>ja']);
  });

  it('takes its offer and its words back when it leaves the player', async () => {
    const { player, element, engine, source } = mount();
    const fake = engine([EN]);
    const cue = fake.cue('subs:en', 1, 4, 'The ferry leaves.');
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => cue.text).toBe('[de] The ferry leaves.');
    element.remove();
    expect(cue.text).toBe('The ferry leaves.');
    expect(player.hasAttribute('subtitle-translation')).toBe(false);
    expect(player.hasAttribute('subtitle-translation-languages')).toBe(false);
    expect(player.hasAttribute('subtitle-translation-source')).toBe(false);
    expect(ctx.destroyed).toBe(1);
  });

  it('has no accessibility violations while a notice shows', async () => {
    const { player, engine, source, notice } = mount();
    const fake = engine([EN]);
    await source(fake);
    fake.show('subs:en');
    await expect.poll(() => player.getAttribute('subtitle-translation')).toBe('off');
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(() => notice()).toBe('Translated automatically by your browser');
    expect(await violations(player)).toEqual([]);
  });
});
