import { MatteboxPlayerElement } from '@mattebox/player';
import type { Handler } from '@mattebox/player-core';
import type { MbxPreferences } from '@mattebox/player-preferences';
import { preferences, preferencesOf } from '@mattebox/player-preferences';
import type { Mattebox } from 'mattebox';
import { afterEach, describe, expect, it } from 'vitest';

interface Listed {
  readonly id: string;
  readonly contentType: 'audio' | 'text';
  readonly lang: string;
  readonly characteristics?: readonly string[];
  readonly forced?: boolean;
}

const DESCRIBES = 'public.accessibility.describes-video';
const SDH = [
  'public.accessibility.transcribes-spoken-dialog',
  'public.accessibility.describes-music-and-sound',
];

/** An engine with tracks and renditions, whose selections fire `tracks:selected` as the engine's do. */
function engineWith(listed: readonly Listed[], heights: readonly number[] = []) {
  const listeners = new Map<string, Set<() => void>>();
  const emit = (name: string): void => {
    for (const fn of listeners.get(name) ?? []) fn();
  };
  const available = listed.map((track) => ({ renditions: [], ...track }));
  const renditions = heights.map((height) => ({
    id: `r${height}`,
    height,
    bitrate: height * 1000,
  }));
  const state = {
    audio: available.find((track) => track.contentType === 'audio')?.id ?? null,
    text: null as string | null,
    pinned: null as string | null,
  };
  const selected = (type: 'audio' | 'text') =>
    available.find((track) => track.id === state[type]) ?? null;
  const typed = (type: 'audio' | 'text') => ({
    available: available.filter((track) => track.contentType === type),
    get active() {
      return selected(type);
    },
    select(id: string) {
      state[type] = id;
      emit('tracks:selected');
    },
  });
  const fake = {
    on(name: string, fn: () => void) {
      const set = listeners.get(name) ?? new Set();
      listeners.set(name, set);
      set.add(fn);
      return () => {
        set.delete(fn);
      };
    },
    emit,
    quality: {
      renditions,
      selectable: renditions,
      get pinned() {
        return state.pinned;
      },
      pin(id: string) {
        state.pinned = id;
        emit('quality:pinned');
      },
      auto() {
        state.pinned = null;
        emit('quality:pinned');
      },
    },
    tracks: {
      all: available,
      video: { available: [], active: null },
      audio: typed('audio'),
      text: {
        ...typed('text'),
        get active() {
          return selected('text');
        },
        off() {
          state.text = null;
          emit('tracks:selected');
        },
      },
    },
  };
  return fake;
}

type FakeEngine = ReturnType<typeof engineWith>;

function handler(engine: FakeEngine): Handler {
  return {
    name: 'fake',
    canHandle: () => 'probably',
    handle: () =>
      Promise.resolve({
        handler: 'fake',
        engine: engine as unknown as Mattebox,
        dispose: () => Promise.resolve(),
      }),
  };
}

let keys = 0;

/** A key no other test used, so each test starts with an empty store. */
function freshKey(): string {
  keys += 1;
  return `mbx-test-${Date.now()}-${keys}`;
}

/** A player over `engine` with `<mbx-preferences>` inside, once the session is in. */
async function mount(
  engine: FakeEngine,
  attributes: Readonly<Record<string, string>> = {},
  player: Readonly<Record<string, string>> = {},
): Promise<MatteboxPlayerElement> {
  const element = new MatteboxPlayerElement({ handlers: [handler(engine)] });
  for (const [name, value] of Object.entries(player)) element.setAttribute(name, value);
  const prefs = document.createElement('mbx-preferences');
  for (const [name, value] of Object.entries(attributes)) prefs.setAttribute(name, value);
  element.append(prefs);
  element.setAttribute('src', 'https://cdn.test/vod.m3u8');
  document.body.append(element);
  await expect.poll(() => element.engine).not.toBeNull();
  return element;
}

/** The load the element sees: the video's own events, which the fake handler does not cause. */
function load(player: MatteboxPlayerElement): void {
  player.media.dispatchEvent(new Event('loadstart'));
  player.media.dispatchEvent(new Event('loadedmetadata'));
}

afterEach(() => {
  document.body.replaceChildren();
});

const tracks: Listed[] = [
  { id: 'a-fr', contentType: 'audio', lang: 'fr' },
  { id: 'a-de', contentType: 'audio', lang: 'de' },
  { id: 'a-de-ad', contentType: 'audio', lang: 'de', characteristics: [DESCRIBES] },
  { id: 'a-it-ad', contentType: 'audio', lang: 'it', characteristics: [DESCRIBES] },
  { id: 't-de', contentType: 'text', lang: 'de' },
  { id: 't-de-sdh', contentType: 'text', lang: 'de', characteristics: SDH },
  { id: 't-fr-forced', contentType: 'text', lang: 'fr', forced: true },
];

describe('<mbx-preferences>', () => {
  it('saves the tracks the viewer picks, and picks the same language and kind on the next load', async () => {
    const key = freshKey();
    const first = await mount(engineWith(tracks), { 'storage-key': key });
    const engine = first.engine as unknown as FakeEngine;
    engine.tracks.audio.select('a-de-ad');
    engine.tracks.text.select('t-de-sdh');
    const store = preferences({ key });
    expect(store.get('audio')).toEqual({ language: 'de', kind: 'description' });
    expect(store.get('subtitles')).toEqual({ language: 'de', kind: 'captions' });
    expect(JSON.parse(localStorage.getItem(key) as string).values.audio.kind).toBe('description');

    document.body.replaceChildren();
    const next = await mount(engineWith(tracks), { 'storage-key': key });
    expect(next.engine?.tracks.audio.active?.id).toBe('a-de-ad');
    expect(next.engine?.tracks.text.active?.id).toBe('t-de-sdh');
    localStorage.removeItem(key);
  });

  it('keeps an audio description over the language, and keeps the stored language too', async () => {
    const key = freshKey();
    preferences({ key }).set('audio', { language: 'en', kind: 'description' });
    const player = await mount(engineWith(tracks), { 'storage-key': key });
    expect(player.engine?.tracks.audio.active?.id).toBe('a-de-ad');
    // What the element put back itself is not the viewer's choice.
    expect(preferences({ key }).get('audio')).toEqual({ language: 'en', kind: 'description' });
    localStorage.removeItem(key);
  });

  it('saves subtitles off, puts them off, and leaves a forced track to the engine', async () => {
    const key = freshKey();
    const first = await mount(engineWith(tracks), { 'storage-key': key });
    const engine = first.engine as unknown as FakeEngine;
    engine.tracks.text.select('t-de');
    engine.tracks.text.off();
    // The forced-subtitles stage then selects a forced track on its own.
    engine.tracks.text.select('t-fr-forced');
    expect(preferences({ key }).get('subtitles')).toBeNull();

    document.body.replaceChildren();
    const fresh = engineWith(tracks);
    fresh.tracks.text.select('t-de');
    const next = await mount(fresh, { 'storage-key': key });
    expect(next.engine?.tracks.text.active).toBeNull();
    localStorage.removeItem(key);
  });

  it('saves live captions as a subtitle choice in their language, and their off as subtitles off', async () => {
    const key = freshKey();
    const player = await mount(engineWith(tracks), { 'storage-key': key });
    const engine = player.engine as unknown as FakeEngine;
    engine.tracks.text.select('t-de');
    // What the menu and a live captions package do: the subtitles off, live captions on in Italian.
    player.setAttribute('live-captions', 'on');
    engine.tracks.text.off();
    player.setAttribute('live-captions-language', 'it');
    await expect
      .poll(() => preferences({ key }).get('subtitles'))
      .toEqual({ language: 'it', kind: 'live' });
    // The viewer's off: the package takes the language away.
    player.setAttribute('live-captions', 'off');
    player.removeAttribute('live-captions-language');
    await expect.poll(() => preferences({ key }).get('subtitles')).toBeNull();
    localStorage.removeItem(key);
  });

  it('asks for live captions in the stored language when the source has no subtitles in it', async () => {
    const key = freshKey();
    preferences({ key }).set('subtitles', { language: 'it', kind: 'live' });
    const fresh = engineWith(tracks);
    fresh.tracks.text.select('t-de');
    const player = await mount(fresh, { 'storage-key': key });
    expect(player.getAttribute('live-captions-language')).toBe('it');
    expect(player.engine?.tracks.text.active).toBeNull();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(preferences({ key }).get('subtitles')).toEqual({ language: 'it', kind: 'live' });
    localStorage.removeItem(key);
  });

  it('shows the subtitles in the stored live captions language, and keeps the choice live', async () => {
    const key = freshKey();
    preferences({ key }).set('subtitles', { language: 'de', kind: 'live' });
    const player = await mount(engineWith(tracks), { 'storage-key': key });
    expect(player.engine?.tracks.text.active?.id).toBe('t-de');
    expect(player.hasAttribute('live-captions-language')).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(preferences({ key }).get('subtitles')).toEqual({ language: 'de', kind: 'live' });
    localStorage.removeItem(key);
  });

  it('keeps the volume and the mute, but not the mute of a page that autoplays', async () => {
    const key = freshKey();
    const first = await mount(engineWith(tracks), { 'storage-key': key });
    first.media.volume = 0.25;
    first.media.muted = true;
    await expect.poll(() => preferences({ key }).get('muted')).toBe(true);
    expect(preferences({ key }).get('volume')).toBe(0.25);
    first.media.muted = false;
    await expect.poll(() => preferences({ key }).get('muted')).toBe(false);

    document.body.replaceChildren();
    const autoplay = await mount(engineWith(tracks), { 'storage-key': key }, { muted: '' });
    expect(autoplay.media.volume).toBe(0.25);
    autoplay.media.muted = true;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(preferences({ key }).get('muted')).toBe(false);
    localStorage.removeItem(key);
  });

  it('keeps the rate the viewer sets, and not the reset of a load or a scan', async () => {
    const key = freshKey();
    const player = await mount(engineWith(tracks), { 'storage-key': key });
    load(player);
    player.media.playbackRate = 1.5;
    await expect.poll(() => preferences({ key }).get('rate')).toBe(1.5);

    // A scan moves the rate through the trick play namespace.
    const engine = player.engine as unknown as FakeEngine & { trick?: unknown };
    engine.trick = { rate: 8, scrubbing: false };
    player.media.playbackRate = 2;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(preferences({ key }).get('rate')).toBe(1.5);
    engine.trick = undefined;

    player.media.dispatchEvent(new Event('loadstart'));
    player.media.playbackRate = 1;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(preferences({ key }).get('rate')).toBe(1.5);
    player.media.dispatchEvent(new Event('loadedmetadata'));
    expect(player.media.playbackRate).toBe(1.5);
    localStorage.removeItem(key);
  });

  it('saves a pin that a script sets, and keeps the stored height over the nearest it put back', async () => {
    const key = freshKey();
    const engine = engineWith(tracks, [360, 720, 1080]);
    await mount(engine, { 'storage-key': key });
    engine.quality.pin('r1080');
    expect(preferences({ key }).get('quality')).toBe(1080);
    // The next stream has no 1080: 720 plays, and the viewer's 1080 stays stored.
    document.body.replaceChildren();
    const next = engineWith(tracks, [360, 720]);
    await mount(next, { 'storage-key': key });
    await expect.poll(() => next.quality.pinned).toBe('r720');
    expect(preferences({ key }).get('quality')).toBe(1080);
    next.quality.auto();
    expect(preferences({ key }).get('quality')).toBeNull();
    localStorage.removeItem(key);
  });

  it('keeps the pinned quality as a height, and pins the nearest under it', async () => {
    const key = freshKey();
    const first = await mount(engineWith(tracks, [360, 720, 1080]), { 'storage-key': key });
    first.engine?.quality.pin('r720');
    first.click();
    await expect.poll(() => preferences({ key }).get('quality')).toBe(720);

    document.body.replaceChildren();
    const next = await mount(engineWith(tracks, [480, 540, 1080]), { 'storage-key': key });
    expect(next.engine?.quality.pinned).toBe('r540');
    next.engine?.quality.auto();
    next.click();
    await expect.poll(() => preferences({ key }).get('quality')).toBeNull();
    localStorage.removeItem(key);
  });

  it('keeps the data saver, which is the level in the saver attribute of the player', async () => {
    const key = freshKey();
    const first = await mount(engineWith(tracks), { 'storage-key': key });
    expect(preferences({ key }).get('saver')).toBeUndefined();
    first.setAttribute('saver', 'strong');
    await expect.poll(() => preferences({ key }).get('saver')).toBe('strong');

    document.body.replaceChildren();
    const next = await mount(engineWith(tracks), { 'storage-key': key });
    expect(next.getAttribute('saver')).toBe('strong');
    next.removeAttribute('saver');
    await expect.poll(() => preferences({ key }).get('saver')).toBeNull();

    // Off is a choice too: it goes over what the page's markup says.
    document.body.replaceChildren();
    const last = await mount(engineWith(tracks), { 'storage-key': key }, { saver: 'balanced' });
    expect(last.hasAttribute('saver')).toBe(false);
    // Each level is saved as its word. A value that is no level is off: a number, another word.
    for (const level of ['balanced', 'strong', 'maximum']) {
      last.setAttribute('saver', level);
      await expect.poll(() => preferences({ key }).get('saver')).toBe(level);
    }
    last.setAttribute('saver', '360');
    await expect.poll(() => preferences({ key }).get('saver')).toBeNull();
    last.setAttribute('saver', 'maximum');
    await expect.poll(() => preferences({ key }).get('saver')).toBe('maximum');
    last.setAttribute('saver', 'low');
    await expect.poll(() => preferences({ key }).get('saver')).toBeNull();

    // Left alone, the attribute is the page's.
    document.body.replaceChildren();
    const left = await mount(
      engineWith(tracks),
      { 'storage-key': key, except: 'saver' },
      { saver: 'balanced' },
    );
    expect(left.getAttribute('saver')).toBe('balanced');
    localStorage.removeItem(key);
  });

  it('ignores a stored data saver that is no level, such as a height', async () => {
    const key = freshKey();
    // What a store holds when another build wrote a height under the key.
    localStorage.setItem(key, JSON.stringify({ version: 1, values: { saver: 480, rate: 1.5 } }));
    // The page's markup stays, as for a viewer who never chose.
    const first = await mount(engineWith(tracks), { 'storage-key': key }, { saver: 'balanced' });
    expect(first.getAttribute('saver')).toBe('balanced');
    document.body.replaceChildren();
    const next = await mount(engineWith(tracks), { 'storage-key': key });
    expect(next.hasAttribute('saver')).toBe(false);
    // The rest of the entry is read as before, and the viewer's next choice replaces the height.
    expect(preferences({ key }).get('rate')).toBe(1.5);
    expect(preferences({ key }).get('saver')).toBe(480);
    next.setAttribute('saver', 'maximum');
    await expect.poll(() => preferences({ key }).get('saver')).toBe('maximum');
    for (const value of ['strong ', 'Strong', '', { level: 'strong' }]) {
      document.body.replaceChildren();
      preferences({ key }).set('saver', value as never);
      const other = await mount(engineWith(tracks), { 'storage-key': key });
      expect(other.hasAttribute('saver')).toBe(false);
    }
    localStorage.removeItem(key);
  });

  it('keeps the level chosen on the Data saver page, and puts it back with its cap on each stream', async () => {
    const key = freshKey();
    /** A player with the quality menu in it, over an engine of `heights` that keeps its constraints. */
    const withMenu = async (
      heights = [360, 720, 1080],
      attributes: Record<string, string> = {},
    ) => {
      const engine = engineWith(tracks, heights);
      const constraints = new Map<string, { readonly maxBitrate?: number }>();
      Object.assign(engine.quality, {
        constraints,
        constrain: (source: string, constraint: { readonly maxBitrate?: number }) => {
          constraints.set(source, constraint);
        },
        release: (source: string) => {
          constraints.delete(source);
        },
      });
      const player = await mount(engine, { 'storage-key': key }, attributes);
      const menu = document.createElement('mbx-quality-menu');
      menu.setAttribute('saver', '');
      player.append(menu);
      const rows = () => [
        ...(menu.shadowRoot?.querySelectorAll<HTMLButtonElement>('[part~="popup"] button') ?? []),
      ];
      /** A row by its name: its own text, without its glyph, its marks, its note and its detail. */
      const item = (name: string) =>
        rows().find(
          (each) =>
            [...(each.querySelector(':scope > [part~="item-text"]') ?? each).childNodes]
              .filter((node) => node.nodeType === Node.TEXT_NODE)
              .map((node) => node.textContent)
              .join('') === name,
        );
      const state = () => item('Data saver')?.querySelector('[part~="item-detail"]')?.textContent;
      return { player, constraints, rows, item, state };
    };
    // The renditions have 360, 720 and 1080 kilobits per second.
    const first = await withMenu();
    first.item('720p')?.click();
    await expect.poll(() => preferences({ key }).get('quality')).toBe(720);
    first.item('Data saver')?.click();
    first.item('Maximum')?.click();
    await expect.poll(() => preferences({ key }).get('saver')).toBe('maximum');
    expect(first.constraints.get('mbx-data-saver')).toEqual({ maxBitrate: 500_000 });
    // A level is automatic: the pin goes.
    await expect.poll(() => preferences({ key }).get('quality')).toBeNull();

    // The next programme has other renditions, none at the cap: the level comes back, and holds the lowest.
    document.body.replaceChildren();
    const next = await withMenu([540, 720, 1080]);
    expect(next.player.getAttribute('saver')).toBe('maximum');
    expect(next.constraints.get('mbx-data-saver')).toEqual({ maxBitrate: 540_000 });
    expect(next.state()).toBe('Maximum');
    // A pin leaves the level stored, for the next Auto.
    next.item('1080p')?.click();
    await expect.poll(() => preferences({ key }).get('quality')).toBe(1080);
    expect(preferences({ key }).get('saver')).toBe('maximum');
    expect(next.constraints.size).toBe(0);
    next.player.engine?.quality.auto();
    next.player.click();
    await expect.poll(() => preferences({ key }).get('quality')).toBeNull();

    // A page that turned the level off: no cap, the row reads Off, and the stored level stays.
    document.body.replaceChildren();
    const without = await withMenu([360, 720, 1080], { 'saver-maximum': 'off' });
    expect(without.player.getAttribute('saver')).toBe('maximum');
    expect(without.constraints.size).toBe(0);
    expect(without.state()).toBe('Off');
    expect(preferences({ key }).get('saver')).toBe('maximum');
    // The viewer's next choice replaces it.
    without.item('Data saver')?.click();
    expect(without.item('Maximum')).toBeUndefined();
    without.item('Off')?.click();
    await expect.poll(() => preferences({ key }).get('saver')).toBeNull();

    document.body.replaceChildren();
    const last = await withMenu();
    expect(last.player.hasAttribute('saver')).toBe(false);
    expect(last.state()).toBe('Off');
    localStorage.removeItem(key);
  });

  it('keeps the subtitle look', async () => {
    const key = freshKey();
    const first = await mount(engineWith(tracks), { 'storage-key': key });
    first.setAttribute('subtitle-size', 'large');
    first.setAttribute('subtitle-background', 'solid');
    await expect
      .poll(() => preferences({ key }).get('subtitle-look'))
      .toEqual({ size: 'large', background: 'solid' });

    document.body.replaceChildren();
    const next = await mount(engineWith(tracks), { 'storage-key': key });
    expect(next.getAttribute('subtitle-size')).toBe('large');
    expect(next.getAttribute('subtitle-background')).toBe('solid');
    localStorage.removeItem(key);
  });

  it('keeps choices in memory without a key, and stores them once the key arrives', async () => {
    const before = localStorage.length;
    const player = await mount(engineWith(tracks));
    const prefs = player.querySelector('mbx-preferences') as MbxPreferences;
    expect(preferencesOf(player)).toBe(preferences());
    (player.engine as unknown as FakeEngine).tracks.audio.select('a-de');
    expect(localStorage.length).toBe(before);

    const key = freshKey();
    prefs.setAttribute('storage-key', key);
    expect(preferencesOf(player)).toBe(preferences({ key }));
    expect(JSON.parse(localStorage.getItem(key) as string).values.audio).toEqual({
      language: 'de',
      kind: 'main',
    });
    localStorage.removeItem(key);
  });

  it('leaves the keys of except alone', async () => {
    const key = freshKey();
    preferences({ key }).set('audio', { language: 'de', kind: 'main' });
    const player = await mount(engineWith(tracks), { 'storage-key': key, except: 'audio volume' });
    expect(player.engine?.tracks.audio.active?.id).toBe('a-fr');
    player.media.volume = 0.5;
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(preferences({ key }).get('volume')).toBeUndefined();
    localStorage.removeItem(key);
  });

  it('picks and saves the tracks of a native session, as Safari lists them', async () => {
    const key = freshKey();
    preferences({ key }).set('audio', { language: 'de', kind: 'description' });
    preferences({ key }).set('subtitles', { language: 'de', kind: 'captions' });
    const player = new MatteboxPlayerElement({ handlers: [] });
    const audio = Object.assign(new EventTarget(), {
      0: { kind: 'main', language: 'de', enabled: true },
      1: { kind: 'main-desc', language: 'de', enabled: false },
      length: 2,
    });
    Object.defineProperty(player.media, 'audioTracks', { value: audio });
    const plain = player.media.addTextTrack('subtitles', 'Deutsch', 'de');
    const captions = player.media.addTextTrack('captions', 'Deutsch (SDH)', 'de');
    const prefs = document.createElement('mbx-preferences');
    prefs.setAttribute('storage-key', key);
    player.append(prefs);
    document.body.append(player);
    load(player);
    expect([audio[0].enabled, audio[1].enabled]).toEqual([false, true]);
    expect([plain.mode, captions.mode]).toEqual(['disabled', 'showing']);

    captions.mode = 'disabled';
    plain.mode = 'showing';
    player.media.textTracks.dispatchEvent(new Event('change'));
    expect(preferences({ key }).get('subtitles')).toEqual({ language: 'de', kind: 'subtitles' });
    localStorage.removeItem(key);
  });
});
