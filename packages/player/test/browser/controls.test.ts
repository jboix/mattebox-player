/**
 * The controls over a deterministic video, see `fakeMedia` in helpers.ts:
 * what a control draws for a state, and what it writes for a click or a
 * key, with no engine and no media pipeline in the way. Where a control
 * reads a session, a handler hands the element a fake engine. The
 * browser's own pipeline is media.test.ts's.
 */
import type {
  MbxControlBar,
  MbxPlayButton,
  MbxSettingsMenu,
  MenuAddition,
  MenuChild,
  PlayerMessages,
} from '@mattebox/player';
import { MatteboxPlayerElement } from '@mattebox/player';
import ar from '@mattebox/player/locales/ar';
import ca from '@mattebox/player/locales/ca';
import de from '@mattebox/player/locales/de';
import es from '@mattebox/player/locales/es';
import fr from '@mattebox/player/locales/fr';
import hi from '@mattebox/player/locales/hi';
import italian from '@mattebox/player/locales/it';
import ja from '@mattebox/player/locales/ja';
import ko from '@mattebox/player/locales/ko';
import pt from '@mattebox/player/locales/pt';
import zh from '@mattebox/player/locales/zh';
import type { Handler } from '@mattebox/player-core';
import { nativeHandler } from '@mattebox/player-core';
import type { Mattebox } from 'mattebox';
import type { ChaptersApi } from 'mattebox/stages/chapters';
import type { ThumbnailsApi } from 'mattebox/stages/thumbnails';
import type { TrickApi } from 'mattebox/stages/trick-play';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import GUIDE from '../../../../docs/guide/03-the-element.md?raw';
import { icon } from '../../src/controls/icons.js';
import type { LiveApi, PdtApi } from '../../src/namespaces.js';
import { compose, fakeMedia, media, once, silence } from './helpers.js';

const IDLE_MS = 3000;

/** A source for a handler that never reads it: the element loads on any `src`. */
const SOURCE = 'https://cdn.test/source';

/** The element over `handlers`, its video made deterministic before any control can read it. */
function build(
  handlers: readonly Handler[],
  attributes: Readonly<Record<string, string>> = {},
): MatteboxPlayerElement {
  const player = new MatteboxPlayerElement({ handlers });
  fakeMedia(player.media);
  for (const [name, value] of Object.entries(attributes)) player.setAttribute(name, value);
  document.body.append(player);
  return player;
}

/** The element over the native handler alone: nothing here needs an engine. */
function mount(attributes: Readonly<Record<string, string>> = {}): MatteboxPlayerElement {
  return build([nativeHandler()], attributes);
}

/** One task, for anything queued on the connect. */
function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** The element under custom controls, with a composition of every control in. */
async function custom(
  attributes: Readonly<Record<string, string>> = {},
): Promise<MatteboxPlayerElement> {
  // The regular tier, whatever the test page's size: a test of another
  // tier asks for it.
  const player = mount({ controls: 'custom', layout: 'regular', ...attributes });
  player.append(...compose());
  // Wide enough for every control: at the test page's width the bar
  // collapses its buttons, which the tests of the narrow bar set up for
  // themselves.
  player.style.width = '800px';
  await settled();
  return player;
}

/** The element under custom controls with the metadata of a clip `seconds` long in. */
async function loaded(
  attributes: Readonly<Record<string, string>> = {},
  seconds = 10,
): Promise<MatteboxPlayerElement> {
  const player = await custom(attributes);
  await media(player.media).metadata(seconds);
  return player;
}

/** The element ready to play: muted, as a page that autoplays has it. */
function ready(seconds = 10): Promise<MatteboxPlayerElement> {
  return loaded({ muted: '' }, seconds);
}

function bar(player: MatteboxPlayerElement): MbxControlBar | null {
  return player.querySelector('mbx-control-bar');
}

function playButton(player: MatteboxPlayerElement): MbxPlayButton {
  const button = player.querySelector('mbx-play-button');
  if (button === null) throw new Error('no play button');
  return button;
}

/** The real button inside a control's shadow root. */
function inner(control: HTMLElement): HTMLButtonElement {
  const button = control.shadowRoot?.querySelector('button');
  if (button === null || button === undefined) throw new Error('no button inside');
  return button;
}

/** The glyph slot a button shows, by its state. */
function shown(control: HTMLElement): string {
  const slots = [...(control.shadowRoot?.querySelectorAll('slot[name^="icon-"]') ?? [])];
  return slots.find((slot) => !(slot as HTMLSlotElement).hidden)?.getAttribute('name') ?? '';
}

function idle(player: MatteboxPlayerElement): boolean {
  return bar(player)?.hasAttribute('idle') ?? false;
}

/** A key as the browser sends it: cancelable, so a control's preventDefault reaches the host's listener. */
function press(target: EventTarget, key: string): void {
  target.dispatchEvent(
    new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true }),
  );
}

function move(target: EventTarget): void {
  target.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, composed: true }));
}

afterEach(() => {
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('the controls attribute', () => {
  it('keeps native controls on the video and draws no bar by default', async () => {
    const player = mount();
    await settled();
    expect(player.media.hasAttribute('controls')).toBe(true);
    expect(bar(player)).toBeNull();
  });

  it('keeps native controls with controls="native"', async () => {
    const player = mount({ controls: 'native' });
    await settled();
    expect(player.media.hasAttribute('controls')).toBe(true);
    expect(bar(player)).toBeNull();
  });

  it('removes native controls and appends nothing with controls="custom"', async () => {
    const player = mount({ controls: 'custom' });
    expect(player.media.hasAttribute('controls')).toBe(false);
    await settled();
    // The composition is the page's: a player with nothing inside stays empty.
    expect(bar(player)).toBeNull();
    expect([...player.children].map((node) => node.localName)).toEqual(['video']);
  });

  it('slots a bar the page wrote into the stage, over the picture', async () => {
    const player = await custom();
    const root = bar(player);
    expect(root?.parentElement).toBe(player);
    expect(root?.assignedSlot?.parentElement?.getAttribute('part')).toBe('stage');
  });

  it('removes native controls and appends nothing with controls="none"', async () => {
    const player = mount({ controls: 'none' });
    await settled();
    expect(player.media.hasAttribute('controls')).toBe(false);
    expect([...player.children].map((node) => node.localName)).toEqual(['video']);
  });

  it('hides every child but the video with controls="none", and shows them again after', async () => {
    const player = await custom();
    // A page's own element inside the player hides the same way.
    const own = document.createElement('div');
    player.append(own);
    const shown = (node: Element | null): boolean =>
      node !== null && getComputedStyle(node).display !== 'none';
    expect(shown(bar(player))).toBe(true);
    player.setAttribute('controls', 'none');
    expect(shown(player.querySelector('video') as HTMLVideoElement)).toBe(true);
    for (const node of player.children) {
      if (node.localName !== 'video') expect(shown(node)).toBe(false);
    }
    // The children stay: the page keeps its composition and turns it off.
    expect(bar(player)?.isConnected).toBe(true);
    expect(own.isConnected).toBe(true);
    player.setAttribute('controls', 'custom');
    expect(shown(bar(player))).toBe(true);
    expect(shown(own)).toBe(true);
  });

  it('leaves a bar the page wrote alone, and appends nothing beside it', async () => {
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('controls', 'custom');
    const own = document.createElement('mbx-control-bar');
    player.append(own);
    document.body.append(player);
    await settled();
    expect(player.querySelectorAll('mbx-control-bar').length).toBe(1);
    expect(bar(player)).toBe(own);
    expect(own.querySelector('mbx-play-button')).toBeNull();
  });

  it('sees a bar appended in the same task as the connect', async () => {
    const player = mount({ controls: 'custom' });
    const own = document.createElement('mbx-control-bar');
    player.append(own);
    await settled();
    expect(player.querySelectorAll('mbx-control-bar').length).toBe(1);
    expect(bar(player)).toBe(own);
  });

  it('upgrades a whole tree from markup, the player first, with every control attached', async () => {
    const wrapper = document.createElement('div');
    wrapper.innerHTML =
      '<mattebox-player controls="custom"><mbx-control-bar><mbx-play-button></mbx-play-button></mbx-control-bar></mattebox-player>';
    document.body.append(wrapper);
    const player = wrapper.firstElementChild as MatteboxPlayerElement;
    await settled();
    expect(player.querySelectorAll('mbx-control-bar').length).toBe(1);
    expect(inner(playButton(player)).getAttribute('aria-label')).toBe('Play');
  });

  it('changes the mode without reloading the source', async () => {
    const player = mount({ src: silence(), muted: '' });
    let changes = 0;
    player.addEventListener('sourcechange', () => {
      changes += 1;
    });
    await once(player, 'sourcechange');
    const loaded = player.media.getAttribute('src');

    player.setAttribute('controls', 'custom');
    expect(player.media.hasAttribute('controls')).toBe(false);
    player.setAttribute('controls', 'none');
    expect(player.media.hasAttribute('controls')).toBe(false);
    player.removeAttribute('controls');
    expect(player.media.hasAttribute('controls')).toBe(true);

    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(changes).toBe(1);
    expect(player.media.getAttribute('src')).toBe(loaded);
  });
});

describe('a control and its player', () => {
  it('is inert outside a player, and attaches once inside one', async () => {
    const button = document.createElement('mbx-play-button');
    document.body.append(button);
    expect(inner(button).getAttribute('aria-label')).toBeNull();
    const player = await custom();
    bar(player)?.append(button);
    expect(inner(button).getAttribute('aria-label')).toBe('Play');
  });

  it('lets go of the video when it is removed', async () => {
    const player = await ready();
    const button = playButton(player);
    button.remove();
    await player.media.play();
    expect(inner(button).getAttribute('aria-label')).toBe('Play');
  });

  it('follows the player it is moved to', async () => {
    const first = await ready(10);
    const second = await custom();
    const button = playButton(first);
    await first.media.play();
    expect(inner(button).getAttribute('aria-label')).toBe('Pause');
    bar(second)?.append(button);
    expect(inner(button).getAttribute('aria-label')).toBe('Play');
    // The first video's events no longer reach it.
    first.media.pause();
    await first.media.play();
    expect(inner(button).getAttribute('aria-label')).toBe('Play');
  });

  it('finds its player through a shadow root in between', async () => {
    const player = await custom();
    const wrap = document.createElement('div');
    const shadow = wrap.attachShadow({ mode: 'open' });
    const button = document.createElement('mbx-play-button');
    shadow.append(button);
    bar(player)?.append(wrap);
    expect(inner(button).getAttribute('aria-label')).toBe('Play');
  });
});

describe('the state attributes on the player', () => {
  it('reflect paused, playing and ended', async () => {
    const player = await ready();
    expect(player.hasAttribute('paused')).toBe(true);
    expect(player.hasAttribute('playing')).toBe(false);
    await player.media.play();
    expect(player.hasAttribute('playing')).toBe(true);
    expect(player.hasAttribute('paused')).toBe(false);
    await media(player.media).end();
    expect(player.hasAttribute('ended')).toBe(true);
    expect(player.hasAttribute('paused')).toBe(true);
  });

  it('reflect the video unmuting, and drop the forwarded attribute with it', async () => {
    const player = await ready();
    expect(player.hasAttribute('muted')).toBe(true);
    player.media.muted = false;
    await once(player.media, 'volumechange');
    expect(player.hasAttribute('muted')).toBe(false);
    // Reflection never writes to the video: its own attribute is the page's.
    expect(player.media.hasAttribute('muted')).toBe(true);
    expect(player.media.muted).toBe(false);
  });

  it('still forward the attribute the page sets onto the video', async () => {
    const player = await loaded();
    expect(player.media.muted).toBe(false);
    player.setAttribute('muted', '');
    await once(player.media, 'volumechange');
    expect(player.media.muted).toBe(true);
    expect(player.media.hasAttribute('muted')).toBe(true);
  });

  it('still forward the attribute the page removes', async () => {
    const player = await ready();
    player.removeAttribute('muted');
    await once(player.media, 'volumechange');
    expect(player.media.muted).toBe(false);
    expect(player.hasAttribute('muted')).toBe(false);
  });

  it('are there under native controls too', async () => {
    const player = mount();
    await settled();
    expect(player.hasAttribute('paused')).toBe(true);
  });
});

describe('the position on the player', () => {
  const read = (player: MatteboxPlayerElement): string[] => [
    player.style.getPropertyValue('--mbx-progress'),
    player.style.getPropertyValue('--mbx-buffered'),
  ];

  it('is --mbx-progress and --mbx-buffered, from 0 to 1, for a rule of the page', async () => {
    const player = await custom({ muted: '' });
    // Before the duration is known.
    expect(read(player)).toEqual(['0', '0']);
    await media(player.media).metadata(10);
    expect(read(player)).toEqual(['0', '1']);
    // The buffer grows with no change of state: written within a second.
    await media(player.media).buffer(4);
    await expect.poll(() => read(player), { timeout: 3000 }).toEqual(['0', '0.4']);
    player.media.currentTime = 2.5;
    await once(player.media, 'seeked');
    expect(read(player)).toEqual(['0.25', '0.4']);
    // A child of the player reads them in CSS.
    const ring = document.createElement('div');
    ring.style.opacity = 'var(--mbx-progress)';
    player.append(ring);
    expect(getComputedStyle(ring).opacity).toBe('0.25');
    // Past the buffer, nothing is buffered ahead: never less than the position.
    player.media.currentTime = 6;
    await once(player.media, 'seeked');
    expect(read(player)).toEqual(['0.6', '0.6']);
    await media(player.media).buffer(10);
    await player.media.play();
    await media(player.media).end();
    expect(read(player)).toEqual(['1', '1']);
  });

  it('has three decimals, and is written once for the events of a second, when it changed', async () => {
    const player = await ready(3);
    // A seek is a change of state: written at once.
    player.media.currentTime = 1;
    await once(player.media, 'seeked');
    expect(read(player)).toEqual(['0.333', '1']);
    const write = vi.spyOn(player.style, 'setProperty');
    try {
      // The clock and the buffer move, as they do while the video plays.
      await media(player.media).buffer(1.5);
      tickClock(player);
      await media(player.media).buffer(2);
      tickClock(player);
      expect(write).not.toHaveBeenCalled();
      await expect.poll(() => read(player), { timeout: 3000 }).toEqual(['0.333', '0.667']);
      // The position did not move, and the buffer moved once.
      expect(write).toHaveBeenCalledTimes(1);
      // Nothing changed: the next second writes nothing.
      tickClock(player);
      await new Promise((resolve) => setTimeout(resolve, 1200));
      expect(write).toHaveBeenCalledTimes(1);
    } finally {
      write.mockRestore();
    }
  });

  it('is a place in the window of a live stream the seek bar offers to seek, and 1 on any other', async () => {
    // A 10 s window over a 2 s goal is five goals: worth a bar.
    const player = await session({ live: liveApi(8), bufferGoal: 2 });
    expect(player.hasAttribute('seekable')).toBe(true);
    player.media.currentTime = 5;
    await once(player.media, 'seeked');
    expect(read(player)).toEqual(['0.5', '1']);
    // No seek bar says the stream is seekable: it is at its end.
    control(player, 'mbx-seek-bar').remove();
    expect(read(player)).toEqual(['1', '1']);

    const short = await session({ live: liveApi(8), bufferGoal: 30 });
    expect(short.hasAttribute('seekable')).toBe(false);
    short.media.currentTime = 5;
    await once(short.media, 'seeked');
    expect(read(short)).toEqual(['1', '1']);
  });
});

describe('the play button', () => {
  it('plays and pauses, swapping the glyph and the name', async () => {
    const player = await ready(10);
    const button = inner(playButton(player));
    expect(button.getAttribute('aria-label')).toBe('Play');
    expect(shown(playButton(player))).toBe('icon-play');
    button.click();
    await once(player.media, 'play');
    expect(button.getAttribute('aria-label')).toBe('Pause');
    expect(shown(playButton(player))).toBe('icon-pause');
    button.click();
    await once(player.media, 'pause');
    expect(button.getAttribute('aria-label')).toBe('Play');
  });

  it('offers replay once the media has ended', async () => {
    const player = await ready();
    await player.media.play();
    await media(player.media).end();
    expect(inner(playButton(player)).getAttribute('aria-label')).toBe('Replay');
    expect(shown(playButton(player))).toBe('icon-replay');
  });

  it('takes its names from the label attributes, and follows a change', async () => {
    const player = await ready();
    const control = playButton(player);
    control.setAttribute('label-play', 'Reproduir');
    control.setAttribute('label-pause', 'Pausa');
    expect(inner(control).getAttribute('aria-label')).toBe('Reproduir');
    await player.media.play();
    expect(inner(control).getAttribute('aria-label')).toBe('Pausa');
    control.removeAttribute('label-pause');
    expect(inner(control).getAttribute('aria-label')).toBe('Pause');
  });

  it('takes a glyph the page slots in, and hides its own from the accessibility tree', async () => {
    const player = await custom();
    const control = playButton(player);
    const own = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    own.setAttribute('slot', 'icon-play');
    control.append(own);
    const slot = control.shadowRoot?.querySelector('slot[name="icon-play"]') as HTMLSlotElement;
    expect(slot.assignedElements()).toEqual([own]);
    for (const svg of control.shadowRoot?.querySelectorAll('svg') ?? []) {
      expect(svg.getAttribute('aria-hidden')).toBe('true');
      expect(svg.getAttribute('part')).toBe('icon');
    }
  });
});

describe('the rows of the bar', () => {
  it('puts a child with slot="seek" in the seek row and the rest in the buttons row, in order', async () => {
    const player = await custom();
    const root = bar(player) as MbxControlBar;
    const seek = document.createElement('div');
    seek.slot = 'seek';
    const spacer = document.createElement('mbx-spacer');
    const other = document.createElement('div');
    root.append(seek, spacer, other);
    const slots = root.shadowRoot?.querySelectorAll('slot') ?? [];
    const named = [...slots].find((slot) => slot.name === 'seek') as HTMLSlotElement;
    const rest = [...slots].find((slot) => slot.name === '') as HTMLSlotElement;
    expect(named.assignedElements().slice(-1)).toEqual([seek]);
    const buttons = rest.assignedElements();
    expect(buttons).toContain(playButton(player));
    expect(buttons.slice(-2)).toEqual([spacer, other]);
    expect(getComputedStyle(spacer).flexGrow).toBe('1');
  });
});

/** Two frames: a ResizeObserver reports after layout, and the bar collapses on the report. */
async function laidOut(): Promise<void> {
  await new Promise((resolve) => requestAnimationFrame(resolve));
  await new Promise((resolve) => requestAnimationFrame(resolve));
}

/** What the bar has collapsed, in DOM order, each by its priority attribute or its tag. */
function collapsed(player: MatteboxPlayerElement): string[] {
  return [...player.querySelectorAll('mbx-control-bar [collapsed]')].map(
    (node) => node.getAttribute('priority') ?? node.localName,
  );
}

describe('the bar when narrow', () => {
  /** The bar's children in the buttons row that have a box, the spacer aside since it takes what is left. */
  function shown(root: MbxControlBar): Element[] {
    return [...root.children].filter(
      (child) =>
        child.slot !== 'seek' &&
        child.localName !== 'mbx-spacer' &&
        child.getClientRects().length > 0,
    );
  }

  /** What the buttons need, with their gaps and the bar's padding: the width at which the row fits with no slack. */
  function need(root: MbxControlBar): number {
    const children = shown(root);
    const sum = children.reduce((total, child) => total + child.getBoundingClientRect().width, 0);
    return Math.ceil(sum + 8 * (children.length - 1) + 32);
  }

  /** The bar wide, with the volume group gone: its folded slider counts at its unfolded width. */
  async function wide(player: MatteboxPlayerElement): Promise<MbxControlBar> {
    const root = bar(player) as MbxControlBar;
    root.querySelector('mbx-volume')?.remove();
    player.style.width = '800px';
    await laidOut();
    return root;
  }

  it('collapses the buttons row by priority, the menus first, and never play or fullscreen', async () => {
    const player = await custom();
    player.style.width = '800px';
    await laidOut();
    expect(collapsed(player)).toEqual([]);
    // Room for a few buttons: the speed menu goes, the skips may.
    player.style.width = '300px';
    await expect.poll(() => collapsed(player)).toContain('mbx-speed-menu');
    expect(collapsed(player)).not.toContain('mbx-play-button');
    expect(collapsed(player)).not.toContain('mbx-fullscreen-button');
    // Room for two: the skips go too, and play and fullscreen still stay.
    player.style.width = '160px';
    await expect.poll(() => collapsed(player)).toContain('mbx-skip-button');
    expect(collapsed(player)).not.toContain('mbx-play-button');
    expect(collapsed(player)).not.toContain('mbx-fullscreen-button');
    // Wider again: everything comes back.
    player.style.width = '800px';
    await expect.poll(() => collapsed(player)).toEqual([]);
  });

  it('drops the scan buttons first, before the volume slider', async () => {
    const player = await session({ trick: trickApi() });
    const root = bar(player) as MbxControlBar;
    player.style.width = '800px';
    await laidOut();
    await expect.poll(() => collapsed(player)).toEqual([]);
    // A few pixels short of what the buttons need: the scans go, and only they.
    player.style.width = `${need(root) - 4}px`;
    await expect.poll(() => collapsed(player)).toEqual(['mbx-scan-button', 'mbx-scan-button']);
  });

  it('marks nothing that is not shown: a hidden menu takes no room', async () => {
    const player = await custom();
    // The quality menu hides on a native session, so it is never the one to go.
    player.style.width = '160px';
    await expect.poll(() => collapsed(player).length).toBeGreaterThan(0);
    expect(collapsed(player)).not.toContain('mbx-quality-menu');
  });

  it('takes a priority the page wrote, and hides the highest number first', async () => {
    const player = await custom();
    const root = await wide(player);
    const fullscreen = root.querySelector('mbx-fullscreen-button') as HTMLElement;
    fullscreen.setAttribute('priority', '9');
    // A few pixels short of what the buttons need: the highest number alone goes.
    player.style.width = `${need(root) - 4}px`;
    await expect.poll(() => collapsed(player)).toEqual(['9']);
    // The bar's mark is one attribute, hidden by one rule of the bar's.
    expect(getComputedStyle(fullscreen).display).toBe('none');
    // Zero pins a control whatever the width; the mark comes off with the attribute.
    fullscreen.setAttribute('priority', '0');
    await expect.poll(() => collapsed(player)).not.toContain('9');
    expect(fullscreen.hasAttribute('collapsed')).toBe(false);
  });

  it('keeps a little slack: a row that would fit flush collapses one', async () => {
    const player = await custom();
    const root = await wide(player);
    const width = need(root);
    player.style.width = `${width + 8}px`;
    await laidOut();
    expect(collapsed(player)).toEqual([]);
    player.style.width = `${width}px`;
    await expect.poll(() => collapsed(player).length).toBe(1);
  });

  it('counts the folded slider at its unfolded width, and folds it away first', async () => {
    const player = await custom();
    const root = bar(player) as MbxControlBar;
    const group = root.querySelector('mbx-volume') as HTMLElement;
    const slider = group.querySelector('mbx-volume-slider') as HTMLElement;
    player.style.width = '800px';
    await laidOut();
    expect(collapsed(player)).toEqual([]);
    // Room for the group folded and the slack, not for the slider unfolded.
    player.style.width = `${need(root) + 40}px`;
    await expect.poll(() => collapsed(player)).toEqual(['mbx-volume-slider']);
    expect(getComputedStyle(slider).display).toBe('none');
    expect(group.hasAttribute('collapsed')).toBe(false);
    player.style.width = '800px';
    await expect.poll(() => collapsed(player)).toEqual([]);
  });

  it('counts no room for a vertical slider, which opens over the row, and never folds it away', async () => {
    const player = await custom();
    const root = bar(player) as MbxControlBar;
    const slider = root.querySelector('mbx-volume-slider') as HTMLElement;
    slider.setAttribute('orientation', 'vertical');
    player.style.width = '800px';
    await laidOut();
    // The width at which a slider along the row is folded away.
    player.style.width = `${need(root) + 40}px`;
    await laidOut();
    expect(collapsed(player)).toEqual([]);
    player.style.width = '160px';
    await expect.poll(() => collapsed(player).length).toBeGreaterThan(0);
    expect(collapsed(player)).not.toContain('mbx-volume-slider');
  });

  it('knows no control of another package, and reads the priority it writes on itself', async () => {
    const player = await custom();
    const root = await wide(player);
    // The element is another package's; an unknown tag stands in, with a
    // box from a sheet of its own, as the real one has: an inline style
    // would beat the bar's hiding rule, a shadow rule does not.
    const diagnostics = document.createElement('mbx-diagnostics');
    diagnostics.attachShadow({ mode: 'open' }).innerHTML =
      '<style>:host { display: inline-flex; flex: none; width: 40px; height: 40px; }</style>';
    root.append(diagnostics);
    await laidOut();
    player.style.width = `${need(root) - 4}px`;
    // Without a priority it never goes: the bar has no default for its tag.
    await expect.poll(() => collapsed(player).length).toBeGreaterThan(0);
    expect(collapsed(player)).not.toContain('mbx-diagnostics');
    player.style.width = '1200px';
    await expect.poll(() => collapsed(player)).toEqual([]);
    diagnostics.setAttribute('priority', '4');
    player.style.width = `${need(root) - 4}px`;
    await expect.poll(() => collapsed(player)).toEqual(['4']);
  });

  it('counts a seek bar among the buttons at its minimum width, not at the width it grew to', async () => {
    const player = await custom();
    const root = bar(player) as MbxControlBar;
    const seek = control(player, 'mbx-seek-bar');
    // Out of the seek row: the seek bar takes what the buttons leave.
    seek.setAttribute('slot', '');
    player.style.width = '800px';
    await laidOut();
    // It fills the row at any width, and the row is not full for that.
    expect(collapsed(player)).toEqual([]);
    expect(seek.getBoundingClientRect().width).toBeGreaterThan(96);
    // Narrow: the buttons go, and the seek bar keeps its minimum.
    player.style.width = '300px';
    await expect.poll(() => collapsed(player)).toContain('mbx-speed-menu');
    expect(collapsed(player)).not.toContain('mbx-seek-bar');
    expect(seek.getBoundingClientRect().width).toBeGreaterThanOrEqual(96);
    const row = root.shadowRoot?.querySelector('[part~="buttons-row"]') as HTMLElement;
    expect(row.scrollWidth).toBeLessThanOrEqual(row.clientWidth);
    // A minimum the page wrote counts in its place.
    seek.style.minWidth = '200px';
    const before = collapsed(player).length;
    player.style.width = '301px';
    await expect.poll(() => collapsed(player).length).toBeGreaterThan(before);
  });

  /** A bar of groups, as a page writes pills: a `<div>` around the controls it holds. */
  async function grouped(): Promise<{
    player: MatteboxPlayerElement;
    root: MbxControlBar;
    groups: [HTMLElement, HTMLElement, HTMLElement];
  }> {
    const player = mount({ controls: 'custom', layout: 'regular' });
    const root = document.createElement('mbx-control-bar');
    // A box of its own, which stays when its controls go, from a rule of
    // the page that sets its display.
    const sheet = document.createElement('style');
    sheet.textContent = '.pill { display: flex; padding: 0 8px; }';
    document.body.append(sheet);
    const group = (...tags: string[]): HTMLElement => {
      const node = document.createElement('div');
      node.className = 'pill';
      node.append(...tags.map((tag) => document.createElement(tag)));
      return node;
    };
    const first = group('mbx-play-button');
    const second = group('mbx-mute-button');
    const third = group('mbx-speed-menu', 'mbx-skip-button', 'mbx-fullscreen-button');
    root.append(first, second, document.createElement('mbx-spacer'), third);
    player.append(root);
    player.style.width = '800px';
    await settled();
    await laidOut();
    return { player, root, groups: [first, second, third] };
  }

  it('collapses the controls inside a group by priority, and hides them', async () => {
    const { player, root, groups } = await grouped();
    expect(collapsed(player)).toEqual([]);
    const width = (): number =>
      groups.reduce((sum, node) => sum + node.getBoundingClientRect().width, 0);
    // The three groups, their gaps and the bar's padding, less a few pixels.
    player.style.width = `${Math.ceil(width() + 16 + 32) - 4}px`;
    // The speed menu is a 4, the skip a 2 and mute a 1.
    await expect.poll(() => collapsed(player)).toEqual(['mbx-speed-menu']);
    const speed = control(player, 'mbx-speed-menu');
    expect(getComputedStyle(speed).display).toBe('none');
    // The group is measured with what it still shows.
    expect(groups[2].hasAttribute('collapsed')).toBe(false);
    player.style.width = '800px';
    await expect.poll(() => collapsed(player)).toEqual([]);
    expect(getComputedStyle(speed).display).not.toBe('none');
    // The rule that hides it is in the bar's tree once, however often the bar reads a group.
    expect(root.isConnected).toBe(true);
    expect(document.querySelectorAll('style[data-mattebox-collapse]').length).toBe(1);
  });

  it('collapses a group with its last control, and never one that keeps a control', async () => {
    const { player, groups } = await grouped();
    // Beside mute, a control that hides itself with `hidden`: it keeps no group.
    const live = document.createElement('mbx-live-button');
    groups[1].append(live);
    await laidOut();
    expect(live.hidden).toBe(true);
    player.style.width = '150px';
    // Mute was all its group showed. Play and fullscreen never go, and their groups stay.
    await expect
      .poll(() => collapsed(player))
      .toEqual(['div', 'mbx-mute-button', 'mbx-speed-menu', 'mbx-skip-button']);
    expect(groups[1].hasAttribute('collapsed')).toBe(true);
    expect(getComputedStyle(groups[1]).display).toBe('none');
    expect(groups[0].hasAttribute('collapsed')).toBe(false);
    expect(groups[2].hasAttribute('collapsed')).toBe(false);
    player.style.width = '800px';
    await expect.poll(() => collapsed(player)).toEqual([]);
  });

  it('collapses a group whose controls all hide themselves, in a row that fits', async () => {
    const { player, root } = await grouped();
    // A pill around a control that hides itself, as the live button does on demand.
    const pill = document.createElement('div');
    pill.className = 'pill';
    const live = document.createElement('mbx-live-button');
    pill.append(live);
    root.append(pill);
    await laidOut();
    expect(live.hidden).toBe(true);
    // The row fits, and the pill has nothing to show.
    await expect.poll(() => collapsed(player)).toEqual(['div']);
    expect(getComputedStyle(pill).display).toBe('none');
    // The control shows again, and its group with it.
    live.hidden = false;
    await expect.poll(() => collapsed(player)).toEqual([]);
    expect(getComputedStyle(pill).display).not.toBe('none');
    // A group inside a group goes with it.
    const outer = document.createElement('div');
    outer.className = 'pill';
    root.append(outer);
    outer.append(pill);
    live.hidden = true;
    await expect.poll(() => collapsed(player)).toEqual(['div', 'div']);
  });

  it('keeps a group whose other control a rule of the page hides, since it may show again', async () => {
    const { player, groups } = await grouped();
    const other = document.createElement('mbx-play-button');
    other.style.display = 'none';
    groups[1].append(other);
    await laidOut();
    player.style.width = '150px';
    await expect.poll(() => collapsed(player)).toContain('mbx-mute-button');
    // The bar hears no rule of the page change, so it does not hide the group over it.
    expect(groups[1].hasAttribute('collapsed')).toBe(false);
    other.style.display = '';
    expect(other.getClientRects().length).toBeGreaterThan(0);
  });

  it('reads a control that comes into a group later, and a priority written inside one', async () => {
    const { player, groups } = await grouped();
    const width = groups.reduce((sum, node) => sum + node.getBoundingClientRect().width, 0);
    // Room for the three groups, their gaps, the bar's padding and the slack, and not for one more button.
    player.style.width = `${Math.ceil(width + 16 + 32) + 12}px`;
    await laidOut();
    expect(collapsed(player)).toEqual([]);
    const skip = document.createElement('mbx-skip-button');
    skip.setAttribute('priority', '9');
    groups[0].append(skip);
    // The highest number goes first, whatever group it sits in.
    await expect.poll(() => collapsed(player)).toEqual(['9']);
    skip.setAttribute('priority', '1');
    await expect.poll(() => collapsed(player)).toEqual(['mbx-speed-menu']);
    skip.remove();
    await expect.poll(() => collapsed(player)).toEqual([]);
  });

  it('lets go of the marks when the bar is removed', async () => {
    const player = await custom();
    player.style.width = '160px';
    await expect.poll(() => collapsed(player).length).toBeGreaterThan(0);
    const root = bar(player) as MbxControlBar;
    const children = [...root.querySelectorAll('*')];
    root.remove();
    expect(children.some((child) => child.hasAttribute('collapsed'))).toBe(false);
  });
});

describe('the box', () => {
  /** The video's box against the player's. */
  function boxes(player: MatteboxPlayerElement) {
    const outer = player.getBoundingClientRect();
    const inner = player.media.getBoundingClientRect();
    return {
      outer: { width: outer.width, height: outer.height },
      inner: { width: inner.width, height: inner.height, top: inner.top - outer.top },
    };
  }

  it('is black, and as tall as a 16:9 picture until the media says otherwise', async () => {
    const player = mount();
    player.style.width = '320px';
    expect(getComputedStyle(player).backgroundColor).toBe('rgb(0, 0, 0)');
    expect(boxes(player)).toEqual({
      outer: { width: 320, height: 180 },
      inner: { width: 320, height: 180, top: 0 },
    });
  });

  it('centres the picture in a taller box, and caps it in a shorter one', async () => {
    const player = mount();
    player.style.width = '320px';
    player.style.height = '400px';
    expect(boxes(player)).toEqual({
      outer: { width: 320, height: 400 },
      inner: { width: 320, height: 180, top: 110 },
    });
    player.style.height = '100px';
    const capped = boxes(player);
    expect(capped.inner.height).toBe(100);
    expect(capped.inner.width).toBe(320);
    expect(getComputedStyle(player.querySelector('video') as HTMLVideoElement).objectFit).toBe(
      'contain',
    );
  });

  it('keeps a row the page puts in flow under the picture, and centres both', async () => {
    const player = mount();
    player.style.width = '320px';
    player.style.height = '400px';
    // A block child the page puts in flow, such as the diagnostics panel under native controls.
    const row = document.createElement('div');
    row.style.height = '20px';
    player.append(row);
    const video = player.media.getBoundingClientRect();
    expect(row.getBoundingClientRect().top).toBe(video.bottom);
    expect(boxes(player).inner.top).toBe(100);
  });
});

describe('the bar while idle', () => {
  it('hides after idle-ms of stillness while playing, and wakes on pointer movement', async () => {
    const player = await ready();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    expect(idle(player)).toBe(false);

    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);
    expect(player.hasAttribute('idle')).toBe(true);

    move(player.querySelector('video') as HTMLVideoElement);
    expect(idle(player)).toBe(false);
    expect(player.hasAttribute('idle')).toBe(false);
  });

  it('takes the delay from its idle-ms attribute', async () => {
    const player = await ready();
    bar(player)?.setAttribute('idle-ms', '500');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    vi.advanceTimersByTime(500);
    expect(idle(player)).toBe(true);
  });

  it('fades by its own opacity, and its children keep theirs', async () => {
    const player = await ready();
    const root = bar(player) as MbxControlBar;
    const ground = root.shadowRoot?.querySelector('[part~="ground"]') as HTMLElement;
    // The ground draws nothing: the shade is the bar's own background.
    expect(getComputedStyle(ground).display).toBe('none');
    expect(getComputedStyle(root).backgroundImage).toContain('linear-gradient');
    root.toggleAttribute('idle', true);
    await expect.poll(() => getComputedStyle(root).opacity).toBe('0');
    expect(getComputedStyle(playButton(player)).opacity).toBe('1');
    expect(getComputedStyle(root).pointerEvents).toBe('none');
  });

  it('stays opaque under fade-children, and fades each child and the ground', async () => {
    const player = await ready();
    const root = bar(player) as MbxControlBar;
    root.toggleAttribute('fade-children', true);
    const ground = root.shadowRoot?.querySelector('[part~="ground"]') as HTMLElement;
    const seek = control(player, 'mbx-seek-bar');
    // The shade is the ground's, under the rows, and the bar draws none.
    expect(getComputedStyle(root).backgroundImage).toBe('none');
    expect(getComputedStyle(ground).backgroundImage).toContain('linear-gradient');
    expect(getComputedStyle(ground).opacity).toBe('1');
    const box = root.getBoundingClientRect();
    expect(ground.getBoundingClientRect().height).toBe(box.height);
    const at = playButton(player).getBoundingClientRect();
    expect(root.shadowRoot?.elementFromPoint(at.left + 2, at.top + 2)).not.toBe(ground);

    root.toggleAttribute('idle', true);
    // An ancestor that is not opaque would take the blur from a child's backdrop-filter.
    expect(getComputedStyle(root).opacity).toBe('1');
    await expect.poll(() => getComputedStyle(playButton(player)).opacity).toBe('0');
    await expect.poll(() => getComputedStyle(seek).opacity).toBe('0');
    await expect.poll(() => getComputedStyle(ground).opacity).toBe('0');
    expect(getComputedStyle(root).opacity).toBe('1');
    // A hidden bar takes no pointer, and neither do its controls, as without the attribute.
    expect(getComputedStyle(root).pointerEvents).toBe('none');
    expect(getComputedStyle(playButton(player)).pointerEvents).toBe('none');

    root.toggleAttribute('idle', false);
    await expect.poll(() => getComputedStyle(playButton(player)).opacity).toBe('1');
    await expect.poll(() => getComputedStyle(ground).opacity).toBe('1');
  });

  it('never hides while paused', async () => {
    const player = await custom();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    move(player.querySelector('video') as HTMLVideoElement);
    vi.advanceTimersByTime(IDLE_MS * 2);
    expect(idle(player)).toBe(false);
  });

  it('holds while keyboard focus is inside it, and lets go once a pointer takes over', async () => {
    const player = await ready();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    const play = inner(playButton(player));
    // A key, then focus inside: a keyboard user reading the bar.
    player.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true }));
    play.focus();
    vi.advanceTimersByTime(IDLE_MS * 2);
    expect(idle(player)).toBe(false);

    // A pointer press, with focus still on the button: a mouse user who clicked it.
    play.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);
  });

  it('is not held by the pointer leaving: the timer alone hides it', async () => {
    const player = await ready();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    move(player.querySelector('video') as HTMLVideoElement);
    player.dispatchEvent(new PointerEvent('pointerleave'));
    expect(idle(player)).toBe(false);
    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);
  });

  it('holds while a descendant carries open, and hides once it does not', async () => {
    const player = await ready();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    const popup = document.createElement('div');
    popup.setAttribute('open', '');
    bar(player)?.append(popup);
    vi.advanceTimersByTime(IDLE_MS * 2);
    expect(idle(player)).toBe(false);
    popup.removeAttribute('open');
    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);
  });

  it('stops listening once the bar is removed, and clears its state from the player', async () => {
    const player = await ready();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    vi.advanceTimersByTime(IDLE_MS);
    expect(player.hasAttribute('idle')).toBe(true);
    const root = bar(player) as MbxControlBar;
    root.remove();
    expect(player.hasAttribute('idle')).toBe(false);
    move(player.querySelector('video') as HTMLVideoElement);
    expect(root.hasAttribute('idle')).toBe(false);
  });
});

describe('the shortcuts', () => {
  it('gives the element a tabindex under custom controls, and takes it back', async () => {
    const player = mount();
    await settled();
    expect(player.hasAttribute('tabindex')).toBe(false);
    player.setAttribute('controls', 'custom');
    expect(player.getAttribute('tabindex')).toBe('0');
    player.setAttribute('controls', 'native');
    expect(player.hasAttribute('tabindex')).toBe(false);
    player.setAttribute('tabindex', '-1');
    player.setAttribute('controls', 'custom');
    expect(player.getAttribute('tabindex')).toBe('-1');
  });

  it('toggles play with k and Space, and unmutes with m, from anywhere inside', async () => {
    const player = await ready(10);
    press(player, 'k');
    await once(player.media, 'play');
    press(player.media, ' ');
    await once(player.media, 'pause');
    press(player, 'm');
    await once(player.media, 'volumechange');
    expect(player.media.muted).toBe(false);
  });

  it('mutes with m', async () => {
    const player = await loaded();
    press(player, 'm');
    await once(player.media, 'volumechange');
    expect(player.media.muted).toBe(true);
  });

  it('leaves Space to a focused button', async () => {
    const player = await ready();
    const button = inner(playButton(player));
    button.focus();
    press(button, ' ');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(player.media.paused).toBe(true);
  });

  it('seeks by the step with the arrows, from seek-step on the bar', async () => {
    const player = await ready(30);
    press(player, 'ArrowRight');
    expect(player.media.currentTime).toBe(5);
    bar(player)?.setAttribute('seek-step', '10');
    press(player, 'ArrowRight');
    expect(player.media.currentTime).toBe(15);
    press(player, 'ArrowLeft');
    expect(player.media.currentTime).toBe(5);
  });

  it('asks through seekkey before a seeking key moves the playhead, and a taken one does not', async () => {
    const player = await ready(30);
    const asked: number[] = [];
    const take = (event: Event): void => {
      asked.push((event as CustomEvent<{ by: number }>).detail.by);
      event.preventDefault();
    };
    player.addEventListener('seekkey', take);
    press(player, 'ArrowRight');
    press(player, 'MediaRewind');
    expect(asked).toEqual([5, -5]);
    expect(player.media.currentTime).toBe(0);
    player.removeEventListener('seekkey', take);
    press(player, 'ArrowRight');
    expect(player.media.currentTime).toBe(5);
  });

  it('plays, pauses, stops and seeks with the media keys a remote sends', async () => {
    const player = await ready(30);
    press(player, 'MediaPlayPause');
    await once(player.media, 'play');
    press(player, 'MediaPause');
    await once(player.media, 'pause');
    press(player, 'MediaPlay');
    await once(player.media, 'play');
    // Stop pauses; the source stays.
    press(player, 'MediaStop');
    await once(player.media, 'pause');
    // The video may play a moment before the pause, as on WebKit.
    const paused = player.media.currentTime;
    press(player, 'MediaFastForward');
    expect(player.media.currentTime).toBeCloseTo(paused + 5, 3);
    press(player, 'MediaRewind');
    expect(player.media.currentTime).toBeCloseTo(paused, 3);
  });

  it('leaves a key another handler prevented, in the bar, the slider and the menu', async () => {
    const player = await ready(30);
    // A handler that decides first, as a spatial navigation does in the capture phase.
    const first = (event: Event): void => {
      event.preventDefault();
    };
    player.addEventListener('keydown', first, { capture: true });
    press(player, 'ArrowRight');
    expect(player.media.currentTime).toBe(0);
    const seek = knob(control(player, 'mbx-seek-bar'));
    press(seek, 'ArrowRight');
    expect(player.media.currentTime).toBe(0);
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    const focusedBefore = menu.shadowRoot?.activeElement;
    press(popup(menu), 'ArrowDown');
    expect(menu.shadowRoot?.activeElement).toBe(focusedBefore);
    player.removeEventListener('keydown', first, { capture: true });
  });

  it('ignores keys with a modifier, and keys pressed outside the element', async () => {
    const player = await ready();
    player.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true, bubbles: true }));
    press(document.body, 'k');
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(player.media.paused).toBe(true);
  });

  it('asks the player for fullscreen on f', async () => {
    const player = mount({ muted: '' });
    let asked = 0;
    player.requestFullscreen = () => {
      asked += 1;
      return Promise.resolve();
    };
    player.setAttribute('controls', 'custom');
    player.append(...compose());
    await settled();
    press(player, 'f');
    expect(asked).toBe(1);
  });

  it('toggles play on a click on the video, and not on a click on the bar', async () => {
    const player = await ready(10);
    (player.querySelector('video') as HTMLVideoElement).click();
    await once(player.media, 'play');
    (bar(player) as MbxControlBar).click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(player.media.paused).toBe(false);
    (player.querySelector('video') as HTMLVideoElement).click();
    await once(player.media, 'pause');
  });

  /** What a press at the middle of the player's width, `down` pixels under its top, lands on. */
  function under(player: MatteboxPlayerElement, down: number): Element {
    const box = player.getBoundingClientRect();
    const x = box.left + box.width / 2;
    const y = box.top + down;
    const outer = document.elementFromPoint(x, y);
    // The document names the player for anything in its shadow root.
    const node = outer === player ? player.shadowRoot?.elementFromPoint(x, y) : outer;
    if (node === null || node === undefined) throw new Error('nothing there');
    return node;
  }

  it('toggles play on a click beside the picture, in a box taller than it', async () => {
    const player = await ready(10);
    const video = player.querySelector('video') as HTMLVideoElement;
    // The picture is a strip in the middle, with the player's ground over and under it.
    player.style.height = '700px';
    expect(video.getBoundingClientRect().top - player.getBoundingClientRect().top).toBeGreaterThan(
      100,
    );
    const beside = under(player, 20);
    expect(beside).not.toBe(video);
    expect(beside.getAttribute('part')).toBe('stage');
    (beside as HTMLElement).click();
    await once(player.media, 'play');
    (beside as HTMLElement).click();
    await once(player.media, 'pause');
    // What the page placed there takes its own press.
    const own = document.createElement('div');
    own.style.cssText = 'position: absolute; top: 0; left: 0; right: 0; height: 60px';
    player.append(own);
    expect(under(player, 20)).toBe(own);
    own.click();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(player.media.paused).toBe(true);
  });

  it('closes an open menu or panel on a click beside the picture, and does not play or pause', async () => {
    const player = await ready(10);
    player.style.height = '700px';
    const beside = under(player, 20) as HTMLElement;
    const press = (): void => {
      beside.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
      beside.click();
    };
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    expect(menu.hasAttribute('open')).toBe(true);
    press();
    expect(menu.hasAttribute('open')).toBe(false);
    // As a transcript or a playlist is: a child of the player that carries `open`.
    const panel = document.createElement('test-open-panel');
    panel.setAttribute('open', '');
    player.append(panel);
    press();
    expect(panel.hasAttribute('open')).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(player.media.paused).toBe(true);
    // Nothing is open any more: the next click plays.
    press();
    await once(player.media, 'play');
  });

  /** A mouse on the video: the press, then the click the browser sends after it. */
  function clickPicture(player: MatteboxPlayerElement): void {
    const video = player.querySelector('video') as HTMLVideoElement;
    video.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    video.click();
  }

  it('closes an open menu on a click on the video, and does not play or pause', async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    expect(menu.hasAttribute('open')).toBe(true);
    clickPicture(player);
    expect(menu.hasAttribute('open')).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(player.media.paused).toBe(true);
    // Nothing is open any more: the next click plays.
    clickPicture(player);
    await once(player.media, 'play');
  });

  it('closes an open panel of the player on a click on the video, and does not play or pause', async () => {
    const player = await ready(10);
    // As a transcript or a playlist is: a child of the player that carries `open`.
    const panel = document.createElement('test-open-panel');
    panel.setAttribute('open', '');
    // A page's own node with the attribute is not a panel of the player.
    const details = document.createElement('details');
    details.open = true;
    player.append(panel, details);
    clickPicture(player);
    expect(panel.hasAttribute('open')).toBe(false);
    expect(details.open).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(player.media.paused).toBe(true);
    clickPicture(player);
    await once(player.media, 'play');
  });
});

describe('a tap on the picture', () => {
  /** A finger on the video: the press, then the click the browser sends after it. */
  function tap(player: MatteboxPlayerElement): void {
    const video = player.querySelector('video') as HTMLVideoElement;
    video.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerType: 'touch' }),
    );
    video.click();
  }

  it('shows a hidden bar, hides a shown one, and never plays or pauses', async () => {
    const player = await ready();
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);

    tap(player);
    expect(idle(player)).toBe(false);
    expect(player.media.paused).toBe(false);
    tap(player);
    expect(idle(player)).toBe(true);
    expect(player.hasAttribute('idle')).toBe(true);
    expect(player.media.paused).toBe(false);
  });

  it('hides the bar of a paused video too, and the next tap brings it back', async () => {
    const player = await ready();
    expect(idle(player)).toBe(false);
    tap(player);
    expect(idle(player)).toBe(true);
    expect(player.media.paused).toBe(true);
    tap(player);
    expect(idle(player)).toBe(false);
  });

  it('plays and pauses under tap-plays, as a click does', async () => {
    const player = await ready();
    bar(player)?.setAttribute('tap-plays', '');
    tap(player);
    await once(player.media, 'play');
    expect(idle(player)).toBe(false);
  });

  it('leaves a mouse click as it was: it plays and pauses', async () => {
    const player = await ready();
    const video = player.querySelector('video') as HTMLVideoElement;
    video.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerType: 'mouse' }),
    );
    video.click();
    await once(player.media, 'play');
  });

  /** A mouse on the video: the press, then the click the browser sends after it. */
  function click(player: MatteboxPlayerElement): void {
    const video = player.querySelector('video') as HTMLVideoElement;
    video.dispatchEvent(
      new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerType: 'mouse' }),
    );
    video.click();
  }

  it('shows and hides the bar on a mouse click under click-shows, and never plays or pauses', async () => {
    const player = await ready();
    bar(player)?.setAttribute('click-shows', '');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);

    click(player);
    expect(idle(player)).toBe(false);
    expect(player.media.paused).toBe(false);
    click(player);
    expect(idle(player)).toBe(true);
    expect(player.media.paused).toBe(false);
    // A tap keeps its own rule, with or without the attribute.
    tap(player);
    expect(idle(player)).toBe(false);
    tap(player);
    expect(idle(player)).toBe(true);
    expect(player.media.paused).toBe(false);
  });

  it('holds click-shows in the layouts it names, and plays and pauses in the others', async () => {
    const player = await ready();
    bar(player)?.setAttribute('click-shows', 'compact');
    player.setAttribute('layout', 'regular');
    await player.media.play();
    click(player);
    expect(player.media.paused).toBe(true);
    click(player);
    await once(player.media, 'play');

    player.setAttribute('layout', 'compact');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    click(player);
    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);
    click(player);
    expect(idle(player)).toBe(false);
    expect(player.media.paused).toBe(false);
    // More than one layout, in any order.
    bar(player)?.setAttribute('click-shows', 'wide  compact');
    click(player);
    expect(idle(player)).toBe(true);
    expect(player.media.paused).toBe(false);
  });

  it('plays and pauses on a click under click-shows during a cast, since the bar stays', async () => {
    const player = await ready();
    bar(player)?.setAttribute('click-shows', '');
    player.setAttribute('casting', 'test');
    click(player);
    await once(player.media, 'play');
    expect(idle(player)).toBe(false);
  });
});

describe('the subtitles and the bar', () => {
  it('puts the cue rules in the document once, one per look the attributes can take', async () => {
    await custom();
    const styles = document.head.querySelectorAll('style[data-mattebox-cue]');
    expect(styles.length).toBe(1);
    const text = styles[0]?.textContent ?? '';
    expect(text).toContain('mattebox-player[subtitle-size="large"] > video::cue');
    // The background goes on the cue and on the backdrop Chromium and WebKit paint, both.
    expect(text).toContain(
      'mattebox-player[subtitle-background="none"] > video::-webkit-media-text-track-display-backdrop',
    );
    expect(text).toContain('mattebox-player[subtitle-background="none"] > video::cue');
    // Dark, the default too, has a value of its own, lighter than Solid's black.
    expect(text).toMatch(
      /mattebox-player > video::cue \{\s*background-color: rgba\(0, 0, 0, 0\.6\);/,
    );
    // First in the head, so a page's own rule of the same weight wins.
    expect(document.head.firstElementChild).toBe(styles[0]);
    expect(text).not.toContain('@supports');
    // Percentages of the browser's own cue size, which follows the video's height.
    expect(text).toMatch(/subtitle-size="large"[^}]*font-size: 150%/);
    expect(text).not.toContain('var(');
    await custom();
    expect(document.head.querySelectorAll('style[data-mattebox-cue]').length).toBe(1);
  });
});

/** The first control of a tag inside the player. */
function control<K extends keyof HTMLElementTagNameMap>(
  player: MatteboxPlayerElement,
  tag: K,
): HTMLElementTagNameMap[K] {
  const node = player.querySelector(tag);
  if (node === null) throw new Error(`no ${tag}`);
  return node;
}

/** The path data of the glyph a slot falls back to. */
function fallbackGlyph(node: HTMLElement, slot: string): string {
  return node.shadowRoot?.querySelector(`slot[name="${slot}"] svg path`)?.getAttribute('d') ?? '';
}

describe('the default composition', () => {
  it('carries the screens and the bar with every button, in order', async () => {
    const player = await custom();
    expect([...player.children].map((node) => node.localName)).toEqual([
      'video',
      'mbx-title',
      'mbx-start-button',
      'mbx-marker-button',
      'mbx-error-screen',
      'mbx-spinner',
      'mbx-control-bar',
    ]);
    const root = bar(player) as MbxControlBar;
    expect([...root.children].map((node) => node.localName)).toEqual([
      'mbx-current-time',
      'mbx-seek-bar',
      'mbx-duration',
      'mbx-live-button',
      'mbx-scan-button',
      'mbx-skip-button',
      'mbx-play-button',
      'mbx-skip-button',
      'mbx-scan-button',
      'mbx-volume',
      'mbx-spacer',
      'mbx-speed-menu',
      'mbx-chapters-menu',
      'mbx-subtitles-menu',
      'mbx-audio-menu',
      'mbx-video-menu',
      'mbx-quality-menu',
      'mbx-airplay-button',
      'mbx-pip-button',
      'mbx-fullscreen-button',
    ]);
    expect(root.children[5]?.getAttribute('seconds')).toBe('-10');
    expect(root.children[7]?.getAttribute('seconds')).toBe('10');
  });

  it('names every button, and hides every glyph from the accessibility tree', async () => {
    const player = await custom();
    for (const node of player.querySelectorAll('*')) {
      const shadow = node.shadowRoot;
      if (shadow === null) continue;
      for (const button of shadow.querySelectorAll('button')) {
        expect(button.getAttribute('aria-label') ?? button.textContent).not.toBe('');
      }
      for (const svg of shadow.querySelectorAll('svg')) {
        expect(svg.getAttribute('aria-hidden')).toBe('true');
        expect(svg.getAttribute('part')).toBe('icon');
      }
    }
  });

  it("has the icon slots the guide's table of controls gives each element", () => {
    const rows = GUIDE.split('\n')
      .map((line) => line.split('|').map((cell) => cell.trim()))
      .filter((cells) => /^`mbx-[a-z-]+`$/.test(cells[1] ?? '') && cells.length === 7);
    // Every control of the table, from the bar to the title.
    expect(rows.length).toBeGreaterThan(25);
    const wrong: string[] = [];
    for (const cells of rows) {
      const tag = (cells[1] as string).slice(1, -1);
      const given = [...(cells[4] as string).matchAll(/`([a-z-]+)`/g)].map((match) => match[1]);
      const node = document.createElement(tag);
      const slots = [...(node.shadowRoot?.querySelectorAll('slot[name^="icon"]') ?? [])];
      const has = slots.map((slot) => slot.getAttribute('name'));
      if (given.sort().join() !== has.sort().join()) wrong.push(`${tag}: ${given} for ${has}`);
    }
    expect(wrong).toEqual([]);
  });
});

describe('the mute button', () => {
  it('mutes and unmutes, with the pressed state, the name and the glyph', async () => {
    const player = await custom();
    const mute = control(player, 'mbx-mute-button');
    const button = inner(mute);
    expect(button.getAttribute('aria-pressed')).toBe('false');
    expect(button.getAttribute('aria-label')).toBe('Mute');
    expect(shown(mute)).toBe('icon-high');

    button.click();
    await once(player.media, 'volumechange');
    expect(player.media.muted).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(button.getAttribute('aria-label')).toBe('Unmute');
    expect(shown(mute)).toBe('icon-mute');
    expect(player.hasAttribute('muted')).toBe(true);
  });

  it('draws the level in the glyph', async () => {
    const player = await custom();
    const mute = control(player, 'mbx-mute-button');
    player.media.volume = 0.3;
    await once(player.media, 'volumechange');
    expect(shown(mute)).toBe('icon-low');
    player.media.volume = 0;
    await once(player.media, 'volumechange');
    expect(shown(mute)).toBe('icon-mute');
    expect(inner(mute).getAttribute('aria-label')).toBe('Unmute');
  });

  it('brings the volume up when unmuting at zero', async () => {
    const player = await custom({ muted: '' });
    player.media.volume = 0;
    await once(player.media, 'volumechange');
    inner(control(player, 'mbx-mute-button')).click();
    await once(player.media, 'volumechange');
    expect(player.media.muted).toBe(false);
    expect(player.media.volume).toBe(1);
  });

  it('takes its names from the label attributes', async () => {
    const player = await custom();
    const mute = control(player, 'mbx-mute-button');
    mute.setAttribute('label-mute', 'Silenciar');
    expect(inner(mute).getAttribute('aria-label')).toBe('Silenciar');
  });
});

describe('the volume slider', () => {
  it('moves the volume with the keys and reads it back', async () => {
    const player = await custom();
    const volume = control(player, 'mbx-volume-slider');
    const knob = volume.shadowRoot?.querySelector('[role="slider"]') as HTMLElement;
    expect(knob.getAttribute('aria-label')).toBe('Volume');
    expect(knob.getAttribute('aria-valuenow')).toBe('1');

    press(knob, 'ArrowLeft');
    await once(player.media, 'volumechange');
    expect(player.media.volume).toBeCloseTo(0.95, 5);
    expect(knob.getAttribute('aria-valuenow')).toBe('0.95');
    expect(knob.getAttribute('aria-valuetext')).toBe('95%');

    press(knob, 'Home');
    await once(player.media, 'volumechange');
    expect(player.media.volume).toBe(0);
    press(knob, 'PageUp');
    await once(player.media, 'volumechange');
    expect(player.media.volume).toBeCloseTo(0.2, 5);

    volume.setAttribute('step', '0.5');
    press(knob, 'ArrowRight');
    await once(player.media, 'volumechange');
    expect(player.media.volume).toBeCloseTo(0.7, 5);
  });

  it('sets the volume where the pointer lands, unmutes, and carries dragging meanwhile', async () => {
    const player = await custom({ muted: '' });
    const volume = control(player, 'mbx-volume-slider');
    const knob = volume.shadowRoot?.querySelector('[role="slider"]') as HTMLElement;
    const rail = volume.shadowRoot?.querySelector('[part~="rail"]') as HTMLElement;
    // The slider unfolds from its group under the pointer or focus.
    inner(control(player, 'mbx-mute-button')).focus();
    await expect.poll(() => rail.getBoundingClientRect().width).toBeGreaterThan(40);
    const rect = rail.getBoundingClientRect();
    knob.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: rect.left + rect.width * 0.25,
        clientY: rect.top + rect.height / 2,
      }),
    );
    expect(volume.hasAttribute('dragging')).toBe(true);
    await once(player.media, 'volumechange');
    expect(player.media.volume).toBeCloseTo(0.25, 1);
    expect(player.media.muted).toBe(false);
    knob.dispatchEvent(new PointerEvent('pointerup', { bubbles: true, clientX: rect.left }));
    expect(volume.hasAttribute('dragging')).toBe(false);
  });

  it('shows zero while muted, and takes its name from the label attribute', async () => {
    const player = await custom({ muted: '' });
    const volume = control(player, 'mbx-volume-slider');
    const knob = volume.shadowRoot?.querySelector('[role="slider"]') as HTMLElement;
    expect(knob.getAttribute('aria-valuenow')).toBe('0');
    volume.setAttribute('label', 'Volum');
    expect(knob.getAttribute('aria-label')).toBe('Volum');
  });

  it('turns on its vertical axis with orientation: the pointer is read from the foot, and the fill rises from it', async () => {
    const player = await custom();
    const volume = control(player, 'mbx-volume-slider');
    volume.setAttribute('orientation', 'vertical');
    const knob = volume.shadowRoot?.querySelector('[role="slider"]') as HTMLElement;
    const part = (name: string) => inside(volume, name).getBoundingClientRect();
    expect(knob.getAttribute('aria-orientation')).toBe('vertical');
    inner(control(player, 'mbx-mute-button')).focus();
    await expect.poll(() => part('rail').width).toBeGreaterThan(20);
    const rail = part('rail');
    expect(rail.height).toBeGreaterThan(rail.width);
    const at = (fraction: number) => ({
      bubbles: true,
      button: 0,
      // Off the middle: the horizontal position says nothing.
      clientX: rail.left + 2,
      clientY: rail.bottom - rail.height * fraction,
    });
    knob.dispatchEvent(new PointerEvent('pointerdown', at(0.25)));
    await once(player.media, 'volumechange');
    expect(player.media.volume).toBeCloseTo(0.25, 2);
    knob.dispatchEvent(new PointerEvent('pointerup', at(0.75)));
    await once(player.media, 'volumechange');
    expect(player.media.volume).toBeCloseTo(0.75, 2);
    const fill = part('fill');
    expect(Math.round(fill.bottom)).toBe(Math.round(part('track').bottom));
    expect(fill.height).toBeCloseTo(rail.height * 0.75, 0);
    const thumb = part('thumb');
    expect(thumb.top + thumb.height / 2).toBeCloseTo(rail.bottom - rail.height * 0.75, 0);
    expect(thumb.left + thumb.width / 2).toBeCloseTo(rail.left + rail.width / 2, 0);

    // Back on the horizontal axis, nothing of the vertical one is left.
    volume.removeAttribute('orientation');
    expect(knob.hasAttribute('aria-orientation')).toBe(false);
    await expect.poll(() => part('rail').width).toBeGreaterThan(40);
    expect(part('fill').width).toBeCloseTo(part('rail').width * 0.75, 0);
    expect(Math.round(part('fill').height)).toBe(Math.round(part('track').height));
  });

  it('keeps the keys of a slider when vertical, and a right-to-left page flips nothing', async () => {
    document.documentElement.dir = 'rtl';
    try {
      const player = await custom();
      const volume = control(player, 'mbx-volume-slider');
      volume.setAttribute('orientation', 'vertical');
      const knob = volume.shadowRoot?.querySelector('[role="slider"]') as HTMLElement;
      const keyed = async (key: string): Promise<number> => {
        press(knob, key);
        await once(player.media, 'volumechange');
        return player.media.volume;
      };
      expect(await keyed('Home')).toBe(0);
      expect(await keyed('ArrowUp')).toBeCloseTo(0.05, 5);
      expect(await keyed('ArrowRight')).toBeCloseTo(0.1, 5);
      expect(await keyed('ArrowDown')).toBeCloseTo(0.05, 5);
      expect(await keyed('ArrowLeft')).toBe(0);
      expect(await keyed('PageUp')).toBeCloseTo(0.2, 5);
      expect(await keyed('End')).toBe(1);

      // The foot is still the quiet end.
      inner(control(player, 'mbx-mute-button')).focus();
      const rail = () => inside(volume, 'rail').getBoundingClientRect();
      await expect.poll(() => rail().width).toBeGreaterThan(20);
      knob.dispatchEvent(
        new PointerEvent('pointerdown', {
          bubbles: true,
          button: 0,
          clientX: rail().left,
          clientY: rail().bottom - rail().height * 0.25,
        }),
      );
      await once(player.media, 'volumechange');
      expect(player.media.volume).toBeCloseTo(0.25, 2);
    } finally {
      document.documentElement.removeAttribute('dir');
    }
  });
});

describe('the volume group', () => {
  it('fills itself with the mute button and the slider, and unfolds the slider on focus', async () => {
    const player = await custom();
    const group = control(player, 'mbx-volume');
    expect([...group.children].map((node) => node.localName)).toEqual([
      'mbx-mute-button',
      'mbx-volume-slider',
    ]);
    const slider = control(player, 'mbx-volume-slider');
    await expect.poll(() => slider.getBoundingClientRect().width).toBe(0);
    inner(control(player, 'mbx-mute-button')).focus();
    await expect.poll(() => slider.getBoundingClientRect().width).toBeGreaterThan(40);
    inner(control(player, 'mbx-mute-button')).blur();
    await expect.poll(() => slider.getBoundingClientRect().width).toBe(0);
  });

  it('stays folded after a click on the mute button, and unfolds again for the keyboard', async () => {
    const player = await custom();
    const mute = inner(control(player, 'mbx-mute-button'));
    const slider = control(player, 'mbx-volume-slider');
    // A click: the press, then the focus the browser gives the button.
    mute.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true }));
    mute.focus();
    mute.click();
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(slider.getBoundingClientRect().width).toBe(0);
    // A key with focus still inside: a keyboard user, and the slider is theirs to reach.
    mute.dispatchEvent(new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, composed: true }));
    await expect.poll(() => slider.getBoundingClientRect().width).toBeGreaterThan(40);
    mute.blur();
    await expect.poll(() => slider.getBoundingClientRect().width).toBe(0);
  });

  it('leaves the parts a page wrote alone', async () => {
    const player = await custom();
    const group = document.createElement('mbx-volume');
    const own = document.createElement('mbx-volume-slider');
    own.setAttribute('label', 'Volum');
    group.append(own);
    bar(player)?.append(group);
    expect([...group.children]).toEqual([own]);
  });

  it('opens a vertical slider upward from its top edge, as wide as the group, and folds it to nothing', async () => {
    const player = await custom();
    const group = control(player, 'mbx-volume');
    const slider = control(player, 'mbx-volume-slider');
    const mute = inner(control(player, 'mbx-mute-button'));
    const tip = () => getComputedStyle(mute, '::after').display;
    expect(tip()).toBe('block');
    slider.setAttribute('orientation', 'vertical');
    await expect.poll(() => slider.getBoundingClientRect().width).toBe(0);
    mute.focus();
    await expect.poll(() => slider.getBoundingClientRect().width).toBeGreaterThan(20);
    const box = group.getBoundingClientRect();
    const up = slider.getBoundingClientRect();
    // No gap between the two: the pointer never leaves the group on its way up.
    expect(Math.round(up.bottom)).toBe(Math.round(box.top));
    expect([up.left, up.width].map(Math.round)).toEqual([box.left, box.width].map(Math.round));
    expect(up.height).toBeGreaterThan(up.width);
    // The slider takes no room in the row.
    expect(Math.round(box.width)).toBe(Math.round(mute.getBoundingClientRect().width));
    // The mute button's name would show where the slider opens.
    expect(group.hasAttribute('vertical')).toBe(true);
    expect(tip()).toBe('none');
    mute.blur();
    await expect.poll(() => slider.getBoundingClientRect().width).toBe(0);

    // Along the row again, with the tooltip back.
    slider.removeAttribute('orientation');
    mute.focus();
    await expect.poll(() => slider.getBoundingClientRect().width).toBeGreaterThan(40);
    expect(group.hasAttribute('vertical')).toBe(false);
    expect(tip()).toBe('block');
    expect(slider.style.maxHeight).toBe('');
  });

  it('keeps a vertical slider open while the pointer goes from the mute button up to it', async () => {
    const player = await custom();
    const group = control(player, 'mbx-volume');
    const slider = control(player, 'mbx-volume-slider');
    slider.setAttribute('orientation', 'vertical');
    const wide = () => slider.getBoundingClientRect().width;
    // Folded, nothing over the mute button takes the pointer.
    const box = group.getBoundingClientRect();
    expect(group.contains(document.elementFromPoint(box.left + box.width / 2, box.top - 20))).toBe(
      false,
    );
    await userEvent.hover(control(player, 'mbx-mute-button'));
    await expect.poll(wide).toBeGreaterThan(20);
    // The slider is the element just over the group's top edge.
    expect(document.elementFromPoint(box.left + box.width / 2, box.top - 1)).toBe(slider);
    await userEvent.hover(slider);
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(group.matches(':hover')).toBe(true);
    expect(wide()).toBeGreaterThan(20);
    expect(getComputedStyle(slider).opacity).toBe('1');
    await userEvent.hover(playButton(player));
    await expect.poll(wide).toBe(0);
  });

  it('lifts a vertical slider by --mbx-volume-gap, and keeps the pointer in the group across the gap', async () => {
    const player = await custom();
    const group = control(player, 'mbx-volume');
    const slider = control(player, 'mbx-volume-slider');
    slider.setAttribute('orientation', 'vertical');
    group.style.setProperty('--mbx-volume-gap', '12px');
    const wide = () => slider.getBoundingClientRect().width;
    const box = group.getBoundingClientRect();
    const middle = box.left + box.width / 2;
    // Folded, the gap takes no pointer: a press there falls on what is under it.
    expect(group.contains(document.elementFromPoint(middle, box.top - 6))).toBe(false);
    await userEvent.hover(control(player, 'mbx-mute-button'));
    await expect.poll(wide).toBeGreaterThan(20);
    expect(Math.round(slider.getBoundingClientRect().bottom)).toBe(Math.round(box.top - 12));
    // The gap is the group's, so the slider stays out while the pointer crosses it.
    expect(document.elementFromPoint(middle, box.top - 6)).toBe(group);
    await userEvent.hover(group, { position: { x: box.width / 2, y: -6 } });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(group.matches(':hover')).toBe(true);
    expect(wide()).toBeGreaterThan(20);
    await userEvent.hover(slider);
    expect(wide()).toBeGreaterThan(20);
    await userEvent.hover(playButton(player));
    await expect.poll(wide).toBe(0);
  });

  it('counts the gap in the room a vertical slider has under the top of a short player', async () => {
    const player = await custom();
    const group = control(player, 'mbx-volume');
    const slider = control(player, 'mbx-volume-slider');
    slider.setAttribute('orientation', 'vertical');
    group.style.setProperty('--mbx-volume-gap', '20px');
    player.style.height = '120px';
    await laidOut();
    inner(control(player, 'mbx-mute-button')).focus();
    await expect.poll(() => slider.getBoundingClientRect().width).toBeGreaterThan(20);
    const top = player.getBoundingClientRect().top;
    expect(slider.getBoundingClientRect().top).toBeGreaterThan(top);
    expect(Math.round(slider.getBoundingClientRect().bottom)).toBe(
      Math.round(group.getBoundingClientRect().top - 20),
    );
  });

  it('holds a vertical slider open from a finger on the group until a press outside it', async () => {
    const player = await custom();
    const group = control(player, 'mbx-volume');
    const slider = control(player, 'mbx-volume-slider');
    const mute = inner(control(player, 'mbx-mute-button'));
    const wide = () => slider.getBoundingClientRect().width;
    const touch = (target: EventTarget, pointerType = 'touch'): void => {
      target.dispatchEvent(
        new PointerEvent('pointerdown', { bubbles: true, composed: true, pointerType }),
      );
    };
    // Along the row a finger holds nothing: the slider folds as it always did.
    touch(mute);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(wide()).toBe(0);
    touch(document.body);

    slider.setAttribute('orientation', 'vertical');
    touch(mute);
    expect(group.hasAttribute('touch')).toBe(true);
    await expect.poll(wide).toBeGreaterThan(20);
    // A press on the slider itself is inside the group.
    touch(slider);
    expect(wide()).toBeGreaterThan(20);
    touch(document.body);
    expect(group.hasAttribute('touch')).toBe(false);
    await expect.poll(wide).toBe(0);
    // A mouse holds nothing either: its hover does.
    touch(mute, 'mouse');
    expect(group.hasAttribute('touch')).toBe(false);
  });

  it('keeps a vertical slider under the top of a short player', async () => {
    const player = await custom();
    const slider = control(player, 'mbx-volume-slider');
    slider.setAttribute('orientation', 'vertical');
    const mute = inner(control(player, 'mbx-mute-button'));
    mute.focus();
    await expect.poll(() => slider.getBoundingClientRect().width).toBeGreaterThan(20);
    expect(Math.round(slider.getBoundingClientRect().height)).toBe(96);
    mute.blur();
    player.style.height = '120px';
    await laidOut();
    mute.focus();
    await expect.poll(() => slider.getBoundingClientRect().height).toBeLessThan(96);
    expect(slider.getBoundingClientRect().height).toBeGreaterThan(30);
    expect(slider.getBoundingClientRect().top).toBeGreaterThan(player.getBoundingClientRect().top);
  });
});

describe('the skip buttons', () => {
  it('move the playhead by their seconds, back and forward', async () => {
    const player = await ready(30);
    const [back, forward] = [...player.querySelectorAll('mbx-skip-button')];
    expect(inner(back as HTMLElement).getAttribute('aria-label')).toBe('Back 10 seconds');
    expect(inner(forward as HTMLElement).getAttribute('aria-label')).toBe('Forward 10 seconds');
    inner(forward as HTMLElement).click();
    expect(player.media.currentTime).toBe(10);
    inner(forward as HTMLElement).click();
    expect(player.media.currentTime).toBe(20);
    inner(back as HTMLElement).click();
    expect(player.media.currentTime).toBe(10);
    // Never past the ends.
    inner(back as HTMLElement).click();
    inner(back as HTMLElement).click();
    expect(player.media.currentTime).toBe(0);
  });

  it('take the amount from the attribute, with a plain arrow for an amount the set has no glyph for', async () => {
    const player = await ready(30);
    const forward = player.querySelectorAll('mbx-skip-button')[1] as HTMLElement;
    expect(fallbackGlyph(forward, 'icon')).toBe(
      icon('seek-forward-10').firstElementChild?.getAttribute('d'),
    );
    forward.setAttribute('seconds', '30');
    expect(fallbackGlyph(forward, 'icon')).toBe(
      icon('seek-forward-30').firstElementChild?.getAttribute('d'),
    );
    expect(inner(forward).getAttribute('aria-label')).toBe('Forward 30 seconds');
    forward.setAttribute('seconds', '15');
    expect(fallbackGlyph(forward, 'icon')).toBe(
      icon('seek-forward-15').firstElementChild?.getAttribute('d'),
    );
    forward.setAttribute('seconds', '20');
    expect(fallbackGlyph(forward, 'icon')).toBe(
      icon('seek-forward').firstElementChild?.getAttribute('d'),
    );
    inner(forward).click();
    expect(player.media.currentTime).toBe(20);
  });

  it('fill the amount into a label the page wrote', async () => {
    const player = await custom();
    const back = control(player, 'mbx-skip-button');
    back.setAttribute('label', 'Enrere {seconds} segons');
    expect(inner(back).getAttribute('aria-label')).toBe('Enrere 10 segons');
  });
});

describe('the fullscreen button', () => {
  it('shows exactly when an API exists, and is named', async () => {
    const player = await custom();
    const button = control(player, 'mbx-fullscreen-button');
    const host: object = player;
    const video: object = player.media;
    const supported =
      'requestFullscreen' in host ||
      'webkitRequestFullscreen' in host ||
      'webkitEnterFullscreen' in video;
    expect(button.hidden).toBe(!supported);
    expect(inner(button).getAttribute('aria-label')).toBe('Enter fullscreen');
  });

  it('asks the player for fullscreen, and swaps its glyph and name with the state', async () => {
    const player = mount({ muted: '' });
    if (typeof player.requestFullscreen !== 'function') return;
    let inside = false;
    player.requestFullscreen = () => {
      inside = true;
      document.dispatchEvent(new Event('fullscreenchange'));
      return Promise.resolve();
    };
    const matches = player.matches.bind(player);
    player.matches = (selector: string) =>
      selector === ':fullscreen' ? inside : matches(selector);
    player.setAttribute('controls', 'custom');
    player.append(...compose());
    await settled();
    const button = control(player, 'mbx-fullscreen-button');
    inner(button).click();
    expect(inside).toBe(true);
    expect(inner(button).getAttribute('aria-label')).toBe('Exit fullscreen');
    expect(shown(button)).toBe('icon-exit');
    expect(player.hasAttribute('fullscreen')).toBe(true);
  });
});

describe('the picture-in-picture button', () => {
  it('shows exactly when an API exists, and swaps its glyph and name with the state', async () => {
    const player = await custom();
    const button = control(player, 'mbx-pip-button');
    const video: object = player.media;
    const supported =
      ('requestPictureInPicture' in video && document.pictureInPictureEnabled) ||
      'webkitSetPresentationMode' in video;
    expect(button.hidden).toBe(!supported);
    expect(inner(button).getAttribute('aria-label')).toBe('Picture in picture');
    if (!('requestPictureInPicture' in video) || !document.pictureInPictureEnabled) return;

    // The standard API, stubbed: the request resolves and the video says it is in.
    let inside = false;
    Object.defineProperty(document, 'pictureInPictureElement', {
      configurable: true,
      get: () => (inside ? player.querySelector('video') : null),
    });
    player.media.requestPictureInPicture = () => {
      inside = true;
      player.media.dispatchEvent(new Event('enterpictureinpicture'));
      return Promise.resolve({} as PictureInPictureWindow);
    };
    inner(button).click();
    expect(inner(button).getAttribute('aria-label')).toBe('Leave picture in picture');
    expect(shown(button)).toBe('icon-exit');
    expect(player.hasAttribute('pip')).toBe(true);
    delete (document as { pictureInPictureElement?: unknown }).pictureInPictureElement;
  });

  it('hides while the player has disablepictureinpicture, and shows again without it', async () => {
    const player = await custom();
    const button = control(player, 'mbx-pip-button');
    const video: object = player.media;
    const supported =
      ('requestPictureInPicture' in video && document.pictureInPictureEnabled) ||
      'webkitSetPresentationMode' in video;
    if (!supported) return;
    player.setAttribute('disablepictureinpicture', '');
    // The attribute reaches the button through a mutation observer, a microtask later.
    await Promise.resolve();
    expect(button.hidden).toBe(true);
    player.removeAttribute('disablepictureinpicture');
    await Promise.resolve();
    expect(button.hidden).toBe(false);
  });
});

describe('markers', () => {
  it('a skip button names the credits and skips to their end', async () => {
    const player = await loaded({}, 100);
    const button = control(player, 'mbx-marker-button');
    expect(button.hidden).toBe(true);
    player.markers.set([
      { start: 90, end: 100, kind: 'closing-credits' },
      { start: 0, end: 20, kind: 'opening-credits' },
      { start: 50, end: 60, kind: 'recap', label: 'recap' },
    ]);
    expect(player.markers.list.map((marker) => marker.start)).toEqual([0, 50, 90]);
    expect(button.hidden).toBe(false);
    expect(inner(button).textContent).toBe('Skip intro');
    inner(button).click();
    await expect.poll(() => button.hidden).toBe(true);
    expect(player.media.currentTime).toBe(20);
    player.media.currentTime = 55;
    await expect.poll(() => inner(button).textContent).toBe('Skip recap');
    player.media.currentTime = 95;
    await expect.poll(() => inner(button).textContent).toBe('Skip credits');
  });

  it("a skip button reads a label given by language in the player's language", async () => {
    const player = await loaded({}, 100);
    const button = control(player, 'mbx-marker-button');
    player.markers.set([
      { start: 0, end: 20, kind: 'recap', label: { en: 'recap', fr: 'résumé' } },
    ]);
    expect(inner(button).textContent).toBe('Skip recap');
    player.language = 'fr-CH';
    expect(inner(button).textContent).toBe('Skip résumé');
  });

  it('the skip button leaves the closing credits to an up next card, and keeps the others', async () => {
    const player = await loaded({}, 100);
    const button = control(player, 'mbx-marker-button');
    player.markers.set([
      { start: 0, end: 20, kind: 'opening-credits' },
      { start: 90, end: 100, kind: 'closing-credits' },
    ]);
    // A card that offers the next item marks the player while it shows.
    player.setAttribute('upnext', '');
    expect(button.hidden).toBe(false);
    player.media.currentTime = 95;
    await expect.poll(() => button.hidden).toBe(true);
    player.removeAttribute('upnext');
    await expect.poll(() => button.hidden).toBe(false);
  });

  it('the skip button stays in place when the bar hides, under the pointer', async () => {
    const player = await loaded({}, 100);
    const button = control(player, 'mbx-marker-button');
    player.markers.set([{ start: 0, end: 20, kind: 'opening-credits' }]);
    await expect.poll(() => button.hidden).toBe(false);
    // The button measures the bar after a resize: it settles before the bar hides.
    await new Promise((resolve) => setTimeout(resolve, 400));
    const before = button.getBoundingClientRect().top;
    player.setAttribute('idle', '');
    await new Promise((resolve) => setTimeout(resolve, 400));
    expect(button.getBoundingClientRect().top).toBe(before);
  });

  it('the skip button leaves when playback ends inside the credits', async () => {
    const player = await loaded({}, 100);
    const button = control(player, 'mbx-marker-button');
    // A content API can give credits that run past the media's last frame.
    player.markers.set([{ start: 90, end: 105, kind: 'closing-credits' }]);
    player.media.currentTime = 95;
    await expect.poll(() => button.hidden).toBe(false);
    await media(player.media).end();
    // The player's stylesheet hides it from the host's ended state.
    expect(getComputedStyle(button).display).toBe('none');
    player.media.currentTime = 95;
    await expect.poll(() => getComputedStyle(button).display).not.toBe('none');
  });

  it('playback moves past a blocked range, which the seek bar draws broken', async () => {
    const player = await loaded({}, 100);
    const blocked: unknown[] = [];
    player.addEventListener('blocked', (event) => blocked.push(event.detail));
    const range = { start: 30, end: 40, kind: 'blocked', label: 'Not available here' };
    player.markers.set([range]);
    expect(control(player, 'mbx-marker-button').hidden).toBe(true);
    player.media.currentTime = 35;
    await expect.poll(() => player.media.currentTime).toBeCloseTo(40.1);
    expect(blocked).toEqual([range]);
    const drawn = inside(control(player, 'mbx-seek-bar'), 'blocked-range');
    expect([drawn.style.left, drawn.style.width]).toEqual(['30%', '10%']);
    // The markers belong to the source.
    player.setAttribute('src', `${SOURCE}/next`);
    expect(player.markers.list).toEqual([]);
  });
});

describe('break marks', () => {
  it('the seek bar draws a tick at each break, a span where one replaces a part, faded once played', async () => {
    const player = await loaded({}, 100);
    const bar = control(player, 'mbx-seek-bar');
    player.breaks.set('ads', [{ start: 25 }, { start: 60, end: 70, played: true }]);
    player.breaks.set('other', [{ start: 50 }]);
    const marks = () => [
      ...(bar.shadowRoot?.querySelectorAll<HTMLElement>('[part~="break"]') ?? []),
    ];
    await expect.poll(() => marks().length).toBe(3);
    expect(marks().map((m) => [m.getAttribute('part'), m.style.left, m.style.width])).toEqual([
      ['break', '25%', ''],
      ['break', '50%', ''],
      ['break span played', '60%', '10%'],
    ]);
    // One owner's list leaves the other's.
    player.breaks.set('ads', []);
    await expect.poll(() => marks().length).toBe(1);
  });
});

describe('spots', () => {
  it('the seek bar draws a tick at each moment an add-on points at, and marks the current one', async () => {
    const player = await loaded({}, 100);
    const bar = control(player, 'mbx-seek-bar');
    const seen: number[] = [];
    player.addEventListener('spotschange', (event) => {
      seen.push(((event as CustomEvent).detail as readonly unknown[]).length);
    });
    player.spots.set('transcript', [{ time: 60, current: true }, { time: 20 }]);
    player.spots.set('other', [{ time: 40 }]);
    const ticks = () => [
      ...(bar.shadowRoot?.querySelectorAll<HTMLElement>('[part~="spot"]') ?? []),
    ];
    await expect.poll(() => ticks().length).toBe(3);
    expect(ticks().map((tick) => [tick.getAttribute('part'), tick.style.left])).toEqual([
      ['spot', '20%'],
      ['spot', '40%'],
      ['spot current', '60%'],
    ]);
    // A tick is taller than the track, so it is not inside it, where it would be cut.
    expect(ticks()[0]?.closest('[part~="track"]')).toBeNull();
    // One owner's list leaves the other's, and the page's markers are not touched.
    player.spots.set('transcript', []);
    await expect.poll(() => ticks().length).toBe(1);
    expect(player.markers.list).toEqual([]);
    // An owner that had none clears nothing: no event.
    player.spots.set('nobody', []);
    expect(seen).toEqual([2, 3, 1]);
  });
});

describe('the start button', () => {
  it('shows a large play while paused, and nothing while playing', async () => {
    const player = await ready(10);
    const start = control(player, 'mbx-start-button');
    expect(start.assignedSlot?.parentElement?.getAttribute('part')).toBe('stage');
    expect(start.hidden).toBe(false);
    expect(inner(start).getAttribute('aria-label')).toBe('Play');

    inner(start).click();
    await once(player.media, 'play');
    expect(start.hidden).toBe(true);
    player.media.pause();
    await once(player.media, 'pause');
    expect(start.hidden).toBe(false);
  });

  it('offers a replay once the media has ended', async () => {
    const player = await ready();
    const start = control(player, 'mbx-start-button');
    await player.media.play();
    await media(player.media).end();
    expect(start.hidden).toBe(false);
    expect(inner(start).getAttribute('aria-label')).toBe('Replay');
    expect(shown(start)).toBe('icon-replay');
  });

  it('takes its names from the label attributes', async () => {
    const player = await custom();
    const start = control(player, 'mbx-start-button');
    start.setAttribute('label-play', 'Reproduir');
    expect(inner(start).getAttribute('aria-label')).toBe('Reproduir');
  });

  it('draws its plate under the glyph, and none with --mbx-start-plate: none', async () => {
    const player = await ready();
    const button = inner(control(player, 'mbx-start-button'));
    const plate = (): CSSStyleDeclaration => getComputedStyle(button, '::before');
    expect(plate().display).toBe('block');
    expect(plate().backgroundColor).toBe('rgb(28, 28, 32)');
    player.style.setProperty('--mbx-start-plate', 'none');
    expect(plate().display).toBe('none');
  });
});

describe('the start button in a short box', () => {
  it('hides when it would sit over the bar, and shows again with the height', async () => {
    const player = await custom();
    const start = control(player, 'mbx-start-button');
    player.style.width = '400px';
    player.style.height = '400px';
    await laidOut();
    expect(start.hasAttribute('cramped')).toBe(false);
    expect(getComputedStyle(start).display).not.toBe('none');
    // 150px: the button's foot would be inside the bar's box.
    player.style.height = '150px';
    await expect.poll(() => start.hasAttribute('cramped')).toBe(true);
    expect(getComputedStyle(start).display).toBe('none');
    player.style.height = '400px';
    await expect.poll(() => start.hasAttribute('cramped')).toBe(false);
  });

  it("sits halfway between the player's middle and the middle over the bar's controls", async () => {
    const player = await custom();
    const start = control(player, 'mbx-start-button');
    player.style.width = '640px';
    player.style.height = '400px';
    await laidOut();
    const box = player.getBoundingClientRect();
    const bar = player.querySelector('mbx-control-bar') as HTMLElement;
    const controls =
      bar.getBoundingClientRect().top + Number.parseFloat(getComputedStyle(bar).paddingTop);
    await expect
      .poll(() => {
        const button = inner(start).getBoundingClientRect();
        return Math.round(button.top + button.height / 2);
      })
      .toBe(Math.round(box.top + (box.height + controls - box.top) / 4));
    // Without a bar the middle is the player's own.
    bar.remove();
    player.style.height = '402px';
    await expect
      .poll(() => {
        const button = inner(start).getBoundingClientRect();
        return Math.round(button.top + button.height / 2);
      })
      .toBe(Math.round(player.getBoundingClientRect().top + 201));
  });

  it('is not cramped without a bar to sit over', async () => {
    // Under `none` the element composes no bar, and a start button the page writes still attaches.
    const player = mount({ controls: 'none' });
    player.innerHTML = '<mbx-start-button></mbx-start-button>';
    player.style.width = '400px';
    player.style.height = '120px';
    await settled();
    await laidOut();
    expect(player.querySelector('mbx-start-button')?.hasAttribute('cramped')).toBe(false);
  });
});

describe('the error screen', () => {
  const failing = { src: 'https://cdn.test/a.m3u8', type: 'application/x-nonsense' };

  function text(screen: HTMLElement, part: string): string {
    return screen.shadowRoot?.querySelector(`[part~="${part}"]`)?.textContent ?? '';
  }

  it('shows a fatal error over the picture, not in the row under it, and clears on the next load', async () => {
    const player = await custom(failing);
    const screen = control(player, 'mbx-error-screen');
    await expect.poll(() => screen.hidden).toBe(false);
    expect(screen.assignedSlot?.parentElement?.getAttribute('part')).toBe('stage');
    expect(screen.getAttribute('role')).toBe('alert');
    expect(text(screen, 'code')).toBe('MANIFEST_UNSUPPORTED');
    expect(text(screen, 'category')).toBe('manifest');
    expect(text(screen, 'title')).toBe('Playback failed');
    expect(text(screen, 'retry')).toBe('Retry');
    expect(control(player, 'mbx-start-button').hidden).toBe(true);
    expect(player.error?.code).toBe('MANIFEST_UNSUPPORTED');
    // The row under the video is the native mode's, and stays quiet.
    expect(player.shadowRoot?.querySelector<HTMLElement>('[part~="error"]')?.hidden).toBe(true);

    let loads = 0;
    player.addEventListener('sourcechange', () => {
      loads += 1;
    });
    player.setAttribute('type', 'audio/wav');
    player.setAttribute('src', silence());
    await expect.poll(() => loads).toBe(1);
    expect(screen.hidden).toBe(true);
    expect(player.error).toBeNull();
    expect(control(player, 'mbx-start-button').hidden).toBe(false);
  });

  it('shows an error that came before it did', async () => {
    const player = mount({ controls: 'custom', ...failing });
    await expect.poll(() => player.error).not.toBeNull();
    const screen = document.createElement('mbx-error-screen');
    player.append(screen);
    expect(screen.hidden).toBe(false);
    expect(text(screen, 'code')).toBe('MANIFEST_UNSUPPORTED');
  });

  it('clears when a source that plays follows one that failed, and shows again for one that fails', async () => {
    const player = await custom(failing);
    const screen = control(player, 'mbx-error-screen');
    await expect.poll(() => screen.hidden).toBe(false);

    // The demo clears the source, sets what describes the next one, then sets it.
    let loads = 0;
    player.addEventListener('sourcechange', () => {
      loads += 1;
    });
    player.removeAttribute('src');
    player.setAttribute('type', 'audio/wav');
    player.setAttribute('src', silence());
    await expect.poll(() => loads).toBe(1);
    expect(screen.hidden).toBe(true);

    player.removeAttribute('src');
    player.setAttribute('type', 'application/x-nonsense');
    player.setAttribute('src', 'https://cdn.test/b.m3u8');
    await expect.poll(() => screen.hidden).toBe(false);
    expect(text(screen, 'code')).toBe('MANIFEST_UNSUPPORTED');
  });

  it('loads the source again from the retry, and takes its texts from the label attributes', async () => {
    const player = await custom(failing);
    const screen = control(player, 'mbx-error-screen');
    await expect.poll(() => screen.hidden).toBe(false);
    screen.setAttribute('label-title', 'Error de reproducció');
    screen.setAttribute('label-retry', 'Torna-ho a provar');
    expect(text(screen, 'title')).toBe('Error de reproducció');
    expect(text(screen, 'retry')).toBe('Torna-ho a provar');
    let errors = 0;
    player.addEventListener('error', () => {
      errors += 1;
    });
    const retry = screen.shadowRoot?.querySelector('[part~="retry"]');
    if (!(retry instanceof HTMLButtonElement)) throw new Error('no retry');
    retry.click();
    await expect.poll(() => errors).toBe(1);
    expect(screen.hidden).toBe(false);
  });

  it('loads <source> children and the sources property again from the retry', async () => {
    const player = await custom();
    const screen = control(player, 'mbx-error-screen');
    const child = document.createElement('source');
    child.setAttribute('src', failing.src);
    child.setAttribute('type', failing.type);
    player.append(child);
    await expect.poll(() => screen.hidden).toBe(false);
    const handlers: string[] = [];
    player.addEventListener('error', () => {
      handlers.push('error');
    });
    const retry = screen.shadowRoot?.querySelector('[part~="retry"]');
    if (!(retry instanceof HTMLButtonElement)) throw new Error('no retry');
    retry.click();
    await expect.poll(() => handlers.length).toBe(1);

    child.remove();
    player.sources = [{ url: failing.src, type: failing.type }];
    await expect.poll(() => handlers.length).toBe(2);
    retry.click();
    await expect.poll(() => handlers.length).toBe(3);
  });
});

/** A live namespace: the window is what the video reports seekable, zero to the duration. */
function liveApi(
  edge: number | null,
  atEdge = false,
): LiveApi & { seeks: number; atEdge: boolean } {
  const api = {
    edge,
    latency: null,
    atEdge,
    seeks: 0,
    seekToEdge(): void {
      api.seeks += 1;
    },
  };
  return api;
}

interface FakeParts {
  readonly live?: LiveApi;
  readonly pdt?: PdtApi;
  readonly thumbnails?: ThumbnailsApi;
  readonly chapters?: ChaptersApi;
  readonly trick?: TrickApi;
  /** The engine's events, by name, for a test to fire. */
  readonly events?: Map<string, Set<() => void>>;
  bufferGoal?: number;
}

/** The tracks of a content type the stream has none of. */
const NO_TRACKS = { available: [], active: null, select() {}, off() {} };

/** An engine of the namespaces the bar's controls read. */
function fakeEngine(parts: FakeParts): Mattebox {
  return {
    on: (name: string, fn: () => void) => {
      const set = parts.events?.get(name) ?? new Set<() => void>();
      set.add(fn);
      parts.events?.set(name, set);
      return () => set.delete(fn);
    },
    quality: { renditions: [], selectable: [], pinned: null, playing: null, auto() {}, pin() {} },
    tracks: { all: [], video: NO_TRACKS, audio: NO_TRACKS, text: NO_TRACKS },
    stats: { snapshot: () => ({ scheduling: { bufferGoal: parts.bufferGoal ?? 30 } }) },
    ...(parts.live === undefined ? {} : { live: parts.live }),
    ...(parts.pdt === undefined ? {} : { pdt: parts.pdt }),
    ...(parts.thumbnails === undefined ? {} : { thumbnails: parts.thumbnails }),
    ...(parts.chapters === undefined ? {} : { chapters: parts.chapters }),
    ...(parts.trick === undefined ? {} : { trick: parts.trick }),
  } as unknown as Mattebox;
}

/** A handler that claims the source and hands the element a fake engine, touching no video. */
function fakeHandler(engine: Mattebox): Handler {
  return {
    name: 'fake',
    canHandle: () => 'probably',
    handle: () => Promise.resolve({ handler: 'fake', engine, dispose: () => Promise.resolve() }),
  };
}

/** The element over `handlers` under custom controls, once the session is in. */
async function over(
  handlers: readonly Handler[],
  attributes: Readonly<Record<string, string>> = {},
): Promise<MatteboxPlayerElement> {
  const player = build(handlers, { controls: 'custom', src: SOURCE, ...attributes });
  player.append(...compose());
  await settled();
  await expect.poll(() => player.engine).not.toBeNull();
  return player;
}

/** The element over a fake engine session, with the metadata of a clip `seconds` long in. */
async function session(parts: FakeParts, seconds = 10): Promise<MatteboxPlayerElement> {
  const player = await over([fakeHandler(fakeEngine(parts))], { muted: '' });
  await media(player.media).metadata(seconds);
  return player;
}

/** Asks every reader of the row to look again, the way the clock does. */
function tickClock(player: MatteboxPlayerElement): void {
  player.media.dispatchEvent(new Event('timeupdate'));
}

function knob(node: HTMLElement): HTMLElement {
  return node.shadowRoot?.querySelector('[role="slider"]') as HTMLElement;
}

function inside(node: HTMLElement, part: string): HTMLElement {
  return node.shadowRoot?.querySelector(`[part~="${part}"]`) as HTMLElement;
}

describe('the seek row', () => {
  it('holds the times, the seek bar and the live button, in the seek row by default', async () => {
    const player = await custom();
    const root = bar(player) as MbxControlBar;
    const named = [...(root.shadowRoot?.querySelectorAll('slot') ?? [])].find(
      (slot) => slot.name === 'seek',
    ) as HTMLSlotElement;
    expect(named.assignedElements().map((node) => node.localName)).toEqual([
      'mbx-current-time',
      'mbx-seek-bar',
      'mbx-duration',
      'mbx-live-button',
    ]);
    // A page's own slot wins.
    const time = document.createElement('mbx-current-time');
    time.slot = '';
    root.append(time);
    expect(time.getAttribute('slot')).toBe('');
  });
});

describe('the times', () => {
  /** The readout alone: the shadow root holds the style too. */
  const text = (node: HTMLElement) =>
    [...(node.shadowRoot?.childNodes ?? [])]
      .filter((child) => child.nodeType === Node.TEXT_NODE)
      .map((child) => child.textContent ?? '')
      .join('')
      .trim();

  it('show the position and the duration once the metadata is in', async () => {
    const player = await ready(10);
    const current = control(player, 'mbx-current-time');
    const duration = control(player, 'mbx-duration');
    expect(text(current)).toBe('0:00');
    expect(text(duration)).toBe('0:10');
    expect(duration.hidden).toBe(false);
    player.media.currentTime = 3;
    await once(player.media, 'seeked');
    expect(text(current)).toBe('0:03');
  });

  it('show the time left alone on a compact player', async () => {
    const player = await ready(10);
    const current = control(player, 'mbx-current-time');
    const duration = control(player, 'mbx-duration');
    expect(current.hidden).toBe(false);
    expect(text(duration)).toBe('0:10');

    player.setAttribute('layout', 'compact');
    await expect.poll(() => current.hidden).toBe(true);
    expect(text(duration)).toBe('-0:10');
  });

  it('read the distance behind the edge on a live stream, the wall clock when pdt can say it, and no duration', async () => {
    const player = await session({ live: liveApi(8), bufferGoal: 2 });
    expect(control(player, 'mbx-duration').hidden).toBe(true);
    expect(text(control(player, 'mbx-current-time'))).toBe('-0:10');

    const clocked = await session({
      live: liveApi(8),
      bufferGoal: 2,
      pdt: {
        toWallClock: (t: number) => 1_700_000_000 + t,
        toPresentationTime: (wall: number) => wall - 1_700_000_000,
      },
    });
    const expected = new Date(1_700_000_000 * 1000).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    expect(text(control(clocked, 'mbx-current-time'))).toBe(expected);
  });

  it('show what is left, counting down, and hide it on a live stream', async () => {
    const player = await ready(10);
    const remaining = document.createElement('mbx-remaining-time');
    bar(player)?.append(remaining);
    await settled();
    expect(remaining.getAttribute('slot')).toBe('seek');
    expect(text(remaining)).toBe('-0:10');
    player.media.currentTime = 3;
    await once(player.media, 'seeked');
    expect(text(remaining)).toBe('-0:07');
    const live = await session({ live: liveApi(8), bufferGoal: 2 });
    const gone = document.createElement('mbx-remaining-time');
    bar(live)?.append(gone);
    await settled();
    expect(gone.hidden).toBe(true);
  });

  it('hide the position while the stream is live and not seekable', async () => {
    // Ten seconds over a 30 s goal: a third of one goal, nowhere to go.
    const player = await session({ live: liveApi(8), bufferGoal: 30 });
    await expect.poll(() => player.hasAttribute('seekable')).toBe(false);
    expect(control(player, 'mbx-current-time').hidden).toBe(true);
  });
});

describe('the seek bar', () => {
  it('maps the duration once the metadata is in, and reads the position', async () => {
    const player = await ready(10);
    const seek = knob(control(player, 'mbx-seek-bar'));
    expect(seek.getAttribute('aria-label')).toBe('Seek');
    expect(seek.getAttribute('aria-valuemin')).toBe('0');
    expect(seek.getAttribute('aria-valuemax')).toBe('10');
    expect(seek.getAttribute('aria-valuenow')).toBe('0');
    expect(seek.getAttribute('aria-valuetext')).toBe('0:00 of 0:10');
    expect(player.hasAttribute('seekable')).toBe(true);
    expect(player.hasAttribute('live')).toBe(false);
  });

  it('seeks with the keys, by step and page from the attributes', async () => {
    const player = await ready(30);
    const element = control(player, 'mbx-seek-bar');
    const seek = knob(element);
    press(seek, 'ArrowRight');
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(5, 1);
    press(seek, 'PageUp');
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(30, 1);
    press(seek, 'Home');
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(0, 1);
    element.setAttribute('step', '10');
    press(seek, 'ArrowRight');
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(10, 1);
  });

  it('seeks where the pointer lands, and the played layer follows the pointer meanwhile', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    const seek = knob(element);
    const rect = inside(element, 'rail').getBoundingClientRect();
    expect(rect.width).toBeGreaterThan(0);
    const y = rect.top + rect.height / 2;
    seek.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: rect.left + rect.width * 0.5,
        clientY: y,
      }),
    );
    expect(element.hasAttribute('dragging')).toBe(true);
    expect(inside(element, 'fill').style.width).toBe('50%');
    seek.dispatchEvent(
      new PointerEvent('pointerup', {
        bubbles: true,
        clientX: rect.left + rect.width * 0.8,
        clientY: y,
      }),
    );
    expect(element.hasAttribute('dragging')).toBe(false);
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(8, 0);
  });

  it('pauses a playing video while the pointer holds the thumb, and plays on the release', async () => {
    const player = await ready(10);
    await player.media.play();
    const element = control(player, 'mbx-seek-bar');
    pointer(element, 'pointerdown', 0.2);
    pointer(element, 'pointermove', 0.4);
    expect(player.media.paused).toBe(true);
    // The drag's pause is not the viewer's: the buttons show the state from before.
    expect(player.getAttribute('scrubbing')).toBe('playing');
    await expect.poll(() => control(player, 'mbx-start-button').hidden).toBe(true);
    await expect
      .poll(() => inner(control(player, 'mbx-play-button')).getAttribute('aria-label'))
      .toBe('Pause');
    pointer(element, 'pointerup', 0.6, 0);
    await expect.poll(() => player.media.paused).toBe(false);
    expect(player.hasAttribute('scrubbing')).toBe(false);
    expect(player.media.currentTime).toBeCloseTo(6, 0);
  });

  it('never shows the title or the start button for a seek while playing', async () => {
    const player = await ready(10);
    const title = document.createElement('mbx-title');
    title.setAttribute('heading', 'The rodents');
    player.append(title);
    await player.media.play();
    await expect.poll(() => title.hasAttribute('playing')).toBe(true);
    const start = control(player, 'mbx-start-button');
    const seen: string[] = [];
    const watch = new MutationObserver(() => {
      if (!title.hasAttribute('playing')) seen.push('title');
      if (!start.hidden) seen.push('start');
    });
    watch.observe(title, { attributes: true });
    watch.observe(start, { attributes: true });
    const element = control(player, 'mbx-seek-bar');
    const seeked = once(player.media, 'seeked');
    pointer(element, 'pointerdown', 0.2);
    pointer(element, 'pointerup', 0.2, 0);
    await seeked;
    expect(player.media.paused).toBe(false);
    await new Promise((resolve) => setTimeout(resolve, 50));
    watch.disconnect();
    expect(seen).toEqual([]);
  });

  it('keeps the start button for a seek while paused', async () => {
    const player = await ready(10);
    const start = control(player, 'mbx-start-button');
    expect(start.hidden).toBe(false);
    let hidden = false;
    const watch = new MutationObserver(() => {
      if (start.hidden) hidden = true;
    });
    watch.observe(start, { attributes: true });
    const element = control(player, 'mbx-seek-bar');
    const seeked = once(player.media, 'seeked');
    pointer(element, 'pointerdown', 0.5);
    expect(player.getAttribute('scrubbing')).toBe('paused');
    pointer(element, 'pointerup', 0.5, 0);
    await seeked;
    await new Promise((resolve) => setTimeout(resolve, 50));
    watch.disconnect();
    expect(hidden).toBe(false);
    expect(player.media.paused).toBe(true);
  });

  it('seeks once for a click, which writes on the press and again on the release', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    let seeks = 0;
    player.media.addEventListener('seeking', () => {
      seeks += 1;
    });
    pointer(element, 'pointerdown', 0.5);
    // The press writes in the next frame, and the release at the same place writes nothing.
    await once(player.media, 'seeked');
    pointer(element, 'pointerup', 0.5, 0);
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(seeks).toBe(1);
    expect(player.media.currentTime).toBeCloseTo(5, 0);
  });

  it('leaves a paused video paused after the drag', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    pointer(element, 'pointerdown', 0.2);
    pointer(element, 'pointerup', 0.6, 0);
    await once(player.media, 'seeked');
    expect(player.media.paused).toBe(true);
  });

  it('keeps a position that arrives while the seek the drag wrote is in flight', async () => {
    const player = await ready(10);
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    // The clock stands still, so the wait for the seek never runs out.
    vi.useFakeTimers({ toFake: ['performance'] });
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    expect(seeks.writes).toHaveLength(1);
    expect(seeks.writes[0]).toBeCloseTo(2, 3);
    pointer(element, 'pointermove', 0.4);
    await nextFrame();
    pointer(element, 'pointermove', 0.6);
    await nextFrame();
    await nextFrame();
    // A write here would restart the seek to 2 before it showed its picture.
    expect(seeks.writes).toHaveLength(1);
    // The thumb follows the pointer meanwhile.
    expect(inside(element, 'fill').style.width).toBe('60%');
  });

  it('writes the newest kept position when the seek ends', async () => {
    const player = await ready(10);
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    vi.useFakeTimers({ toFake: ['performance'] });
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    pointer(element, 'pointermove', 0.4);
    pointer(element, 'pointermove', 0.6);
    await nextFrame();
    expect(seeks.writes).toHaveLength(1);
    seeks.end();
    // Written in the `seeked` event, not a frame later. 4 was never written:
    // 6 replaced it while the seek to 2 was in flight.
    expect(seeks.writes).toHaveLength(2);
    expect(seeks.writes[1]).toBeCloseTo(6, 3);
    await nextFrame();
    expect(seeks.writes).toHaveLength(2);
  });

  it('writes nothing at the end of a seek when the pointer is back where the video is', async () => {
    const player = await ready(10);
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    vi.useFakeTimers({ toFake: ['performance'] });
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    pointer(element, 'pointermove', 0.4);
    await nextFrame();
    pointer(element, 'pointermove', 0.2);
    await nextFrame();
    seeks.end();
    await nextFrame();
    expect(seeks.writes).toHaveLength(1);
  });

  it('writes one position a frame while no seek is in flight', async () => {
    const player = await ready(10);
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    seeks.end();
    pointer(element, 'pointermove', 0.4);
    pointer(element, 'pointermove', 0.5);
    await nextFrame();
    expect(seeks.writes).toHaveLength(2);
    expect(seeks.writes[1]).toBeCloseTo(5, 3);
    seeks.end();
    pointer(element, 'pointermove', 0.7);
    await nextFrame();
    expect(seeks.writes).toHaveLength(3);
    expect(seeks.writes[2]).toBeCloseTo(7, 3);
  });

  it('writes the newest position once a seek has not ended for half a second', async () => {
    const player = await ready(10);
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    vi.useFakeTimers({ toFake: ['performance'] });
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    pointer(element, 'pointermove', 0.4);
    await nextFrame();
    vi.advanceTimersByTime(499);
    await nextFrame();
    expect(seeks.writes).toHaveLength(1);
    // The pointer rests: no new position arrives, and the kept one still goes out.
    vi.advanceTimersByTime(1);
    await nextFrame();
    expect(seeks.writes).toHaveLength(2);
    expect(seeks.writes[1]).toBeCloseTo(4, 3);
    // The wait starts again at that write.
    pointer(element, 'pointermove', 0.6);
    vi.advanceTimersByTime(499);
    await nextFrame();
    expect(seeks.writes).toHaveLength(2);
    vi.advanceTimersByTime(1);
    await nextFrame();
    expect(seeks.writes).toHaveLength(3);
    expect(seeks.writes[2]).toBeCloseTo(6, 3);
  });

  it('seeks to the released position whatever seek is in flight, and stays paused for the drag', async () => {
    const player = await ready(10);
    await player.media.play();
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    vi.useFakeTimers({ toFake: ['performance'] });
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    pointer(element, 'pointermove', 0.4);
    await nextFrame();
    // The pause is the drag's, as before: a kept position changes nothing of it.
    expect(player.media.paused).toBe(true);
    expect(player.getAttribute('scrubbing')).toBe('playing');
    pointer(element, 'pointerup', 0.6, 0);
    // Written at the release, while the seek to 2 is in flight.
    expect(seeks.writes).toHaveLength(2);
    expect(seeks.writes[1]).toBeCloseTo(6, 3);
    await expect.poll(() => player.media.paused).toBe(false);
    expect(player.hasAttribute('scrubbing')).toBe(false);
    // The position the drag kept is dropped: the seek ends and nothing follows it.
    seeks.end();
    await nextFrame();
    expect(seeks.writes).toHaveLength(2);
  });

  it('seeks at the release to a position the drag kept and never wrote', async () => {
    const player = await ready(10);
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    vi.useFakeTimers({ toFake: ['performance'] });
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    pointer(element, 'pointermove', 0.4);
    await nextFrame();
    pointer(element, 'pointerup', 0.4, 0);
    expect(seeks.writes).toHaveLength(2);
    expect(seeks.writes[1]).toBeCloseTo(4, 3);
  });

  it('lets the thumb go on a move with no button held, when the pointerup never reached it', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    const seek = knob(element);
    const rect = inside(element, 'rail').getBoundingClientRect();
    const y = rect.top + rect.height / 2;
    seek.dispatchEvent(
      new PointerEvent('pointerdown', {
        bubbles: true,
        button: 0,
        clientX: rect.left + rect.width * 0.2,
        clientY: y,
      }),
    );
    expect(element.hasAttribute('dragging')).toBe(true);
    // Held: the fill follows.
    seek.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        buttons: 1,
        clientX: rect.left + rect.width * 0.4,
        clientY: y,
      }),
    );
    expect(inside(element, 'fill').style.width).toBe('40%');
    // Released somewhere the slider never heard of: the next move says so.
    seek.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        buttons: 0,
        clientX: rect.left + rect.width * 0.6,
        clientY: y,
      }),
    );
    expect(element.hasAttribute('dragging')).toBe(false);
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(6, 0);
    // And a later move with nothing held moves nothing.
    seek.dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        buttons: 0,
        clientX: rect.left + rect.width * 0.9,
        clientY: y,
      }),
    );
    expect(player.media.currentTime).toBeCloseTo(6, 0);
  });

  it('draws the buffered ranges on the track', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    expect(inside(element, 'buffered-range').style.width).toBe('100%');
    await media(player.media).buffer(6);
    expect(inside(element, 'buffered-range').style.width).toBe('60%');
  });

  it('shows the hover time above the pointer', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    const rect = inside(element, 'rail').getBoundingClientRect();
    knob(element).dispatchEvent(
      new PointerEvent('pointermove', {
        bubbles: true,
        clientX: rect.left + rect.width * 0.25,
        clientY: rect.top + rect.height / 2,
      }),
    );
    expect(inside(element, 'hover').hidden).toBe(false);
    expect(inside(element, 'hover').style.left).toBe('25%');
    expect(inside(element, 'preview').hidden).toBe(false);
    expect(inside(element, 'preview-time').textContent).toBe('0:02');
    expect(inside(element, 'preview-image').hidden).toBe(true);
    knob(element).dispatchEvent(new PointerEvent('pointerleave'));
    expect(inside(element, 'hover').hidden).toBe(true);
    expect(inside(element, 'preview').hidden).toBe(true);
  });

  it('shows no live edge and no live button without a live session', async () => {
    const player = await ready(10);
    expect(inside(control(player, 'mbx-seek-bar'), 'edge').hidden).toBe(true);
    expect(control(player, 'mbx-live-button').hidden).toBe(true);
  });

  it('takes what a screen reader hears from the label attributes', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('label', 'Cerca');
    element.setAttribute('label-of', '{current} de {duration}');
    expect(knob(element).getAttribute('aria-label')).toBe('Cerca');
    expect(knob(element).getAttribute('aria-valuetext')).toBe('0:00 de 0:10');
  });

  /** A rule of the page, so a hit test finds the preview: it takes no pointer of its own. */
  function hittable(rules = ''): void {
    const style = document.createElement('style');
    style.textContent = `mbx-seek-bar::part(preview) { pointer-events: auto; } ${rules}`;
    document.body.append(style);
  }

  it('draws its preview over the buttons, where their row sits over the seek row', async () => {
    const player = await loaded();
    hittable('mbx-control-bar::part(buttons-row) { order: -1; }');
    const element = control(player, 'mbx-seek-bar');
    const play = inner(playButton(player)).getBoundingClientRect();
    const rail = inside(element, 'rail').getBoundingClientRect();
    const x = play.left + play.width / 2;
    hover(element, (x - rail.left) / rail.width);
    const tip = inside(element, 'preview').getBoundingClientRect();
    // A point in the preview and in the play button at once.
    const y = tip.top + tip.height / 2;
    expect(y).toBeGreaterThan(play.top);
    expect(y).toBeLessThan(play.bottom);
    expect(document.elementFromPoint(x, y)).toBe(element);
  });

  it('keeps its preview under an open menu', async () => {
    const player = await loaded();
    // Inside the viewport, where a hit test answers, and still with a popup.
    player.setAttribute('layout', 'regular');
    player.style.width = `${window.innerWidth - 20}px`;
    await laidOut();
    hittable();
    const element = control(player, 'mbx-seek-bar');
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const list = popup(menu).getBoundingClientRect();
    const rail = inside(element, 'rail').getBoundingClientRect();
    // The pointer at the popup's edge: the preview crosses it.
    hover(element, (list.left - rail.left) / rail.width);
    const tip = inside(element, 'preview').getBoundingClientRect();
    const from = Math.max(tip.left, list.left);
    const to = Math.min(tip.right, list.right);
    expect(to - from).toBeGreaterThan(4);
    const x = (from + to) / 2;
    const y = tip.top + tip.height / 2;
    expect(y).toBeGreaterThan(list.top);
    expect(y).toBeLessThan(list.bottom);
    expect(document.elementFromPoint(x, y)).toBe(menu);
  });
});

describe('the seek bar under key-mode="preview"', () => {
  async function aiming(
    seconds = 120,
  ): Promise<{ player: MatteboxPlayerElement; element: HTMLElement; seek: HTMLElement }> {
    const player = await ready(seconds);
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('key-mode', 'preview');
    const seek = knob(element);
    seek.focus();
    return { player, element, seek };
  }

  it('aims with the keys and shows the target in the preview, without seeking', async () => {
    const { player, element, seek } = await aiming();
    press(seek, 'ArrowRight');
    press(seek, 'ArrowRight');
    expect(player.media.currentTime).toBe(0);
    expect(seek.getAttribute('aria-valuenow')).toBe('10');
    expect(inside(element, 'preview').hidden).toBe(false);
    expect(inside(element, 'preview-time').textContent).toBe('0:10');
    // Enter seeks to the target at once.
    press(seek, 'Enter');
    expect(player.media.currentTime).toBe(10);
    expect(inside(element, 'preview').hidden).toBe(true);
  });

  it('seeks a second after the last key, and Escape drops the target', async () => {
    const { player, seek } = await aiming();
    press(seek, 'ArrowRight');
    press(seek, 'Escape');
    expect(seek.getAttribute('aria-valuenow')).toBe('0');
    press(seek, 'ArrowRight');
    await new Promise((resolve) => setTimeout(resolve, 600));
    expect(player.media.currentTime).toBe(0);
    await expect.poll(() => player.media.currentTime, { timeout: 2000 }).toBe(5);
  });

  it('grows the step while a key is held', async () => {
    const { seek } = await aiming();
    // Seven moves of one step, then two of two steps.
    for (let i = 0; i < 9; i += 1) press(seek, 'ArrowRight');
    expect(seek.getAttribute('aria-valuenow')).toBe('55');
  });

  it('aims with the arrows pressed anywhere in the player, and Enter there seeks', async () => {
    const { player, element, seek } = await aiming();
    seek.blur();
    press(player, 'ArrowRight');
    press(player.media, 'ArrowRight');
    expect(player.media.currentTime).toBe(0);
    expect(seek.getAttribute('aria-valuenow')).toBe('10');
    expect(inside(element, 'preview').hidden).toBe(false);
    press(player, 'Enter');
    expect(player.media.currentTime).toBe(10);
  });

  it("aims by the control bar's seek-step, the same step as without preview", async () => {
    const { player, seek } = await aiming();
    seek.blur();
    bar(player)?.setAttribute('seek-step', '10');
    press(player, 'ArrowRight');
    expect(seek.getAttribute('aria-valuenow')).toBe('10');
    expect(player.media.currentTime).toBe(0);
  });

  it('leaves the arrows to a handler that takes them first, as a spatial navigation does', async () => {
    const { player, seek } = await aiming();
    seek.blur();
    const first = (event: Event): void => {
      event.preventDefault();
    };
    player.addEventListener('keydown', first, { capture: true });
    press(player, 'ArrowRight');
    player.removeEventListener('keydown', first, { capture: true });
    expect(seek.getAttribute('aria-valuenow')).toBe('0');
    expect(player.media.currentTime).toBe(0);
  });

  it('leaves the arrows to the volume slider', async () => {
    const { player, seek } = await aiming();
    const volume = knob(control(player, 'mbx-volume-slider'));
    press(volume, 'ArrowLeft');
    expect(seek.getAttribute('aria-valuenow')).toBe('0');
  });

  it('aims with fast forward and rewind instead of the bar seeking at once', async () => {
    const { player, seek } = await aiming();
    press(player, 'MediaFastForward');
    press(player, 'MediaFastForward');
    press(player, 'MediaRewind');
    expect(player.media.currentTime).toBe(0);
    expect(seek.getAttribute('aria-valuenow')).toBe('5');
  });
});

describe('the seek bar over a live session', () => {
  it('maps the seekable window, marks the edge, reads the distance behind it, and says so on the player', async () => {
    // A 10 s window over a 2 s goal is five goals: worth a bar.
    const player = await session({ live: liveApi(8), bufferGoal: 2 });
    const element = control(player, 'mbx-seek-bar');
    expect(player.hasAttribute('live')).toBe(true);
    expect(player.hasAttribute('seekable')).toBe(true);
    expect(element.hidden).toBe(false);
    expect(inside(element, 'edge').hidden).toBe(false);
    expect(inside(element, 'edge').style.left).toBe('80%');
    expect(knob(element).getAttribute('aria-valuetext')).toBe('0:10 behind live');
    element.setAttribute('label-behind', '{time} darrere del directe');
    expect(knob(element).getAttribute('aria-valuetext')).toBe('0:10 darrere del directe');
  });

  it('hides the bar while the window is under live-window goals, and shows it past it', async () => {
    const parts: FakeParts = { live: liveApi(8), bufferGoal: 30 };
    const player = await session(parts);
    const element = control(player, 'mbx-seek-bar');
    expect(player.hasAttribute('seekable')).toBe(false);
    expect(element.hidden).toBe(true);

    parts.bufferGoal = 3;
    tickClock(player);
    expect(player.hasAttribute('seekable')).toBe(true);
    expect(element.hidden).toBe(false);

    // At zero every live stream is seekable.
    parts.bufferGoal = 30;
    element.setAttribute('live-window', '0');
    expect(player.hasAttribute('seekable')).toBe(true);
  });

  it('drops live and seekable from the player when it leaves', async () => {
    const player = await session({ live: liveApi(8), bufferGoal: 2 });
    control(player, 'mbx-seek-bar').remove();
    expect(player.hasAttribute('live')).toBe(false);
    expect(player.hasAttribute('seekable')).toBe(false);
  });
});

describe('the live button', () => {
  it('shows once there is a window, disabled at the edge, seeking on click', async () => {
    const api = liveApi(null);
    const parts: FakeParts = { live: api, bufferGoal: 2 };
    const player = await session(parts);
    const button = control(player, 'mbx-live-button');
    expect(button.hidden).toBe(true);

    (api as { edge: number | null }).edge = 8;
    tickClock(player);
    expect(button.hidden).toBe(false);
    expect(inner(button).disabled).toBe(false);
    expect(inner(button).getAttribute('aria-label')).toBe('Go to the live edge');
    expect(inside(button, 'text').textContent).toBe('LIVE');
    inner(button).click();
    expect(api.seeks).toBe(1);

    api.atEdge = true;
    tickClock(player);
    expect(inner(button).disabled).toBe(true);
    expect(button.hasAttribute('at-edge')).toBe(true);
    expect(inner(button).getAttribute('aria-label')).toBe('At the live edge');
  });

  it('is red and inert without a seek bar to come back from', async () => {
    const player = await session({ live: liveApi(8), bufferGoal: 30 });
    const button = control(player, 'mbx-live-button');
    await expect.poll(() => button.hasAttribute('at-edge')).toBe(true);
    expect(inner(button).disabled).toBe(true);
  });

  it('takes its word and its names from the attributes', async () => {
    const player = await session({ live: liveApi(8), bufferGoal: 2 });
    const button = control(player, 'mbx-live-button');
    button.setAttribute('text', 'DIRECTE');
    button.setAttribute('label-live', 'Ves al directe');
    expect(inside(button, 'text').textContent).toBe('DIRECTE');
    expect(inner(button).getAttribute('aria-label')).toBe('Ves al directe');
  });
});

/** A track with one tile over the first ten seconds: a 320 by 180 rectangle at (320, 0) of a sprite. */
function track(): ThumbnailsApi {
  const tile = {
    url: 'https://cdn.example/sprite.jpg',
    start: 0,
    end: 10,
    x: 320,
    y: 0,
    width: 320,
    height: 180,
  };
  return {
    load: () => Promise.resolve(1),
    at: (time: number) => (time >= 0 && time < 10 ? tile : null),
    image: () => Promise.resolve(tile.url),
    all: [tile],
    source: 'app',
  };
}

function hover(element: HTMLElement, fraction: number): void {
  const rect = inside(element, 'rail').getBoundingClientRect();
  knob(element).dispatchEvent(
    new PointerEvent('pointermove', {
      bubbles: true,
      clientX: rect.left + rect.width * fraction,
      clientY: rect.top + rect.height / 2,
    }),
  );
}

describe('the preview over a thumbnail track', () => {
  it('draws the tile above the pointer, scaled to the preview width', async () => {
    const player = await session({ thumbnails: track() });
    player.style.width = '600px';
    const element = control(player, 'mbx-seek-bar');
    hover(element, 0.5);
    const image = inside(element, 'preview-image');
    const tile = inside(element, 'preview-tile');
    expect(image.hidden).toBe(false);
    expect(image.style.width).toBe('160px');
    expect(image.style.height).toBe('90px');
    expect(tile.style.backgroundImage).toContain('sprite.jpg');
    expect(tile.style.backgroundPosition).toBe('-320px 0px');
    expect(tile.style.transform).toBe('scale(0.5)');
    expect(inside(element, 'preview-time').textContent).toBe('0:05');
  });

  it('honours --mbx-preview-width set on the player', async () => {
    const player = await session({ thumbnails: track() });
    player.style.setProperty('--mbx-preview-width', '320px');
    const element = control(player, 'mbx-seek-bar');
    hover(element, 0.5);
    expect(inside(element, 'preview-image').style.width).toBe('320px');
    expect(inside(element, 'preview-image').style.height).toBe('180px');
  });

  it('shows the time alone where the track has no tile', async () => {
    const player = await session({ thumbnails: track() }, 20);
    const element = control(player, 'mbx-seek-bar');
    hover(element, 0.75);
    expect(inside(element, 'preview-image').hidden).toBe(true);
    expect(inside(element, 'preview-time').textContent).toBe('0:15');
    hover(element, 0.25);
    expect(inside(element, 'preview-image').hidden).toBe(false);
  });
});

/** A trick namespace that records what the bar and the buttons ask of it. */
function trickApi(
  frame: ImageBitmap | null = null,
  events?: Map<string, Set<() => void>>,
): TrickApi & { readonly calls: string[] } {
  const calls: string[] = [];
  let rate = 1;
  return {
    calls,
    available: true,
    get rate() {
      return rate;
    },
    setRate(next: number) {
      calls.push(`rate ${next}`);
      rate = next;
      for (const fn of events?.get('trick:rate') ?? []) fn();
    },
    scrubbing: false,
    scrubStart() {
      calls.push('start');
    },
    scrubTo(time: number) {
      calls.push(`to ${Math.round(time)}`);
    },
    scrubEnd(time?: number) {
      calls.push(time === undefined ? 'end' : `end ${Math.round(time)}`);
    },
    frameAt: () => Promise.resolve(frame),
    previews: frame !== null,
  };
}

/** One animation frame: what the seek bar queued before the call has run. */
function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    requestAnimationFrame(() => {
      resolve();
    });
  });
}

/**
 * Makes every seek of `video` stay in flight until the test ends it, the
 * way a seek waits for its segment. The fake video ends a seek in the same
 * task and never reads as `seeking`. `writes` lists every `currentTime`
 * written.
 */
function slowSeeks(video: HTMLVideoElement): { readonly writes: number[]; end(): void } {
  let time = video.currentTime;
  let seeking = false;
  const writes: number[] = [];
  Object.defineProperty(video, 'seeking', { configurable: true, get: () => seeking });
  Object.defineProperty(video, 'currentTime', {
    configurable: true,
    get: () => time,
    set: (value: number) => {
      time = value;
      seeking = true;
      writes.push(value);
      video.dispatchEvent(new Event('seeking'));
    },
  });
  return {
    writes,
    end(): void {
      seeking = false;
      video.dispatchEvent(new Event('seeked'));
    },
  };
}

/** A pointer event on the seek bar's slider at a fraction of its rail. */
function pointer(element: HTMLElement, type: string, fraction: number, buttons = 1): void {
  const rect = inside(element, 'rail').getBoundingClientRect();
  knob(element).dispatchEvent(
    new PointerEvent(type, {
      bubbles: true,
      button: 0,
      buttons,
      clientX: rect.left + rect.width * fraction,
      clientY: rect.top + rect.height / 2,
    }),
  );
}

describe('the seek bar over an I-frame track', () => {
  it('scrubs through the engine while dragging under scrub="on", and ends the scrub where it lets go', async () => {
    const trick = trickApi();
    const player = await session({ trick });
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('scrub', 'on');
    pointer(element, 'pointerdown', 0.2);
    pointer(element, 'pointermove', 0.4);
    pointer(element, 'pointerup', 0.6, 0);
    expect(trick.calls).toEqual(['start', 'to 2', 'to 4', 'end 6']);
  });

  it('ends the scrub where it stands when the drag is cancelled', async () => {
    const trick = trickApi();
    const player = await session({ trick });
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('scrub', 'on');
    pointer(element, 'pointerdown', 0.3);
    knob(element).dispatchEvent(new PointerEvent('pointercancel', { bubbles: true }));
    await Promise.resolve();
    expect(trick.calls).toEqual(['start', 'to 3', 'end 3']);
  });

  it('seeks, and asks the engine for no scrub, without the scrub attribute', async () => {
    const trick = trickApi();
    const player = await session({ trick });
    await player.media.play();
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    expect(element.hasAttribute('scrub')).toBe(false);
    pointer(element, 'pointerdown', 0.2);
    await nextFrame();
    // The drag is a plain seek: it pauses the video and writes the position itself.
    expect(player.media.paused).toBe(true);
    expect(seeks.writes).toHaveLength(1);
    expect(seeks.writes[0]).toBeCloseTo(2, 3);
    pointer(element, 'pointerup', 0.6, 0);
    expect(seeks.writes).toHaveLength(2);
    expect(seeks.writes[1]).toBeCloseTo(6, 3);
    expect(trick.calls).toEqual([]);
    await expect.poll(() => player.media.paused).toBe(false);
  });

  it.each([
    ['scrub', ''],
    ['scrub="on"', 'on'],
    ['scrub="true"', 'true'],
    ['scrub="scrub"', 'scrub'],
  ])('scrubs under %s', async (_markup, value) => {
    const trick = trickApi();
    const player = await session({ trick });
    const seeks = slowSeeks(player.media);
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('scrub', value);
    pointer(element, 'pointerdown', 0.2);
    pointer(element, 'pointerup', 0.6, 0);
    expect(trick.calls).toEqual(['start', 'to 2', 'end 6']);
    // The engine seeks during a scrub: the bar writes no position of its own.
    await nextFrame();
    expect(seeks.writes).toEqual([]);
  });

  it.each(['false', 'off'])('seeks instead under scrub="%s"', async (value) => {
    const trick = trickApi();
    const player = await session({ trick });
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('scrub', value);
    pointer(element, 'pointerdown', 0.2);
    pointer(element, 'pointerup', 0.6, 0);
    expect(trick.calls).toEqual([]);
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(6, 0);
  });

  it('seeks without an I-frame track, also under scrub="on"', async () => {
    const player = await ready(10);
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('scrub', 'on');
    pointer(element, 'pointerdown', 0.2);
    pointer(element, 'pointerup', 0.6, 0);
    await once(player.media, 'seeked');
    expect(player.media.currentTime).toBeCloseTo(6, 0);
  });

  it('reads the scrub attribute at each drag, so a change applies to the next one', async () => {
    const trick = trickApi();
    const player = await session({ trick });
    const element = control(player, 'mbx-seek-bar');
    const drag = (): string[] => {
      trick.calls.length = 0;
      pointer(element, 'pointerdown', 0.2);
      pointer(element, 'pointerup', 0.6, 0);
      return [...trick.calls];
    };
    expect(drag()).toEqual([]);
    element.setAttribute('scrub', 'on');
    expect(drag()).toEqual(['start', 'to 2', 'end 6']);
    element.setAttribute('scrub', 'false');
    expect(drag()).toEqual([]);
    element.setAttribute('scrub', '');
    expect(drag()).toEqual(['start', 'to 2', 'end 6']);
    element.removeAttribute('scrub');
    expect(drag()).toEqual([]);
  });

  it('prefers the tile under preview="tiles frames", and decodes a frame where there is none', async () => {
    const bitmap = await createImageBitmap(new ImageData(320, 180));
    const trick = { ...trickApi(bitmap), frameAt: vi.fn(() => Promise.resolve(bitmap)) };
    // Twenty seconds, the tile track covering the first ten.
    const player = await session({ trick, thumbnails: track() }, 20);
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('preview', 'tiles frames');
    hover(element, 0.25);
    expect(trick.frameAt).not.toHaveBeenCalled();
    expect(inside(element, 'preview-image').hidden).toBe(false);
    hover(element, 0.75);
    expect(trick.frameAt).toHaveBeenCalledTimes(1);
    await expect.poll(() => inside(element, 'preview-frame').hidden).toBe(false);
  });

  it('asks for no frame under preview="tiles", and shows no picture under "none"', async () => {
    const trick = { ...trickApi(), previews: true, frameAt: vi.fn(() => Promise.resolve(null)) };
    const player = await session({ trick, thumbnails: track() }, 20);
    const element = control(player, 'mbx-seek-bar');
    element.setAttribute('preview', 'tiles');
    hover(element, 0.75);
    expect(trick.frameAt).not.toHaveBeenCalled();
    expect(inside(element, 'preview-image').hidden).toBe(true);
    element.setAttribute('preview', 'none');
    hover(element, 0.25);
    expect(inside(element, 'preview-image').hidden).toBe(true);
    expect(inside(element, 'preview-time').textContent).toBe('0:05');
  });

  it('shows the tile and asks for no frame when previews cannot work, as for TS I-frames', async () => {
    const trick = { ...trickApi(), previews: false, frameAt: vi.fn(() => Promise.resolve(null)) };
    const player = await session({ trick, thumbnails: track() });
    const element = control(player, 'mbx-seek-bar');
    hover(element, 0.5);
    expect(trick.frameAt).not.toHaveBeenCalled();
    expect(inside(element, 'preview-image').hidden).toBe(false);
  });

  it('shows the decoded frame in the preview once it arrives', async () => {
    const bitmap = await createImageBitmap(new ImageData(320, 180));
    const player = await session({ trick: trickApi(bitmap) });
    const element = control(player, 'mbx-seek-bar');
    hover(element, 0.5);
    const frame = inside(element, 'preview-frame') as HTMLCanvasElement;
    await expect.poll(() => frame.hidden).toBe(false);
    expect(frame.style.width).toBe('160px');
    expect(frame.style.height).toBe('90px');
  });
});

describe('the scan buttons', () => {
  it('hide without an I-frame track', async () => {
    const player = await ready(10);
    for (const button of player.querySelectorAll('mbx-scan-button')) {
      expect(button.hidden).toBe(true);
    }
  });

  it('step up through the rates, then back to normal speed', async () => {
    const trick = trickApi();
    const player = await session({ trick });
    const forward = player.querySelector('mbx-scan-button:not([direction])') as HTMLElement;
    const button = inner(forward);
    expect(forward.hidden).toBe(false);
    button.click();
    expect(forward.hasAttribute('scanning')).toBe(true);
    expect(button.getAttribute('aria-pressed')).toBe('true');
    expect(inside(forward, 'rate').textContent).toBe('4×');
    button.click();
    button.click();
    button.click();
    expect(trick.calls).toEqual(['rate 4', 'rate 8', 'rate 16', 'rate 1']);
    expect(forward.hasAttribute('scanning')).toBe(false);
  });

  it('keep the live bar through a scan, which multiplies the buffer goal', async () => {
    // Eight seconds of window over a 2 s goal: three goals fit, so the bar shows.
    const parts: FakeParts = { live: liveApi(8), bufferGoal: 2, trick: trickApi() };
    const player = await session(parts);
    await expect.poll(() => player.hasAttribute('seekable')).toBe(true);
    parts.trick?.setRate(8);
    parts.bufferGoal = 16;
    tickClock(player);
    expect(player.hasAttribute('seekable')).toBe(true);
    for (const button of player.querySelectorAll('mbx-scan-button'))
      expect(button.hidden).toBe(false);
  });

  it('hide on a live stream too short to seek, as the seek bar does', async () => {
    const player = await session({ live: liveApi(8), bufferGoal: 30, trick: trickApi() });
    await expect.poll(() => player.hasAttribute('seekable')).toBe(false);
    for (const button of player.querySelectorAll('mbx-scan-button')) {
      await expect.poll(() => button.hidden).toBe(true);
    }
  });

  it('follow a rate the other button or the page set, through trick:rate', async () => {
    const events = new Map<string, Set<() => void>>();
    const trick = trickApi(null, events);
    const player = await session({ trick, events });
    const forward = player.querySelector('mbx-scan-button:not([direction])') as HTMLElement;
    const backward = player.querySelector('mbx-scan-button[direction="backward"]') as HTMLElement;
    inner(forward).click();
    expect(forward.hasAttribute('scanning')).toBe(true);
    inner(backward).click();
    expect(backward.hasAttribute('scanning')).toBe(true);
    expect(forward.hasAttribute('scanning')).toBe(false);
    trick.setRate(1);
    expect(backward.hasAttribute('scanning')).toBe(false);
  });

  it('rewind at negative rates, and start over from the other direction', async () => {
    const trick = trickApi();
    const player = await session({ trick });
    const backward = player.querySelector('mbx-scan-button[direction="backward"]') as HTMLElement;
    const forward = player.querySelector('mbx-scan-button:not([direction])') as HTMLElement;
    backward.setAttribute('rates', '3 6');
    inner(forward).click();
    inner(backward).click();
    inner(backward).click();
    expect(trick.calls).toEqual(['rate 4', 'rate -3', 'rate -6']);
    expect(inner(backward).getAttribute('aria-label')).toBe('Rewind');
  });
});

describe('chapters from the engine', () => {
  function chaptersApi(images: boolean[]): ChaptersApi {
    const all = images.map((image, i) => ({
      id: String(i),
      start: i * 4,
      end: i * 4 + 4,
      title: `Part ${i + 1}`,
      ...(image ? { image: { url: `https://cdn.example/${i}.jpg` } } : {}),
    }));
    return {
      load: () => Promise.resolve(all.length),
      set: () => all.length,
      at: () => null,
      all,
      source: 'app',
    };
  }

  it('fill the menu and divide the bar, with pictures when every chapter has one', async () => {
    const player = await session({ chapters: chaptersApi([true, true]) });
    const menu = control(player, 'mbx-chapters-menu');
    expect(menu.hidden).toBe(false);
    expect(items(menu).map((item) => item.textContent)).toEqual(['Part 10:00', 'Part 20:04']);
    const pictures = [...(menu.shadowRoot?.querySelectorAll('[part~="item-image"]') ?? [])];
    expect(pictures.map((node) => (node as HTMLImageElement).src)).toEqual([
      'https://cdn.example/0.jpg',
      'https://cdn.example/1.jpg',
    ]);
  });

  it('leave the pictures out when one chapter has none', async () => {
    const player = await session({ chapters: chaptersApi([true, false]) });
    const menu = control(player, 'mbx-chapters-menu');
    expect(menu.shadowRoot?.querySelectorAll('[part~="item-image"]').length).toBe(0);
  });

  it('follow the engine when its chapters change', async () => {
    const events = new Map<string, Set<() => void>>();
    const api = { ...chaptersApi([]), all: [] as ChaptersApi['all'] };
    const player = await session({ chapters: api, events });
    const menu = control(player, 'mbx-chapters-menu');
    expect(menu.hidden).toBe(true);
    api.all = chaptersApi([false]).all;
    for (const fn of events.get('chapters:changed') ?? []) fn();
    expect(menu.hidden).toBe(false);
  });
});

/** A child of a menu, as a package writes one: `addition` is what it adds. */
class TestMenuChild extends HTMLElement implements MenuChild {
  declare addition: () => MenuAddition | null;

  menuAddition(): MenuAddition | null {
    return this.addition();
  }

  /** Tells the menu the answer changed. */
  changed(): void {
    this.dispatchEvent(new Event('menuchange', { bubbles: true }));
  }
}
customElements.define('test-menu-child', TestMenuChild);

/** A new child, to append to a menu, that adds nothing yet. */
function menuChild(): TestMenuChild {
  const child = document.createElement('test-menu-child') as TestMenuChild;
  child.addition = () => null;
  return child;
}

/** Every item of a menu's popup. */
function items(node: HTMLElement): HTMLButtonElement[] {
  return [
    ...(node.shadowRoot?.querySelectorAll<HTMLButtonElement>('[part~="popup"] button') ?? []),
  ];
}

function popup(node: HTMLElement): HTMLElement {
  return inside(node, 'popup');
}

describe('tooltips', () => {
  it('show a button\'s name, follow its label, and go with tooltips="off"', async () => {
    const player = await custom();
    const play = inner(playButton(player));
    const tip = () => getComputedStyle(play, '::after');
    expect(tip().content).toBe('"Play"');
    expect(tip().display).toBe('block');
    playButton(player).setAttribute('label-play', 'Reproduir');
    await expect.poll(() => tip().content).toBe('"Reproduir"');
    player.setAttribute('tooltips', 'off');
    expect(tip().display).toBe('none');
  });

  it('give way to an open menu: the bar stacks above the screens and hides them', async () => {
    const player = await custom();
    const root = bar(player) as MbxControlBar;
    const menu = control(player, 'mbx-speed-menu');
    expect(root.hasAttribute('menu')).toBe(false);
    inner(menu).click();
    await expect.poll(() => root.hasAttribute('menu')).toBe(true);
    expect(getComputedStyle(root).zIndex).toBe('2');
    expect(getComputedStyle(inner(playButton(player)), '::after').display).toBe('none');
    inner(menu).click();
    await expect.poll(() => root.hasAttribute('menu')).toBe(false);
  });
});

/** A quality namespace that keeps the pin and the constraints, as the engine's does. */
function ladder(...heights: number[]) {
  const renditions = heights.map((height) => ({
    id: `v-${height}`,
    bitrate: height * 5000,
    width: Math.round((height * 16) / 9),
    height,
    codecs: 'avc1.640028',
    mimeType: 'video/mp4',
    segments: [],
  }));
  const constraints = new Map<string, { readonly maxBitrate?: number }>();
  return {
    renditions,
    selectable: renditions,
    pinned: null as string | null,
    playing: null as (typeof renditions)[number] | null,
    constraints,
    constrain(source: string, constraint: { readonly maxBitrate?: number }) {
      constraints.set(source, constraint);
    },
    release(source: string) {
      constraints.delete(source);
    },
    auto() {
      this.pinned = null;
    },
    pin(id: string) {
      this.pinned = id;
    },
  };
}

/** A ladder of these heights, each with its peak bitrate in kilobits per second. */
function rated(...rungs: ReadonlyArray<readonly [height: number, kbps: number]>) {
  const quality = ladder(...rungs.map(([height]) => height));
  rungs.forEach(([, kbps], index) => {
    Object.assign(quality.renditions[index] as object, { bitrate: kbps * 1000 });
  });
  return quality;
}

/** The name of a menu's row: its own text, without its glyph, its marks, its note and its detail. */
function rowName(item: HTMLElement | undefined): string | undefined {
  if (item === undefined) return undefined;
  // A row with a note has its name in a box, over the note.
  const box = item.querySelector(':scope > [part~="item-text"]') ?? item;
  return [...box.childNodes]
    .filter((node) => node.nodeType === Node.TEXT_NODE)
    .map((node) => node.textContent)
    .join('');
}

describe('the colour tokens', () => {
  const FOCUS = 'rgb(1, 2, 3)';

  /** What holds focus in the composition: a button, a slider, a menu item and the picture. */
  async function focusable(player: MatteboxPlayerElement): Promise<HTMLElement[]> {
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    return [
      inner(playButton(player)),
      knob(control(player, 'mbx-seek-bar')),
      knob(control(player, 'mbx-volume-slider')),
      items(menu)[0] as HTMLElement,
      inner(control(player, 'mbx-live-button')),
    ];
  }

  it('draw every focus ring in the accent, and in --mbx-focus once the page sets it', async () => {
    // A live session, so the live button is there to take the focus.
    const player = await session({ live: liveApi(8), bufferGoal: 2 });
    const nodes = await focusable(player);
    const stage = player.shadowRoot?.querySelector('[part~="stage"]') as HTMLElement;
    const ring = (node: HTMLElement): string => {
      node.focus();
      expect(node.matches(':focus')).toBe(true);
      return getComputedStyle(node).outlineColor;
    };
    for (const node of nodes) expect(ring(node)).toBe('rgb(224, 84, 60)');
    player.focus();
    expect(getComputedStyle(stage).outlineColor).toBe('rgb(224, 84, 60)');
    player.style.setProperty('--mbx-focus', FOCUS);
    for (const node of nodes) expect(ring(node)).toBe(FOCUS);
    player.focus();
    expect(getComputedStyle(stage).outlineColor).toBe(FOCUS);
    // The accent is still the fill of the sliders.
    const fill = inside(control(player, 'mbx-seek-bar'), 'fill');
    expect(getComputedStyle(fill).backgroundColor).toBe('rgb(224, 84, 60)');
  });

  /** The colours a light theme changes, each by the part that draws it. */
  async function grounds(player: MatteboxPlayerElement): Promise<Record<string, string>> {
    const menu = control(player, 'mbx-speed-menu');
    if (popup(menu).hidden) inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const seek = control(player, 'mbx-seek-bar');
    const of = (node: Element | null | undefined): CSSStyleDeclaration =>
      getComputedStyle(node as Element);
    return {
      popup: of(popup(menu)).backgroundColor,
      checked: of(menu.shadowRoot?.querySelector('[part~="checked"]')).backgroundColor,
      rule: of(inside(menu, 'title')).borderBottomColor,
      track: of(inside(seek, 'track')).backgroundColor,
      volume: of(inside(control(player, 'mbx-volume-slider'), 'track')).backgroundColor,
      buffered: of(inside(seek, 'buffered-range')).backgroundColor,
    };
  }

  it('keep the colours of a dark picture while the page sets none', async () => {
    const player = await ready();
    expect(await grounds(player)).toEqual({
      popup: 'rgba(28, 28, 32, 0.95)',
      checked: 'rgba(255, 255, 255, 0.08)',
      rule: 'rgba(255, 255, 255, 0.12)',
      track: 'rgba(255, 255, 255, 0.35)',
      volume: 'rgba(255, 255, 255, 0.35)',
      buffered: 'rgba(255, 255, 255, 0.3)',
    });
    player.setAttribute('layout', 'compact');
    const menu = control(player, 'mbx-speed-menu');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    expect(getComputedStyle(popup(menu)).backgroundColor).toBe('rgb(28, 28, 32)');
  });

  it('take the popup, the track, the tint and the line of a light theme from the player', async () => {
    const player = await ready();
    player.style.setProperty('--mbx-popup', 'rgb(255, 255, 255)');
    player.style.setProperty('--mbx-track', 'rgb(220, 217, 209)');
    player.style.setProperty('--mbx-tint', 'rgba(23, 23, 26, 0.07)');
    player.style.setProperty('--mbx-line', 'rgba(23, 23, 26, 0.1)');
    expect(await grounds(player)).toEqual({
      popup: 'rgb(255, 255, 255)',
      checked: 'rgba(23, 23, 26, 0.07)',
      rule: 'rgba(23, 23, 26, 0.1)',
      track: 'rgb(220, 217, 209)',
      volume: 'rgb(220, 217, 209)',
      buffered: 'rgba(23, 23, 26, 0.07)',
    });
    // The sheet of a compact player has the popup's ground.
    player.setAttribute('layout', 'compact');
    const menu = control(player, 'mbx-speed-menu');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    expect(getComputedStyle(popup(menu)).backgroundColor).toBe('rgb(255, 255, 255)');
  });
});

describe('the quality menu', () => {
  it('names what plays in the Auto row, and stops once a quality is pinned', async () => {
    const rendition = (id: string, height: number) => ({
      id,
      bitrate: height * 5000,
      width: Math.round((height * 16) / 9),
      height,
      codecs: 'avc1.640028',
      mimeType: 'video/mp4',
      segments: [],
    });
    const high = rendition('v-1080', 1080);
    const low = rendition('v-720', 720);
    const quality = {
      renditions: [high, low],
      selectable: [high, low],
      pinned: null as string | null,
      playing: null as typeof high | null,
      auto() {},
      pin() {},
    };
    const engine = { ...fakeEngine({}), quality } as unknown as Mattebox;
    const player = await over([fakeHandler(engine)], { muted: '' });
    await media(player.media).metadata(10);
    const menu = control(player, 'mbx-quality-menu');
    const auto = () => items(menu)[0]?.querySelector('[part~="item-detail"]')?.textContent ?? null;
    expect(items(menu).map((item) => item.firstChild?.textContent)).toEqual([
      'Auto',
      '1080p',
      '720p',
    ]);
    expect(auto()).toBeNull();
    quality.playing = low;
    player.media.dispatchEvent(new Event('timeupdate'));
    expect(auto()).toBe('720p');
    quality.playing = high;
    player.media.dispatchEvent(new Event('timeupdate'));
    expect(auto()).toBe('1080p');
    quality.pinned = 'v-1080';
    player.media.dispatchEvent(new Event('timeupdate'));
    expect(auto()).toBeNull();
  });

  it('comes back after a switch of the video track, such as a scrub, under a pin', async () => {
    const rendition = (id: string, height: number) => ({
      id,
      bitrate: height * 5000,
      width: Math.round((height * 16) / 9),
      height,
      codecs: 'avc1.640028',
      mimeType: 'video/mp4',
      segments: [],
    });
    const high = rendition('v-1080', 1080);
    const low = rendition('v-720', 720);
    const quality = {
      renditions: [high, low],
      selectable: [high, low] as (typeof high)[],
      pinned: 'v-720' as string | null,
      playing: null,
      auto() {},
      pin() {},
    };
    const events = new Map<string, Set<() => void>>();
    const engine = { ...fakeEngine({ events }), quality } as unknown as Mattebox;
    const player = await over([fakeHandler(engine)], { muted: '' });
    await media(player.media).metadata(10);
    const menu = control(player, 'mbx-quality-menu');
    const selected = (): void => {
      for (const fn of events.get('tracks:selected') ?? []) fn();
    };
    expect(menu.hidden).toBe(false);
    // To the I-frame track: no rendition of the main track is selectable.
    quality.selectable = [];
    selected();
    expect(menu.hidden).toBe(true);
    // Back to the main track. Under a pin the clock draws nothing new.
    quality.selectable = [high, low];
    selected();
    expect(menu.hidden).toBe(false);
  });

  /** The player over `quality`, and its quality menu with what a test reads of it. */
  async function qualityMenu(
    quality: ReturnType<typeof ladder>,
    attributes: Readonly<Record<string, string>> = {},
  ) {
    const events = new Map<string, Set<() => void>>();
    const emit = (name: string): void => {
      for (const fn of events.get(name) ?? []) fn();
    };
    // The engine announces a pin and its release.
    const { pin, auto } = quality;
    quality.pin = (id) => {
      pin.call(quality, id);
      emit('quality:pinned');
    };
    quality.auto = () => {
      auto.call(quality);
      emit('quality:pinned');
    };
    const engine = { ...fakeEngine({ events }), quality } as unknown as Mattebox;
    const player = await over([fakeHandler(engine)], { muted: '', ...attributes });
    await media(player.media).metadata(10);
    const menu = control(player, 'mbx-quality-menu');
    const item = (name: string) => items(menu).find((each) => rowName(each) === name);
    return {
      player,
      menu,
      item,
      names: () => items(menu).map(rowName),
      checked: () =>
        rowName(
          items(menu).find((each) => each.getAttribute('aria-checked') === 'true') ?? undefined,
        ),
      detail: (name: string) =>
        item(name)?.querySelector('[part~="item-detail"]')?.textContent ?? null,
      choose: (name: string): void => {
        item(name)?.click();
      },
      emit,
      note: (name: string) => item(name)?.querySelector('[part~="item-note"]')?.textContent ?? null,
      cap: () => quality.constraints.get('mbx-data-saver')?.maxBitrate,
    };
  }

  it('draws the marks of a rendition as glyphs after its name, and keeps their text', async () => {
    const quality = ladder(2160, 1080, 720, 480);
    Object.assign(quality.renditions[0] as object, {
      frameRate: 59.94,
      videoRange: 'PQ',
      codecs: 'hvc1.2.4.L153.B0',
    });
    Object.assign(quality.renditions[1] as object, { frameRate: 50 });
    Object.assign(quality.renditions[2] as object, { frameRate: 120, codecs: 'dvh1.05.06' });
    const { player, menu, names, item, detail } = await qualityMenu(quality);
    // The name is the height alone.
    expect(names()).toEqual(['Auto', '2160p', '1080p', '720p', '480p']);
    /** Each mark of a row: its text, and whether a glyph is drawn for it. */
    const marks = (name: string) =>
      [...(item(name)?.querySelectorAll('[part~="item-badge"]') ?? [])].map((badge) => [
        badge.textContent,
        badge.getAttribute('part')?.includes('item-glyph') === true &&
          badge.querySelector('svg[aria-hidden="true"] path') !== null,
      ]);
    expect(marks('2160p')).toEqual([
      ['4K', true],
      ['60', true],
      ['HDR', true],
    ]);
    expect(marks('1080p')).toEqual([
      ['HD', true],
      ['50', true],
    ]);
    // Another frame rate, and Dolby Vision, are text in a box.
    expect(marks('720p')).toEqual([
      ['HD', true],
      ['120', false],
      ['Dolby Vision', false],
    ]);
    expect(marks('480p')).toEqual([]);
    // A screen reader reads the text of a glyph, and a pointer over it shows it.
    const hd = item('1080p')?.querySelector('[part~="item-glyph"]') as HTMLElement;
    expect(hd.title).toBe('HD');
    expect(hd.querySelector('[part~="badge-text"]')?.textContent).toBe('HD');
    // Two marks draw two glyphs.
    const paths = [...(item('1080p')?.querySelectorAll('svg path') ?? [])].map((path) =>
      path.getAttribute('d'),
    );
    expect(new Set(paths).size).toBe(2);
    // A row with marks is as tall as a row without.
    inner(menu).click();
    expect(item('1080p')?.getBoundingClientRect().height).toBe(
      item('480p')?.getBoundingClientRect().height,
    );
    // Where the name is shown as text, the marks are in it.
    quality.playing = quality.renditions[0] ?? null;
    tickClock(player);
    expect(detail('Auto')).toBe('2160p60 HDR');
  });

  it('offers Data saver with saver: a row that opens Off and the three levels', async () => {
    const quality = rated([1080, 6000], [720, 3000], [480, 1500], [360, 700], [234, 300]);
    const { player, menu, names, item, checked, detail, note, choose, cap } =
      await qualityMenu(quality);
    expect(names()).toEqual(['Auto', '1080p', '720p', '480p', '360p', '234p']);
    expect(menu.shadowRoot?.querySelector('[part~="page-item"]')).toBeNull();
    menu.setAttribute('saver', '');
    expect(names()).toEqual(['Auto', 'Data saver', '1080p', '720p', '480p', '360p', '234p']);
    const row = () => item('Data saver') as HTMLButtonElement;
    expect(row().getAttribute('part')?.split(' ')).toEqual(
      expect.arrayContaining(['item', 'page-item', 'glyph-item', 'saver-item']),
    );
    expect(row().getAttribute('role')).toBe('menuitem');
    expect(row().getAttribute('aria-haspopup')).toBe('menu');
    // The glyph is before the name, and the state is at the end.
    expect(row().firstElementChild?.localName).toBe('svg');
    expect(row().firstElementChild?.getAttribute('aria-hidden')).toBe('true');
    expect(detail('Data saver')).toBe('Off');
    expect(checked()).toBe('Auto');
    expect(quality.constraints.size).toBe(0);
    // A rule parts the renditions from the two rows over them.
    inner(menu).click();
    const sections = menu.shadowRoot?.querySelectorAll<HTMLElement>('[part~="rendition-section"]');
    expect(sections?.length).toBe(2);
    expect(getComputedStyle(sections?.[1] as HTMLElement).borderTopWidth).toBe('1px');
    // The name of the row is in line with the names of the choices.
    const name = (node: HTMLElement): DOMRect => {
      const box = node.querySelector(':scope > [part~="item-text"]') ?? node;
      const range = document.createRange();
      range.selectNodeContents(
        [...box.childNodes].find((child) => child.nodeType === Node.TEXT_NODE) as Node,
      );
      return range.getBoundingClientRect();
    };
    const left = (node: HTMLElement): number => Math.round(name(node).left);
    expect(left(row())).toBe(left(item('Auto') as HTMLElement));
    expect(row().getBoundingClientRect().height).toBe(item('Auto')?.getBoundingClientRect().height);

    // The page: Off, then the three levels.
    row().click();
    expect(items(menu)[0]?.getAttribute('aria-label')).toBe('Back from Data saver');
    expect(names().slice(1)).toEqual(['Off', 'Balanced', 'Strong', 'Maximum']);
    expect(checked()).toBe('Off');
    // Each level says what an hour at its cap takes: 2500, 1200 and 500 kilobits per second.
    expect(['Balanced', 'Strong', 'Maximum'].map(note)).toEqual([
      'up to 1.1 GB an hour',
      'up to 0.5 GB an hour',
      'up to 0.2 GB an hour',
    ]);
    expect(note('Off')).toBeNull();
    // Nothing on the page is a height, and no row has anything at its end.
    expect(popup(menu).textContent).not.toMatch(/\d+p/);
    expect(popup(menu).querySelector('[part~="item-detail"]')).toBeNull();
    // A level is a choice of the page's list, with its amount under its name, in line with it.
    const balanced = item('Balanced') as HTMLButtonElement;
    expect(balanced.getAttribute('part')?.split(' ')).toEqual(['item', 'saver-item']);
    expect(balanced.getAttribute('role')).toBe('menuitemradio');
    expect(balanced.querySelector('[part~="item-badge"]')).toBeNull();
    const amount = (
      balanced.querySelector('[part~="item-note"]') as HTMLElement
    ).getBoundingClientRect();
    expect(amount.width).toBeGreaterThan(0);
    expect(amount.top).toBeGreaterThanOrEqual(Math.floor(name(balanced).bottom));
    expect(Math.round(amount.left)).toBe(left(balanced));
    expect(left(balanced)).toBe(left(item('Off') as HTMLElement));
    expect(amount.right).toBeLessThanOrEqual(balanced.getBoundingClientRect().right);

    // A level is the player's attribute, and its cap the engine's, in bits per second.
    choose('Strong');
    expect(player.getAttribute('saver')).toBe('strong');
    expect(quality.constraints.get('mbx-data-saver')).toEqual({ maxBitrate: 1_200_000 });
    // The page stays, and the check moves.
    expect(items(menu)[0]?.getAttribute('aria-label')).toBe('Back from Data saver');
    expect(checked()).toBe('Strong');
    choose('Maximum');
    expect(player.getAttribute('saver')).toBe('maximum');
    expect(cap()).toBe(500_000);
    expect(checked()).toBe('Maximum');
    choose('Balanced');
    expect(player.getAttribute('saver')).toBe('balanced');
    expect(cap()).toBe(2_500_000);
    expect(checked()).toBe('Balanced');
    // Back: the row says the level, and Auto names what plays under it.
    items(menu)[0]?.click();
    expect(detail('Data saver')).toBe('Balanced');
    expect(checked()).toBe('Auto');
    quality.playing = quality.renditions[2] ?? null;
    tickClock(player);
    expect(detail('Auto')).toBe('480p');
    // The cap hides no rendition.
    expect(names()).toEqual(['Auto', 'Data saver', '1080p', '720p', '480p', '360p', '234p']);

    // Off takes the attribute and the cap away.
    row().click();
    choose('Off');
    expect(player.hasAttribute('saver')).toBe(false);
    expect(quality.constraints.size).toBe(0);
    expect(checked()).toBe('Off');
    items(menu)[0]?.click();
    expect(detail('Data saver')).toBe('Off');
  });

  it('holds the automatic choice alone: a pin plays what it names, and a level unpins', async () => {
    const quality = rated([1080, 6000], [720, 2500], [480, 1000]);
    const { player, menu, item, checked, detail, choose, cap } = await qualityMenu(quality, {
      saver: 'strong',
    });
    menu.setAttribute('saver', '');
    expect(cap()).toBe(1_200_000);
    choose('1080p');
    expect(quality.pinned).toBe('v-1080');
    expect(checked()).toBe('1080p');
    // No cap under a pin. The viewer's level stays for the next Auto.
    expect(quality.constraints.size).toBe(0);
    expect(player.getAttribute('saver')).toBe('strong');
    expect(detail('Data saver')).toBe('Strong');
    choose('Auto');
    expect(cap()).toBe(1_200_000);

    // A level returns the quality to Auto.
    choose('720p');
    item('Data saver')?.click();
    choose('Balanced');
    expect(quality.pinned).toBeNull();
    expect(cap()).toBe(2_500_000);
    // Off leaves a pin as it is.
    items(menu)[0]?.click();
    choose('1080p');
    item('Data saver')?.click();
    choose('Off');
    expect(quality.pinned).toBe('v-1080');
    expect(player.hasAttribute('saver')).toBe(false);
  });

  it('reads the same on every stream, and holds each one at the cap of the level', async () => {
    // Two heights only, and the low one is over the cap of Maximum.
    const quality = rated([1080, 5000], [350, 800]);
    const { player, menu, item, names, checked, emit, cap } = await qualityMenu(quality, {
      saver: 'maximum',
    });
    menu.setAttribute('saver', '');
    /** Every word the viewer reads of Data saver: the row, then the rows of its page. */
    const words = (): string[] => {
      const row = item('Data saver')?.textContent ?? '';
      item('Data saver')?.click();
      const page = items(menu).map((each) => each.textContent ?? '');
      items(menu)[0]?.click();
      return [row, ...page];
    };
    const short = words();
    expect(short).toEqual([
      'Data saverMaximum',
      'Data saver',
      'Off',
      'Balancedup to 1.1 GB an hour',
      'Strongup to 0.5 GB an hour',
      'Maximumup to 0.2 GB an hour',
    ]);
    // No rendition is at 500 kilobits per second or under: the lowest plays, where the engine would drop the cap.
    expect(cap()).toBe(800_000);
    // A rendition is under the cap of Strong: the cap itself.
    player.setAttribute('saver', 'strong');
    await expect.poll(cap).toBe(1_200_000);
    player.setAttribute('saver', 'maximum');
    await expect.poll(cap).toBe(800_000);

    // The next stream, a full ladder: an unload drops the constraints, and the manifest brings the list.
    const full = rated(
      [2160, 16000],
      [1080, 6000],
      [720, 3000],
      [480, 1500],
      [360, 700],
      [234, 300],
    );
    quality.constraints.clear();
    quality.renditions = full.renditions;
    quality.selectable = full.renditions;
    emit('tracks:changed');
    expect(names()).toEqual([
      'Auto',
      'Data saver',
      '2160p',
      '1080p',
      '720p',
      '480p',
      '360p',
      '234p',
    ]);
    // The level holds, with its own cap now that a rendition meets it.
    expect(player.getAttribute('saver')).toBe('maximum');
    expect(cap()).toBe(500_000);
    // The row and the page read as they did on the short ladder.
    expect(words()).toEqual(short);
    item('Data saver')?.click();
    expect(checked()).toBe('Maximum');
    items(menu)[0]?.click();

    // The engine excluded the lowest, as its recovery does, and says what it dropped.
    quality.selectable = full.renditions.slice(0, 5);
    emit('quality:constraints-unsatisfiable');
    expect(cap()).toBe(700_000);
    expect(words()).toEqual(short);

    // A stream of one bitrate has nothing to be held under: no row, and no cap. The level stays.
    quality.selectable = full.renditions.slice(0, 1);
    emit('tracks:changed');
    expect(item('Data saver')).toBeUndefined();
    expect(quality.constraints.size).toBe(0);
    expect(player.getAttribute('saver')).toBe('maximum');
    // Two heights at one bitrate are one bitrate.
    const twins = rated([1080, 3000], [720, 3000]).renditions;
    quality.selectable = twins;
    emit('tracks:changed');
    expect(names()).toEqual(['Auto', '1080p', '720p']);
    expect(quality.constraints.size).toBe(0);
    quality.selectable = full.renditions;
    emit('tracks:changed');
    expect(cap()).toBe(500_000);
  });

  it('moves the check with a pin that a script sets', async () => {
    const quality = rated([1080, 6000], [720, 3000]);
    const { checked } = await qualityMenu(quality);
    expect(checked()).toBe('Auto');
    quality.pin('v-720');
    expect(checked()).toBe('720p');
    quality.auto();
    expect(checked()).toBe('Auto');
  });

  it('is the Data saver alone under saver="only", without Auto and the renditions', async () => {
    const quality = rated([1080, 6000], [720, 3000], [480, 1000]);
    const { player, menu, names, checked, choose, cap } = await qualityMenu(quality);
    const drawn = () =>
      [...(menu.shadowRoot?.querySelectorAll('[part="button"] slot') ?? [])]
        .filter((slot) => !(slot as HTMLSlotElement).hidden)
        .map((slot) => (slot as HTMLSlotElement).name);
    expect(drawn()).toEqual(['icon-default']);
    menu.setAttribute('saver', 'only');
    expect(names()).toEqual(['Off', 'Balanced', 'Strong', 'Maximum']);
    expect(checked()).toBe('Off');
    // The button says what the menu now is.
    expect(inner(menu).getAttribute('aria-label')).toBe('Data saver');
    expect(drawn()).toEqual(['icon-saver']);

    choose('Strong');
    expect(player.getAttribute('saver')).toBe('strong');
    expect(cap()).toBe(1_200_000);
    expect(checked()).toBe('Strong');

    // No row takes a pin off here, so every choice does, Off included.
    quality.pin(quality.renditions[0]?.id ?? '');
    choose('Off');
    expect(player.hasAttribute('saver')).toBe(false);
    expect(quality.pinned).toBeNull();
    expect(quality.constraints.size).toBe(0);

    // The page's own names win, the menu's before the row's.
    menu.setAttribute('label-saver', 'Save data');
    expect(inner(menu).getAttribute('aria-label')).toBe('Save data');
    menu.setAttribute('label', 'Mobile data');
    expect(inner(menu).getAttribute('aria-label')).toBe('Mobile data');
    menu.removeAttribute('label');

    // The renditions come back with any other value.
    menu.setAttribute('saver', '');
    expect(names()).toEqual(['Auto', 'Save data', '1080p', '720p', '480p']);
    expect(inner(menu).getAttribute('aria-label')).toBe('Quality');
    expect(drawn()).toEqual(['icon-default']);
  });

  it('hides under saver="only" where no level is offered', async () => {
    const one = await qualityMenu(rated([1080, 6000]));
    expect(one.menu.hidden).toBe(false);
    one.menu.setAttribute('saver', 'only');
    expect(one.menu.hidden).toBe(true);

    const { player, menu, names } = await qualityMenu(rated([1080, 6000], [480, 1000]));
    menu.setAttribute('saver', 'only');
    for (const level of ['balanced', 'strong']) player.setAttribute(`saver-${level}`, 'off');
    await expect.poll(names).toEqual(['Off', 'Maximum']);
    expect(menu.hidden).toBe(false);
    player.setAttribute('saver-maximum', 'off');
    await expect.poll(() => menu.hidden).toBe(true);
  });

  it('is one row of a settings menu under saver="only", which opens the levels', async () => {
    const { player, menu } = await qualityMenu(rated([1080, 6000], [720, 3000], [480, 1000]));
    menu.setAttribute('saver', 'only');
    const settings = document.createElement('mbx-settings-menu');
    menu.replaceWith(settings);
    settings.append(menu);
    const row = () => items(settings).find((each) => rowName(each) === 'Data saver');
    await expect.poll(() => row()).toBeDefined();
    const detail = () => row()?.querySelector('[part~="item-detail"]')?.textContent;
    expect(detail()).toBe('Off');
    // The part names the menu, as for every row, whatever the row says.
    expect(row()?.getAttribute('part')?.split(' ')).toEqual(
      expect.arrayContaining(['page-item', 'glyph-item', 'quality-item']),
    );
    player.setAttribute('saver', 'balanced');
    await expect.poll(detail).toBe('Balanced');
    inner(settings).click();
    row()?.click();
    expect(items(settings)[0]?.getAttribute('aria-label')).toBe('Back from Data saver');
    expect(items(settings).slice(1).map(rowName)).toEqual(['Off', 'Balanced', 'Strong', 'Maximum']);
  });

  it('follows the saver attribute of the player, and caps each source again', async () => {
    const quality = rated([1080, 6000], [720, 3000], [480, 1000]);
    const { player, menu, item, names, checked, detail, emit, cap } = await qualityMenu(quality);
    menu.setAttribute('saver', '');
    menu.setAttribute('label-saver', 'Save data');
    menu.setAttribute('label-saver-off', 'No limit');
    expect(names()).toEqual(['Auto', 'Save data', '1080p', '720p', '480p']);
    expect(detail('Save data')).toBe('No limit');
    // The page, or the viewer's stored choice.
    player.setAttribute('saver', 'strong');
    await expect.poll(cap).toBe(1_200_000);
    expect(detail('Save data')).toBe('Strong');
    // An unload drops the engine's constraints, and the next manifest brings the list.
    quality.constraints.clear();
    emit('tracks:changed');
    expect(cap()).toBe(1_200_000);
    player.removeAttribute('saver');
    await expect.poll(() => quality.constraints.size).toBe(0);
    expect(detail('Save data')).toBe('No limit');
    // A value that is no level is off: nothing, a number, another word.
    for (const value of ['', '480', '1200', 'low', 'Strong']) {
      player.setAttribute('saver', 'strong');
      await expect.poll(cap).toBe(1_200_000);
      player.setAttribute('saver', value);
      await expect.poll(() => quality.constraints.size).toBe(0);
      expect(detail('Save data')).toBe('No limit');
    }
    item('Save data')?.click();
    expect(checked()).toBe('No limit');
    items(menu)[0]?.click();

    // The player holds the cap: it stays without the row, and without the menu.
    player.setAttribute('saver', 'strong');
    expect(cap()).toBe(1_200_000);
    menu.removeAttribute('saver');
    expect(names()).toEqual(['Auto', '1080p', '720p', '480p']);
    expect(cap()).toBe(1_200_000);
    menu.remove();
    expect(cap()).toBe(1_200_000);
  });

  it('applies the saver attribute of the player without a quality menu', async () => {
    const quality = rated([1080, 6000], [720, 3000], [480, 1000]);
    const { player, menu, emit, cap } = await qualityMenu(quality, {
      saver: 'strong',
      'saver-balanced': '2000',
    });
    menu.remove();
    expect(cap()).toBe(1_200_000);
    expect(player.dataSaver.level).toBe('strong');
    expect(player.dataSaver.levels).toEqual([
      ['balanced', 2000],
      ['strong', 1200],
      ['maximum', 500],
    ]);
    player.setAttribute('saver', 'balanced');
    expect(cap()).toBe(2_000_000);
    player.setAttribute('saver-balanced', '3500');
    expect(cap()).toBe(3_500_000);
    // The next source: an unload drops the engine's constraints.
    quality.constraints.clear();
    emit('tracks:changed');
    expect(cap()).toBe(3_500_000);

    // A script's pin plays what it names, and the cap comes back with Auto.
    quality.pin('v-1080');
    expect(cap()).toBeUndefined();
    quality.auto();
    expect(cap()).toBe(3_500_000);

    player.setAttribute('saver-balanced', 'off');
    expect(cap()).toBeUndefined();
    expect(player.dataSaver.level).toBeNull();
    player.removeAttribute('saver-balanced');
    expect(cap()).toBe(2_500_000);
    player.removeAttribute('saver');
    expect(cap()).toBeUndefined();
  });

  it('applies the level again to an ad in the place of the programme, and after it', async () => {
    const quality = rated([1080, 6000], [720, 3000], [480, 1000]);
    const { player, menu, cap } = await qualityMenu(quality, { saver: 'strong' });
    menu.remove();
    // Each load drops the engine's constraints, and no `sourcechange` says so.
    quality.constraints.clear();
    await player.interrupt({ url: 'https://cdn.test/ad.m3u8' });
    expect(cap()).toBe(1_200_000);
    quality.constraints.clear();
    await player.resume();
    expect(cap()).toBe(1_200_000);
  });

  it('takes the cap of each level from the page, and leaves out a level that is off', async () => {
    const quality = rated([1080, 6000], [720, 3000], [480, 1500], [360, 700], [234, 300]);
    const { player, menu, item, names, checked, detail, note, choose, cap } =
      await qualityMenu(quality);
    menu.setAttribute('saver', '');
    player.setAttribute('saver-balanced', '3000');
    player.setAttribute('saver-strong', '1500');
    player.setAttribute('saver-maximum', 'off');
    /** The menu draws a change of the player's attributes a microtask later. */
    const drawn = () => Promise.resolve();
    await drawn();
    /** The rows of the Data saver page after Back, each with its amount. */
    const page = (): Array<readonly [string | undefined, string | null]> => {
      item('Data saver')?.click();
      const rows = names()
        .slice(1)
        .map((name) => [name, note(name ?? '')] as const);
      items(menu)[0]?.click();
      return rows;
    };
    // Kilobits per second. `off` takes the level away.
    expect(page()).toEqual([
      ['Off', null],
      ['Balanced', 'up to 1.4 GB an hour'],
      ['Strong', 'up to 0.7 GB an hour'],
    ]);
    item('Data saver')?.click();
    choose('Balanced');
    items(menu)[0]?.click();
    expect(cap()).toBe(3_000_000);

    // A change of the cap of the level in force reaches the engine, and the page.
    player.setAttribute('saver-balanced', '2000');
    await drawn();
    expect(cap()).toBe(2_000_000);
    expect(page()[1]).toEqual(['Balanced', 'up to 0.9 GB an hour']);
    player.removeAttribute('saver-balanced');
    await drawn();
    expect(cap()).toBe(2_500_000);

    // A level the page turned off is off here, whoever set it. The attribute stays for a page that offers it.
    player.setAttribute('saver', 'maximum');
    await expect.poll(() => quality.constraints.size).toBe(0);
    expect(detail('Data saver')).toBe('Off');
    item('Data saver')?.click();
    expect(checked()).toBe('Off');
    items(menu)[0]?.click();
    expect(player.getAttribute('saver')).toBe('maximum');
    // The page offers it again: the level is in force, at its default.
    player.removeAttribute('saver-maximum');
    await drawn();
    expect(cap()).toBe(500_000);
    expect(detail('Data saver')).toBe('Maximum');
    // Turned off while in force: the cap goes.
    player.setAttribute('saver-maximum', 'off');
    await drawn();
    expect(quality.constraints.size).toBe(0);
    expect(detail('Data saver')).toBe('Off');
    expect(player.getAttribute('saver')).toBe('maximum');
    // The viewer's next choice replaces it.
    item('Data saver')?.click();
    choose('Strong');
    items(menu)[0]?.click();
    expect(player.getAttribute('saver')).toBe('strong');
    expect(cap()).toBe(1_500_000);

    // A value that is no cap leaves the level at its default.
    for (const value of ['fast', '0', '-300', '', 'OFF']) {
      player.setAttribute('saver-strong', value);
      await drawn();
      expect(cap()).toBe(1_200_000);
      expect(page()[2]).toEqual(['Strong', 'up to 0.5 GB an hour']);
    }
    // A cap under 0.1 GB an hour is in megabytes.
    player.setAttribute('saver-maximum', '150');
    await drawn();
    expect(page()[3]).toEqual(['Maximum', 'up to 68 MB an hour']);

    // Every level off: no row, and no cap.
    for (const level of ['balanced', 'strong', 'maximum']) {
      player.setAttribute(`saver-${level}`, 'off');
    }
    await drawn();
    expect(names()).toEqual(['Auto', '1080p', '720p', '480p', '360p', '234p']);
    expect(quality.constraints.size).toBe(0);
    expect(player.getAttribute('saver')).toBe('strong');
    player.removeAttribute('saver-strong');
    await drawn();
    expect(cap()).toBe(1_200_000);
    expect(page()).toEqual([
      ['Off', null],
      ['Strong', 'up to 0.5 GB an hour'],
    ]);
  });

  it("says megabytes under 0.1 GB, in the player's language, with the page's own words", async () => {
    MatteboxPlayerElement.addLocale('de', de);
    const quality = rated([1080, 6000], [480, 1400], [234, 180]);
    const { player, menu, item, names, detail, note } = await qualityMenu(quality, { lang: 'de' });
    menu.setAttribute('saver', '');
    player.setAttribute('saver-maximum', '180');
    await expect.poll(() => item('Datensparmodus')).toBeDefined();
    expect(detail('Datensparmodus')).toBe('Aus');
    player.setAttribute('saver', 'balanced');
    await expect.poll(() => detail('Datensparmodus')).toBe('Ausgewogen');
    item('Datensparmodus')?.click();
    expect(names().slice(1)).toEqual(['Aus', 'Ausgewogen', 'Stark', 'Maximal']);
    // A comma for the decimal mark in German.
    expect(note('Stark')).toBe('bis zu 0,5 GB pro Stunde');
    expect(note('Maximal')).toBe('bis zu 81 MB pro Stunde');
    menu.setAttribute('label-saver-balanced', 'Leicht');
    menu.setAttribute('label-saver-strong', 'Mittel');
    menu.setAttribute('label-saver-maximum', 'Voll');
    menu.setAttribute('label-saver-gb', 'max. {amount} GB/h');
    menu.setAttribute('label-saver-mb', 'max. {amount} MB/h');
    expect(names().slice(1)).toEqual(['Aus', 'Leicht', 'Mittel', 'Voll']);
    expect(note('Mittel')).toBe('max. 0,5 GB/h');
    expect(note('Voll')).toBe('max. 81 MB/h');
    items(menu)[0]?.click();
    expect(detail('Datensparmodus')).toBe('Leicht');
    player.removeAttribute('lang');
    item('Data saver')?.click();
    await expect.poll(() => note('Mittel')).toBe('max. 0.5 GB/h');
  });

  it('fits the name of a level in the row, and a level in a narrow sheet, in every language', async () => {
    const languages = { ar, ca, de, es, fr, hi, it: italian, ja, ko, pt, zh };
    for (const [language, words] of Object.entries(languages)) {
      MatteboxPlayerElement.addLocale(language, words);
    }
    const quality = rated([1080, 6000], [480, 1400], [234, 180]);
    const { player, menu, item } = await qualityMenu(quality);
    menu.setAttribute('saver', '');
    inner(menu).click();
    const state = (words: PlayerMessages) =>
      item(words.qualitySaver)?.querySelector<HTMLElement>('[part~="item-detail"]');
    const levels = [
      ['balanced', 'saverBalanced'],
      ['strong', 'saverStrong'],
      ['maximum', 'saverMaximum'],
    ] as const;
    const wide: string[] = [];
    for (const [language, words] of [['en', null] as const, ...Object.entries(languages)]) {
      const english = {
        qualitySaver: 'Data saver',
        saverOff: 'Off',
        saverBalanced: 'Balanced',
        saverStrong: 'Strong',
        saverMaximum: 'Maximum',
      };
      const said = (words ?? english) as PlayerMessages;
      player.setAttribute('lang', language);
      player.setAttribute('layout', 'regular');
      player.style.width = '';
      player.removeAttribute('saver');
      await expect.poll(() => state(said)?.textContent).toBe(said.saverOff);
      // The row shows the name of the level whole, in the width a link gives its choice.
      for (const [level, id] of levels) {
        player.setAttribute('saver', level);
        await expect.poll(() => state(said)?.textContent).toBe(said[id]);
        const node = state(said) as HTMLElement;
        if (node.scrollWidth > node.clientWidth) wide.push(`${language} row ${said[id]}`);
      }
      // The page on the sheet of a phone 320 pixels wide: each level whole, with its amount.
      player.style.width = '320px';
      player.setAttribute('layout', 'compact');
      await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
      item(said.qualitySaver)?.click();
      for (const row of items(menu).slice(2)) {
        const amount = row.querySelector('[part~="item-note"]') as HTMLElement;
        expect(amount.textContent).not.toBe('');
        const over = Math.ceil(
          amount.getBoundingClientRect().right - row.getBoundingClientRect().right,
        );
        if (over > 0 || row.scrollWidth > row.clientWidth)
          wide.push(`${language} page ${row.textContent}`);
      }
      items(menu)[0]?.click();
    }
    expect(wide).toEqual([]);
  });
});

describe('a long menu', () => {
  const RATES = '0.25 0.5 0.75 1 1.25 1.5 1.75 2 2.5 3 3.5 4';

  it('stops at its maximum in a tall player, and scrolls to the rows below', async () => {
    const player = await ready(10);
    player.style.height = '700px';
    const menu = control(player, 'mbx-speed-menu');
    menu.setAttribute('rates', RATES);
    inner(menu).click();
    const list = popup(menu);
    await expect.poll(() => list.hidden).toBe(false);
    expect(list.getBoundingClientRect().height).toBeLessThanOrEqual(352);
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    // No fade over the foot: the row cut in half says the list goes on.
    expect(getComputedStyle(list).maskImage).toBe('none');
  });

  it('takes a page maximum, and less in a player without room for it', async () => {
    const player = await ready(10);
    player.style.height = '700px';
    player.style.setProperty('--mbx-menu-max-height', '120px');
    const menu = control(player, 'mbx-speed-menu');
    menu.setAttribute('rates', RATES);
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    expect(popup(menu).getBoundingClientRect().height).toBeLessThanOrEqual(120);
    inner(menu).click();
    player.style.removeProperty('--mbx-menu-max-height');
    player.style.height = '220px';
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const room = inner(menu).getBoundingClientRect().top - player.media.getBoundingClientRect().top;
    expect(popup(menu).getBoundingClientRect().height).toBeLessThanOrEqual(Math.max(0, room));
  });
});

describe('a menu and the room its player has', () => {
  /** Sound alone, by the rule the guide gives: the video takes no room. */
  function soundAlone(player: MatteboxPlayerElement): void {
    player.media.style.aspectRatio = 'auto';
    player.media.style.height = '0';
  }

  /** A player of one row: no picture, no seek row, and the bar in flow as the whole of it. */
  async function oneRow(): Promise<[MatteboxPlayerElement, HTMLElement]> {
    const player = await ready(10);
    soundAlone(player);
    const root = bar(player) as HTMLElement;
    for (const node of root.querySelectorAll('[slot="seek"]')) node.remove();
    root.style.position = 'static';
    root.style.padding = '4px';
    await laidOut();
    expect(player.getBoundingClientRect().height).toBeLessThan(60);
    return [player, control(player, 'mbx-speed-menu')];
  }

  const view = (): number => document.documentElement.clientHeight;

  it('opens in the box of a player whose video has no height', async () => {
    const player = await ready(10);
    soundAlone(player);
    player.style.height = '420px';
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const list = popup(menu).getBoundingClientRect();
    // Every row shows: the room is the box's, from its top to the button.
    expect(popup(menu).scrollHeight).toBe(popup(menu).clientHeight);
    expect(list.height).toBeGreaterThan(200);
    expect(list.top).toBeGreaterThanOrEqual(player.getBoundingClientRect().top);
    expect(list.bottom).toBeLessThanOrEqual(inner(menu).getBoundingClientRect().top);
  });

  it('opens over the page from a player of one row, below it or above, and fits the viewport', async () => {
    const [player, menu] = await oneRow();
    const button = inner(menu);
    // At the top of the page there is room below alone.
    button.click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    let list = popup(menu).getBoundingClientRect();
    expect(list.height).toBeGreaterThan(200);
    expect(list.top).toBeGreaterThanOrEqual(button.getBoundingClientRect().bottom);
    expect(list.bottom).toBeLessThanOrEqual(view());
    expect(list.left).toBeGreaterThanOrEqual(0);
    expect(menu.shadowRoot?.querySelector<HTMLElement>('[part~="backdrop"]')?.hidden).toBe(true);
    button.click();

    // At the foot of the viewport it opens above.
    player.style.marginTop = `${view() - player.getBoundingClientRect().bottom}px`;
    await laidOut();
    button.click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    list = popup(menu).getBoundingClientRect();
    expect(list.height).toBeGreaterThan(200);
    expect(list.bottom).toBeLessThanOrEqual(button.getBoundingClientRect().top);
    expect(list.top).toBeGreaterThanOrEqual(0);
    button.click();

    // The page's maximum still holds.
    player.style.setProperty('--mbx-menu-max-height', '120px');
    button.click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    expect(popup(menu).getBoundingClientRect().height).toBeLessThanOrEqual(120);
  });

  it('opens the sheet of a compact player of one row over the page, as wide as the player', async () => {
    const [player, menu] = await oneRow();
    player.setAttribute('layout', 'compact');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const list = popup(menu).getBoundingClientRect();
    const box = player.getBoundingClientRect();
    expect(list.height).toBeGreaterThan(200);
    expect([list.left, list.width].map(Math.round)).toEqual([box.left, box.width].map(Math.round));
    expect(list.top).toBeGreaterThanOrEqual(inner(menu).getBoundingClientRect().bottom);
    expect(list.bottom).toBeLessThanOrEqual(view());
    // Nothing of the player is left to dim, and the first row is still the way back.
    expect(menu.shadowRoot?.querySelector<HTMLElement>('[part~="backdrop"]')?.hidden).toBe(true);
    const back = items(menu)[0];
    expect(back?.getAttribute('part')?.split(' ')).toContain('back-item');
    back?.click();
    expect(popup(menu).hidden).toBe(true);
  });

  it('still shows in the drawer of a compact player of one row', async () => {
    const [player, menu] = await oneRow();
    player.setAttribute('layout', 'compact');
    player.setAttribute('drawer', '');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    inner(menu).click();
    const dialog = menu.shadowRoot?.querySelector<HTMLDialogElement>('dialog[part~="drawer"]');
    expect(dialog?.open).toBe(true);
    expect(popup(menu).parentElement).toBe(dialog);
    expect(popup(menu).style.maxHeight).toBe('');
    expect(Math.round(popup(menu).getBoundingClientRect().bottom)).toBe(view());
    await userEvent.keyboard('{Escape}');
    expect(popup(menu).hidden).toBe(true);
  });
});

describe('a menu on a compact player', () => {
  it('is a sheet at the foot of the player, over the controls', async () => {
    const player = await ready(10);
    // Taller than its picture, so the bar's foot is under the video's.
    player.style.height = '520px';
    player.setAttribute('layout', 'compact');
    const menu = control(player, 'mbx-speed-menu');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    inner(menu).click();
    const list = popup(menu);
    await expect.poll(() => list.hidden).toBe(false);
    const picture = player.getBoundingClientRect();
    const sheet = list.getBoundingClientRect();
    expect(getComputedStyle(list).position).toBe('absolute');
    // The sheet covers the bar down to its last row.
    const foot = bar(player)?.getBoundingClientRect().bottom ?? -1;
    expect(Math.round(sheet.bottom)).toBe(Math.round(foot));
    expect(Math.round(sheet.left)).toBe(Math.round(picture.left));
    expect(Math.round(sheet.width)).toBe(Math.round(picture.width));
    expect(Math.round(sheet.bottom)).toBe(Math.round(picture.bottom));
    expect(sheet.top).toBeGreaterThanOrEqual(picture.top);
    // The backdrop dims the player and nothing else, and a press on it closes the menu.
    const backdrop = menu.shadowRoot?.querySelector<HTMLElement>('[part~="backdrop"]');
    expect(backdrop?.hidden).toBe(false);
    const dim = backdrop?.getBoundingClientRect();
    expect([dim?.left, dim?.top, dim?.width, dim?.height].map((v) => Math.round(v ?? -1))).toEqual(
      [picture.left, picture.top, picture.width, picture.height].map(Math.round),
    );
    backdrop?.click();
    expect(list.hidden).toBe(true);
    expect(backdrop?.hidden).toBe(true);
  });

  it('draws its title, and the way back on a compact player, in the same small capitals', async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const look = (node: Element | null | undefined) => {
      const style = getComputedStyle(node as Element);
      return [style.textTransform, style.fontWeight, style.fontSize, style.color];
    };
    const title = look(menu.shadowRoot?.querySelector('[part~="title"]'));
    expect(title[0]).toBe('uppercase');
    expect(title[1]).toBe('600');
    // Smaller than a row, and in the muted colour, not the text's.
    expect(Number.parseFloat(title[2] as string)).toBeLessThan(
      Number.parseFloat(getComputedStyle(items(menu)[0] as Element).fontSize),
    );
    expect(title[3]).not.toBe(getComputedStyle(items(menu)[0] as Element).color);
    inner(menu).click();

    player.setAttribute('layout', 'compact');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const back = look(items(menu)[0]);
    expect(back.slice(0, 2)).toEqual(['uppercase', '600']);
    expect(back[3]).toBe(title[3]);
  });

  it('follows its player while open: a sheet when it turns compact, and placed again on a resize', async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    inner(menu).click();
    const list = popup(menu);
    await expect.poll(() => list.hidden).toBe(false);
    expect(menu.shadowRoot?.querySelector('[part~="title"]')).not.toBeNull();

    // The tier changes under the open menu: it becomes the sheet, with the way back.
    player.setAttribute('layout', 'compact');
    await expect
      .poll(() => items(menu)[0]?.getAttribute('part')?.split(' ').includes('back-item'))
      .toBe(true);
    expect(list.hidden).toBe(false);
    const wide = () => Math.round(list.getBoundingClientRect().width);
    expect(wide()).toBe(Math.round(player.getBoundingClientRect().width));

    // The player narrows, and the sheet with it.
    player.style.width = '360px';
    await expect.poll(wide).toBe(360);
    expect(Math.round(list.getBoundingClientRect().bottom)).toBe(
      Math.round(player.getBoundingClientRect().bottom),
    );

    // Back to a popup, with its title, when the player is regular again.
    player.style.width = '';
    player.setAttribute('layout', 'regular');
    await expect.poll(() => menu.shadowRoot?.querySelector('[part~="title"]') !== null).toBe(true);
    expect(list.style.width).toBe('');
  });

  it('starts with a way back, which closes the sheet', async () => {
    const player = await ready(10);
    player.setAttribute('layout', 'compact');
    const menu = control(player, 'mbx-speed-menu');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    inner(menu).click();
    const list = popup(menu);
    await expect.poll(() => list.hidden).toBe(false);
    const back = items(menu)[0];
    expect(back?.getAttribute('part')?.split(' ')).toContain('back-item');
    expect(back?.textContent).toBe(inner(menu).getAttribute('aria-label'));
    expect(back?.getAttribute('aria-label')).toBe(`Back from ${back?.textContent}`);
    expect(menu.shadowRoot?.querySelector('[part~="title"]')).toBeNull();
    back?.click();
    expect(list.hidden).toBe(true);
  });

  it('draws the way back from edge to edge of the sheet, under its top corners', async () => {
    const player = await ready(10);
    player.setAttribute('layout', 'compact');
    const menu = control(player, 'mbx-speed-menu');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    inner(menu).click();
    const list = popup(menu);
    await expect.poll(() => list.hidden).toBe(false);
    const back = items(menu)[0] as HTMLElement;
    // The highlight and the focus ring are the row's box, so the box leaves
    // none of the sheet's padding around it.
    const sheet = list.getBoundingClientRect();
    const row = back.getBoundingClientRect();
    expect([row.left, row.top, row.width].map(Math.round)).toEqual(
      [sheet.left, sheet.top, sheet.width].map(Math.round),
    );
    const corners = (node: Element) => {
      const style = getComputedStyle(node);
      return [style.borderTopLeftRadius, style.borderTopRightRadius];
    };
    expect(corners(back)).toEqual(corners(list));
    expect(corners(back)).not.toContain('0px');
    // The rule under it is straight.
    expect(getComputedStyle(back).borderBottomLeftRadius).toBe('0px');
  });

  it('is a popup again on a larger player, with no backdrop', async () => {
    const player = await ready(10);
    player.setAttribute('layout', 'compact');
    const menu = control(player, 'mbx-speed-menu');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    inner(menu).click();
    inner(menu).click();
    player.setAttribute('layout', 'regular');
    await expect.poll(() => menu.getAttribute('layout')).toBe('regular');
    inner(menu).click();
    const list = popup(menu);
    await expect.poll(() => list.hidden).toBe(false);
    expect(list.style.width).toBe('');
    expect(menu.shadowRoot?.querySelector<HTMLElement>('[part~="backdrop"]')?.hidden).toBe(true);
  });
});

describe('a menu on a compact player with drawer', () => {
  /** A compact player with a drawer, and its speed menu. */
  async function paged(): Promise<[MatteboxPlayerElement, HTMLElement]> {
    const player = await ready(10);
    player.setAttribute('layout', 'compact');
    player.setAttribute('drawer', '');
    const menu = control(player, 'mbx-speed-menu');
    await expect.poll(() => menu.getAttribute('layout')).toBe('compact');
    return [player, menu];
  }

  /** The drawer the menu shows its popup in, or null. */
  const drawer = (menu: HTMLElement): HTMLDialogElement | null =>
    menu.shadowRoot?.querySelector<HTMLDialogElement>('dialog[part~="drawer"]') ?? null;

  it('is a modal dialog over the page, with the popup at the foot of the viewport', async () => {
    const [, menu] = await paged();
    const list = popup(menu);
    inner(menu).click();
    await expect.poll(() => list.hidden).toBe(false);
    const dialog = drawer(menu);
    expect(dialog?.matches(':modal')).toBe(true);
    expect(dialog?.getAttribute('aria-label')).toBe(inner(menu).getAttribute('aria-label'));
    expect(list.parentElement).toBe(dialog);
    // The dialog covers the viewport, and the popup sits at its foot, as wide as it.
    const cover = dialog?.getBoundingClientRect();
    expect([cover?.left, cover?.top, cover?.width, cover?.height]).toEqual([
      0,
      0,
      document.documentElement.clientWidth,
      window.innerHeight,
    ]);
    const box = list.getBoundingClientRect();
    expect(getComputedStyle(list).position).toBe('static');
    expect(Math.round(box.bottom)).toBe(window.innerHeight);
    // As wide as the viewport, up to the 30em a drawer is at its widest.
    const most = 30 * Number.parseFloat(getComputedStyle(list).fontSize);
    expect(Math.round(box.width)).toBe(
      Math.round(Math.min(document.documentElement.clientWidth, most)),
    );
    // The dialog dims the page, so the dim inside the player stays away.
    expect(menu.shadowRoot?.querySelector<HTMLElement>('[part~="backdrop"]')?.hidden).toBe(true);
    // The checked row has the focus, as in the player.
    expect(menu.shadowRoot?.activeElement?.getAttribute('aria-checked')).toBe('true');
  });

  it('closes on a press on the dim, and the popup goes back to its menu', async () => {
    const [, menu] = await paged();
    const list = popup(menu);
    inner(menu).click();
    await expect.poll(() => list.hidden).toBe(false);
    drawer(menu)?.click();
    expect(list.hidden).toBe(true);
    expect(drawer(menu)).toBeNull();
    expect(list.parentNode).toBe(menu.shadowRoot);
    expect(menu.hasAttribute('open')).toBe(false);
    // A second opening makes a new drawer.
    inner(menu).click();
    await expect.poll(() => list.hidden).toBe(false);
    expect(list.parentElement).toBe(drawer(menu));
  });

  it('closes on Escape and on the dialog asking to close, and the button takes the focus', async () => {
    const [, menu] = await paged();
    const list = popup(menu);
    inner(menu).click();
    await expect.poll(() => list.hidden).toBe(false);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.hidden).toBe(true);
    expect(drawer(menu)).toBeNull();
    expect(menu.shadowRoot?.activeElement).toBe(inner(menu));

    // The device's Back reaches the dialog as `cancel`, with no key.
    inner(menu).click();
    await expect.poll(() => list.hidden).toBe(false);
    drawer(menu)?.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(list.hidden).toBe(true);
    expect(drawer(menu)).toBeNull();
  });

  it('chooses a row, and stays open until the viewer leaves', async () => {
    const [player, menu] = await paged();
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    const row = items(menu).find((item) => item.value === '2');
    row?.click();
    expect(player.media.playbackRate).toBe(2);
    await expect
      .poll(() =>
        items(menu)
          .find((item) => item.value === '2')
          ?.getAttribute('aria-checked'),
      )
      .toBe('true');
    expect(drawer(menu)).not.toBeNull();
    // The device's Back leaves the drawer.
    drawer(menu)?.dispatchEvent(new Event('cancel', { cancelable: true }));
    expect(drawer(menu)).toBeNull();
    expect(popup(menu).parentNode).toBe(menu.shadowRoot);
  });

  it('does not let a wheel on the drawer scroll the page behind it', async () => {
    const [, menu] = await paged();
    const tall = document.createElement('div');
    tall.style.height = '3000px';
    document.body.append(tall);
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    await userEvent.wheel(popup(menu), { delta: { y: 300 } });
    await userEvent.wheel(drawer(menu) as HTMLElement, { delta: { y: 300 } });
    await new Promise((resolve) => setTimeout(resolve, 200));
    expect(document.scrollingElement?.scrollTop).toBe(0);
  });

  it('goes back inside the player when the player is no longer compact', async () => {
    const [player, menu] = await paged();
    const list = popup(menu);
    inner(menu).click();
    await expect.poll(() => list.hidden).toBe(false);
    expect(list.parentElement).toBe(drawer(menu));
    player.setAttribute('layout', 'regular');
    await expect.poll(() => drawer(menu)).toBeNull();
    expect(list.hidden).toBe(false);
    expect(list.parentNode).toBe(menu.shadowRoot);
    expect(getComputedStyle(list).position).toBe('absolute');
  });

  it("follows the menu's own drawer over the player's", async () => {
    const [player, menu] = await paged();
    // A second menu in the same bar, with no attribute of its own.
    const other = document.createElement('mbx-speed-menu');
    bar(player)?.append(other);
    await expect.poll(() => other.getAttribute('layout')).toBe('compact');
    // Off on the menu, on for the player: this menu stays inside the player.
    menu.setAttribute('drawer', 'off');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    expect(drawer(menu)).toBeNull();
    expect(getComputedStyle(popup(menu)).position).toBe('absolute');
    inner(menu).click();
    // On for the menu alone: it shows over the page, and the others do not.
    player.removeAttribute('drawer');
    menu.setAttribute('drawer', '');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    expect(popup(menu).parentElement).toBe(drawer(menu));
    inner(menu).click();
    inner(other).click();
    await expect.poll(() => popup(other).hidden).toBe(false);
    expect(drawer(other)).toBeNull();
    // Off on the player keeps every menu inside it.
    inner(other).click();
    menu.removeAttribute('drawer');
    player.setAttribute('drawer', 'off');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    expect(drawer(menu)).toBeNull();
  });

  it('stays inside the player without the attribute, and on a player that is not compact', async () => {
    const [player, menu] = await paged();
    player.removeAttribute('drawer');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    expect(drawer(menu)).toBeNull();
    inner(menu).click();
    player.setAttribute('drawer', '');
    player.setAttribute('layout', 'regular');
    await expect.poll(() => menu.getAttribute('layout')).toBe('regular');
    inner(menu).click();
    await expect.poll(() => popup(menu).hidden).toBe(false);
    expect(drawer(menu)).toBeNull();
  });
});

describe('the speed menu', () => {
  it("offers the rates, marks the video's own, and writes a choice back", async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    expect(items(menu).map((item) => item.textContent)).toEqual([
      '0.5×',
      '0.75×',
      'Normal',
      '1.25×',
      '1.5×',
      '2×',
    ]);
    expect(items(menu).find((item) => item.getAttribute('aria-checked') === 'true')?.value).toBe(
      '1',
    );
    items(menu)
      .find((item) => item.value === '1.5')
      ?.click();
    await once(player.media, 'ratechange');
    expect(player.media.playbackRate).toBe(1.5);
    expect(items(menu).find((item) => item.getAttribute('aria-checked') === 'true')?.value).toBe(
      '1.5',
    );
  });

  it('takes the rates and the words from the attributes, and lists a rate of its own', async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    menu.setAttribute('rates', '1 2 4');
    menu.setAttribute('label-normal', 'Normal (1×)');
    menu.setAttribute('label', 'Velocitat');
    expect(items(menu).map((item) => item.textContent)).toEqual(['Normal (1×)', '2×', '4×']);
    expect(inner(menu).getAttribute('aria-label')).toBe('Velocitat');
    player.media.playbackRate = 3;
    await once(player.media, 'ratechange');
    expect(items(menu).map((item) => item.value)).toEqual(['1', '2', '4', '3']);
  });

  it('holds the rate in force in its value part, in the words of its row, for a page to show', async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    const value = inside(menu, 'value');
    const checked = () =>
      items(menu).find((item) => item.getAttribute('aria-checked') === 'true')?.textContent;
    expect(inner(menu).contains(value)).toBe(true);
    expect(value.textContent).toBe('Normal');
    // Not displayed until a rule of the page displays it.
    expect(getComputedStyle(value).display).toBe('none');
    const style = document.createElement('style');
    style.textContent = 'mbx-speed-menu::part(value) { display: block; }';
    document.body.append(style);
    expect(getComputedStyle(value).display).toBe('block');

    // A choice in the menu, then a rate from script that the menu does not list.
    items(menu)
      .find((item) => item.value === '1.5')
      ?.click();
    await once(player.media, 'ratechange');
    expect(value.textContent).toBe('1.5×');
    player.media.playbackRate = 3;
    await once(player.media, 'ratechange');
    expect(value.textContent).toBe('3×');
    expect(value.textContent).toBe(checked());

    // The word for one: the page's, else the language's.
    player.media.playbackRate = 1;
    await once(player.media, 'ratechange');
    menu.setAttribute('label-normal', '1×');
    expect(value.textContent).toBe('1×');
    menu.removeAttribute('label-normal');
    const languages = { ar, ca, de, es, fr, hi, it: italian, ja, ko, pt, zh };
    for (const [language, words] of Object.entries(languages)) {
      MatteboxPlayerElement.addLocale(language, words);
      player.setAttribute('lang', language);
      await expect.poll(() => value.textContent).toBe(words.speedNormal);
      expect(value.textContent).toBe(checked());
      // The name is the menu's alone, so the rate is not said after it.
      expect(inner(menu).getAttribute('aria-label')).toBe(words.speed);
    }
  });
});

describe('the menu primitive, through the speed menu', () => {
  it('names the button and the items the way a menu is named, and carries open while it shows', async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    const button = inner(menu);
    expect(button.getAttribute('aria-haspopup')).toBe('menu');
    expect(button.getAttribute('aria-expanded')).toBe('false');
    expect(popup(menu).getAttribute('role')).toBe('menu');
    expect(popup(menu).getAttribute('aria-label')).toBe('Playback speed');
    expect(items(menu).map((item) => item.getAttribute('role'))).toEqual(
      Array(6).fill('menuitemradio'),
    );
    expect(items(menu)[2]?.getAttribute('part')?.split(' ')).toContain('checked');
    // One tab stop: the checked item.
    expect(items(menu).map((item) => item.tabIndex)).toEqual([-1, -1, 0, -1, -1, -1]);

    button.click();
    expect(popup(menu).hidden).toBe(false);
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(menu.hasAttribute('open')).toBe(true);
    expect(menu.shadowRoot?.activeElement).toBe(items(menu)[2]);
  });

  it('moves with the arrows, chooses on click and stays open, and closes on Escape, its button or a pointer elsewhere', async () => {
    const player = await ready(10);
    const menu = control(player, 'mbx-speed-menu');
    const button = inner(menu);
    const focused = () => menu.shadowRoot?.activeElement ?? null;
    button.click();
    press(popup(menu), 'ArrowDown');
    expect(focused()).toBe(items(menu)[3]);
    press(popup(menu), 'End');
    expect(focused()).toBe(items(menu)[5]);
    press(popup(menu), 'ArrowDown');
    expect(focused()).toBe(items(menu)[0]);
    (focused() as HTMLButtonElement).click();
    await once(player.media, 'ratechange');
    expect(player.media.playbackRate).toBe(0.5);
    // A choice leaves the menu open: the check moves, and the focus stays on the item chosen.
    expect(popup(menu).hidden).toBe(false);
    expect(menu.hasAttribute('open')).toBe(true);
    expect(items(menu)[0]?.getAttribute('aria-checked')).toBe('true');
    expect(focused()).toBe(items(menu)[0]);
    // The viewer may choose again at once.
    items(menu)[2]?.click();
    await once(player.media, 'ratechange');
    expect(player.media.playbackRate).toBe(1);
    expect(popup(menu).hidden).toBe(false);

    // The button closes it.
    button.click();
    expect(popup(menu).hidden).toBe(true);

    button.click();
    press(popup(menu), 'Escape');
    expect(popup(menu).hidden).toBe(true);
    expect(focused()).toBe(button);

    button.click();
    expect(popup(menu).hidden).toBe(false);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(popup(menu).hidden).toBe(true);
  });

  it('holds the bar while open', async () => {
    const player = await ready(10);
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    await player.media.play();
    inner(control(player, 'mbx-speed-menu')).click();
    vi.advanceTimersByTime(IDLE_MS * 2);
    expect(idle(player)).toBe(false);
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    vi.advanceTimersByTime(IDLE_MS);
    expect(idle(player)).toBe(true);
  });
});

/** An engine with tracks, and what the bar's controls read besides. */
function tracksEngine(
  listed: ReadonlyArray<{
    id: string;
    contentType: string;
    name?: string;
    lang?: string;
    role?: string;
    roles?: readonly string[];
    forced?: boolean;
    characteristics?: readonly string[];
    instreamId?: string;
    /** False for a track the engine cannot play, such as AC-3 audio in a browser without it. */
    playable?: boolean;
    renditions?: ReadonlyArray<{ channels?: number; audioObjects?: string }>;
  }>,
): Mattebox & { active: string | null; chosen: string[] } {
  const available = listed.map((track) => ({ renditions: [], ...track }));
  const typed = (contentType: string) => {
    const own = available.filter((track) => track.contentType === contentType);
    return {
      // As the engine: neither a track it cannot play nor an I-frame track.
      available: own.filter((track) => track.playable !== false && track.role !== 'trick'),
      get active() {
        return own.find((track) => track.id === fake.active) ?? null;
      },
      select(id: string): void {
        fake.chosen.push(id);
        fake.active = id;
      },
      off(): void {
        fake.chosen.push('off');
        fake.active = null;
      },
    };
  };
  const fake = {
    active: null as string | null,
    chosen: [] as string[],
    on: () => () => undefined,
    quality: { renditions: [], selectable: [], pinned: null, playing: null, auto() {}, pin() {} },
    stats: { snapshot: () => ({ scheduling: { bufferGoal: 30 } }) },
    tracks: {
      all: available,
      video: typed('video'),
      audio: typed('audio'),
      text: typed('text'),
    },
  };
  return fake as unknown as Mattebox & { active: string | null; chosen: string[] };
}

describe('the subtitles menu over a stubbed session', () => {
  const tracks = [
    { id: 'a-en', contentType: 'audio', lang: 'en', role: 'main' },
    { id: 't-en', contentType: 'text', lang: 'en' },
  ];

  it('offers off and the tracks under the title, and a settings page behind them', async () => {
    const engine = tracksEngine(tracks);
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-subtitles-menu');
    expect(menu.hidden).toBe(false);
    expect(shown(menu)).toBe('icon-off');
    const labels = () =>
      [...(menu.shadowRoot?.querySelectorAll('[part~="section-label"]') ?? [])].map(
        (node) => node.textContent,
      );
    // The title names the list, so the tracks carry no heading of their own.
    expect(menu.shadowRoot?.querySelector('[part~="title"]')?.textContent).toBe(
      inner(menu).getAttribute('aria-label'),
    );
    expect(labels()).toEqual([]);
    expect(items(menu).map((item) => item.textContent)).toEqual(['Off', 'English', 'Settings']);
    expect(items(menu)[2]?.getAttribute('aria-haspopup')).toBe('menu');

    inner(menu).click();
    items(menu)[1]?.click();
    expect(engine.chosen).toEqual(['t-en']);
    expect(shown(menu)).toBe('icon-on');
    expect(popup(menu).hidden).toBe(false);

    // The Settings page has a Back at its top and an item per look, with the value chosen.
    items(menu)[2]?.click();
    expect(menu.shadowRoot?.querySelector('[part~="title"]')).toBeNull();
    expect(items(menu)[0]?.getAttribute('part')?.split(' ')).toContain('back-item');
    expect(items(menu)[0]?.getAttribute('aria-label')).toBe('Back from Settings');
    const detail = (index: number) =>
      items(menu)[index]?.querySelector('[part~="item-detail"]')?.textContent;
    expect([detail(1), detail(2)]).toEqual(['Medium', 'Dark']);
    expect(items(menu)[1]?.querySelector('svg')).not.toBeNull();
    const item = (group: string, value: string) =>
      items(menu).find(
        (node) =>
          node.getAttribute('part')?.split(' ').includes(`${group}-item`) && node.value === value,
      );
    // Each look opens a page of its choices.
    items(menu)[1]?.click();
    expect(items(menu)[0]?.getAttribute('aria-label')).toBe('Back from Size');
    expect(item('size', 'medium')?.getAttribute('aria-checked')).toBe('true');
    item('size', 'large')?.click();
    expect(player.getAttribute('subtitle-size')).toBe('large');
    // A choice leaves the menu open on the page it was made on, with the check moved.
    expect(popup(menu).hidden).toBe(false);
    expect(items(menu)[0]?.getAttribute('aria-label')).toBe('Back from Size');
    expect(item('size', 'large')?.getAttribute('aria-checked')).toBe('true');
    // Back to the Settings page, which shows the choice.
    items(menu)[0]?.click();
    expect(detail(1)).toBe('Large');
    items(menu)[2]?.click();
    expect(item('background', 'dark')?.getAttribute('aria-checked')).toBe('true');
    item('background', 'none')?.click();
    expect(player.getAttribute('subtitle-background')).toBe('none');
  });

  it('draws the items a child adds after Off, one choice checked among them all', async () => {
    const engine = tracksEngine(tracks);
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-subtitles-menu');
    const texts = (): Array<string | null> => items(menu).map((item) => item.textContent);
    expect(texts()).toEqual(['Off', 'English', 'Settings']);
    const child = menuChild();
    const calls: string[] = [];
    let on = false;
    const badge = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    child.addition = () => ({
      items: [
        {
          value: 'spoken',
          label: 'Spoken',
          badges: [{ label: 'By a machine', glyph: () => badge }],
        },
      ],
      value: on ? 'spoken' : null,
      onSelect: (value) => {
        calls.push(`select ${value}`);
        on = true;
      },
      active: on,
      clear: () => {
        calls.push('clear');
        on = false;
      },
    });
    // A child that comes is read at once.
    menu.append(child);
    // The badge keeps its words in the item, for a screen reader, after the name.
    await expect.poll(texts).toEqual(['Off', 'SpokenBy a machine', 'English', 'Settings']);
    expect(items(menu)[1]?.querySelector('[part~="item-badge"] svg')).toBe(badge);
    expect(items(menu)[1]?.getAttribute('part')?.split(' ')).toContain('track-item');
    // Choosing it turns the track off, and the child gets its own value.
    inner(menu).click();
    items(menu)[1]?.click();
    expect(calls).toEqual(['select spoken']);
    expect(engine.chosen).toEqual(['off']);
    // The child says its answer changed, and the menu draws again.
    child.changed();
    expect(items(menu)[1]?.getAttribute('aria-checked')).toBe('true');
    expect(items(menu)[0]?.getAttribute('aria-checked')).toBe('false');
    expect(shown(menu)).toBe('icon-on');
    // Choosing a track clears the child.
    inner(menu).click();
    items(menu)[2]?.click();
    expect(calls).toEqual(['select spoken', 'clear']);
    expect(engine.chosen).toEqual(['off', 't-en']);
    // The event stays in the menu.
    let escaped = false;
    player.addEventListener('menuchange', () => {
      escaped = true;
    });
    child.changed();
    expect(escaped).toBe(false);
    // A child that adds nothing, and a child that goes, leave the menu its own.
    child.addition = () => null;
    child.changed();
    expect(texts()).toEqual(['Off', 'English', 'Settings']);
    child.remove();
    await expect.poll(texts).toEqual(['Off', 'English', 'Settings']);
  });

  it('clears the other children before it turns the track off for a child', async () => {
    const engine = tracksEngine(tracks);
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-subtitles-menu');
    const spoken = menuChild();
    spoken.addition = () => ({
      items: [{ value: 'spoken', label: 'Spoken' }],
      value: null,
      onSelect: () => {},
      active: false,
      clear: () => {},
    });
    // A child that changes how the track reads, as a translation does: it follows the track.
    const follower = menuChild();
    const seen: string[][] = [];
    follower.addition = () => ({
      active: false,
      clear: () => {
        seen.push([...engine.chosen]);
      },
    });
    menu.append(spoken, follower);
    await expect.poll(() => items(menu).length).toBe(4);
    inner(menu).click();
    items(menu)[1]?.click();
    // The follower was cleared while the track still showed, so it never saw its track go.
    expect(seen).toEqual([[]]);
    expect(engine.chosen).toEqual(['off']);
  });

  it('draws the lists and links a child adds after the tracks, before the settings', async () => {
    const engine = tracksEngine(tracks);
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-subtitles-menu');
    const texts = (): Array<string | null> => items(menu).map((item) => item.textContent);
    const calls: string[] = [];
    let chosen: string | null = null;
    const list = menuChild();
    list.addition = () => ({
      entries: [
        {
          name: 'dubbed',
          label: 'Dubbed',
          items: [{ value: 'de', label: 'German', ...(chosen === 'de' ? { detail: '40%' } : {}) }],
          value: chosen,
          onSelect: (value) => {
            calls.push(`list ${value}`);
            chosen = value;
          },
        },
        {
          name: 'more',
          label: 'More',
          entries: [
            {
              name: 'all',
              label: 'All',
              hideLabel: true,
              items: [
                { value: 'de', label: 'German' },
                { value: 'ja', label: 'Japanese' },
              ],
              value: chosen,
              onSelect: (value) => {
                calls.push(`page ${value}`);
                chosen = value;
              },
            },
          ],
        },
      ],
      active: chosen !== null,
      clear: () => {
        calls.push('list clear');
        chosen = null;
      },
    });
    const other = menuChild();
    other.addition = () => ({
      items: [{ value: 'x', label: 'Other' }],
      value: null,
      active: false,
      clear: () => {
        calls.push('other clear');
      },
    });
    menu.append(list, other);
    await expect.poll(texts).toEqual(['Off', 'Other', 'English', 'German', 'More', 'Settings']);
    expect(menu.shadowRoot?.querySelector('[part~="dubbed-label"]')?.textContent).toBe('Dubbed');
    expect(items(menu)[4]?.getAttribute('aria-haspopup')).toBe('menu');
    // The link opens its page, with a Back at its top.
    inner(menu).click();
    items(menu)[4]?.click();
    expect(texts()).toEqual(['More', 'German', 'Japanese']);
    expect(items(menu)[0]?.getAttribute('aria-label')).toBe('Back from More');
    // Choosing in a child's list clears the other children, and leaves the track alone.
    items(menu)[2]?.click();
    expect(calls).toEqual(['other clear', 'page ja']);
    expect(engine.chosen).toEqual([]);
    inner(menu).click();
    items(menu)[3]?.click();
    expect(calls).toEqual(['other clear', 'page ja', 'other clear', 'list de']);
    list.changed();
    // While a child's choice is in force, the track that shows is not checked.
    engine.active = 't-en';
    list.changed();
    expect(items(menu)[3]?.getAttribute('aria-checked')).toBe('true');
    expect(items(menu)[3]?.querySelector('[part~="item-detail"]')?.textContent).toBe('40%');
    expect(items(menu)[2]?.getAttribute('aria-checked')).toBe('false');
    expect(shown(menu)).toBe('icon-on');
    // Choosing the menu's own item clears every child.
    inner(menu).click();
    items(menu)[0]?.click();
    expect(calls.slice(4)).toEqual(['list clear', 'other clear']);
    expect(engine.chosen).toEqual(['off']);
  });

  it('shows with a child alone, when the stream has no subtitles', async () => {
    const engine = tracksEngine([{ id: 'a-en', contentType: 'audio', lang: 'en', role: 'main' }]);
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-subtitles-menu');
    expect(menu.hidden).toBe(true);
    const child = menuChild();
    child.addition = () => ({
      items: [{ value: 'spoken', label: 'Spoken' }],
      value: null,
      active: false,
      clear: () => {},
    });
    menu.append(child);
    await expect.poll(() => menu.hidden).toBe(false);
    expect(items(menu).map((item) => item.textContent)).toEqual(['Off', 'Spoken', 'Settings']);
  });

  it('reads a child of any menu: the speed menu draws a list after its rates', async () => {
    const player = await over([fakeHandler(tracksEngine(tracks))]);
    const menu = control(player, 'mbx-speed-menu');
    const before = items(menu).length;
    const child = menuChild();
    let picked = '';
    child.addition = () => ({
      entries: [
        {
          name: 'pitch',
          label: 'Pitch',
          items: [{ value: 'kept', label: 'Kept' }],
          value: null,
          onSelect: (value) => {
            picked = value;
          },
        },
      ],
      active: false,
      clear: () => {},
    });
    menu.append(child);
    await expect.poll(() => items(menu).length).toBe(before + 1);
    expect(items(menu)[before]?.textContent).toBe('Kept');
    inner(menu).click();
    items(menu)[before]?.click();
    expect(picked).toBe('kept');
  });

  it('reads a size the page set in markup, and every word from the attributes', async () => {
    const engine = tracksEngine(tracks);
    const player = await over([fakeHandler(engine)], { 'subtitle-size': 'xlarge' });
    const menu = control(player, 'mbx-subtitles-menu');
    menu.setAttribute('label-off', 'Cap');
    menu.setAttribute('label-settings', 'Opcions');
    menu.setAttribute('label-xlarge', 'Molt gran');
    menu.setAttribute('label-back', 'Torna de {page}');
    expect(items(menu).map((item) => item.textContent)).toEqual(['Cap', 'English', 'Opcions']);
    inner(menu).click();
    items(menu)[2]?.click();
    expect(items(menu)[0]?.getAttribute('aria-label')).toBe('Torna de Opcions');
    items(menu)[1]?.click();
    const checked = items(menu).find(
      (node) =>
        node.getAttribute('part')?.split(' ').includes('size-item') &&
        node.getAttribute('aria-checked') === 'true',
    );
    expect(checked?.value).toBe('xlarge');
    expect(checked?.textContent).toBe('Molt gran');
  });

  it('leaves forced tracks out, reads Off while one shows, and marks SDH', async () => {
    const engine = tracksEngine([
      { id: 'a-en', contentType: 'audio', lang: 'en' },
      {
        id: 't-en',
        contentType: 'text',
        lang: 'en',
        characteristics: [
          'public.accessibility.transcribes-spoken-dialog',
          'public.accessibility.describes-music-and-sound',
        ],
      },
      { id: 't-en-forced', contentType: 'text', lang: 'en', forced: true },
    ]);
    // The engine's forced-subtitles stage shows the forced track.
    engine.active = 't-en-forced';
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-subtitles-menu');
    expect(items(menu).map((item) => item.value)).toEqual(['off', 't-en', '']);
    expect(items(menu)[0]?.getAttribute('aria-checked')).toBe('true');
    expect(shown(menu)).toBe('icon-off');
    const badges = () =>
      [...(menu.shadowRoot?.querySelectorAll('[part~="item-badge"]') ?? [])].map(
        (node) => node.textContent,
      );
    expect(badges()).toEqual(['SDH']);
    menu.setAttribute('label-sdh', 'CC');
    expect(badges()).toEqual(['CC']);
  });

  it('marks audio description and the original language in the audio menu', async () => {
    const engine = tracksEngine([
      {
        id: 'a-en',
        contentType: 'audio',
        lang: 'en',
        characteristics: ['public.original-content'],
      },
      { id: 'a-de', contentType: 'audio', lang: 'de' },
      {
        id: 'a-en-ad',
        contentType: 'audio',
        lang: 'en',
        characteristics: ['public.accessibility.describes-video'],
      },
    ]);
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-audio-menu');
    const badges = () =>
      items(menu).map((item) =>
        [...item.querySelectorAll('[part~="item-badge"]')].map((node) => node.textContent),
      );
    expect(badges()).toEqual([['Original'], [], ['AD']]);
    menu.setAttribute('label-ad', 'AD (en)');
    menu.setAttribute('label-original', 'VO');
    expect(badges()).toEqual([['VO'], [], ['AD (en)']]);
  });

  it('names a track from the manifest, then its language, and tells twins apart', async () => {
    const engine = tracksEngine([
      { id: 'a-en-51', contentType: 'audio', lang: 'en', renditions: [{ channels: 6 }] },
      {
        id: 'a-en-20',
        contentType: 'audio',
        lang: 'en',
        role: 'main',
        renditions: [{ channels: 2 }],
      },
      { id: 'a-x', contentType: 'audio', name: 'Commentary', lang: 'en' },
      { id: 'a-und', contentType: 'audio' },
      { id: 't-en', contentType: 'text', lang: 'en', role: 'main' },
      // DASH lists every Role, and the caption role makes a track SDH.
      { id: 't-en-sdh', contentType: 'text', lang: 'en', role: 'caption', roles: ['caption'] },
    ]);
    const player = await over([fakeHandler(engine)]);
    expect(items(control(player, 'mbx-audio-menu')).map((item) => item.textContent)).toEqual([
      'English (5.1)',
      'English (Stereo)',
      'Commentary',
      'Track 4',
    ]);
    // The role "main" is left out, and the caption role reads as the SDH badge alone.
    expect(items(control(player, 'mbx-subtitles-menu')).map((item) => item.textContent)).toEqual([
      'Off',
      'English',
      'EnglishSDH',
      'Settings',
    ]);
  });

  it('leaves out a track the engine cannot play', async () => {
    const engine = tracksEngine([
      { id: 'a-en', contentType: 'audio', lang: 'en' },
      { id: 'a-de', contentType: 'audio', lang: 'de' },
      { id: 'a-ac3', contentType: 'audio', lang: 'en', playable: false },
      { id: 't-en', contentType: 'text', lang: 'en' },
      { id: 't-ttml', contentType: 'text', lang: 'de', playable: false },
    ]);
    const player = await over([fakeHandler(engine)]);
    expect(items(control(player, 'mbx-audio-menu')).map((item) => item.value)).toEqual([
      'a-en',
      'a-de',
    ]);
    expect(items(control(player, 'mbx-subtitles-menu')).map((item) => item.value)).toEqual([
      'off',
      't-en',
      '',
    ]);
  });

  it('marks closed captions carried in the video', async () => {
    const engine = tracksEngine([
      { id: 'a-en', contentType: 'audio', lang: 'en' },
      { id: 'cc:English', contentType: 'text', lang: 'en', role: 'caption', instreamId: 'CC1' },
    ]);
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-subtitles-menu');
    const badges = () =>
      [...(menu.shadowRoot?.querySelectorAll('[part~="item-badge"]') ?? [])].map(
        (node) => node.textContent,
      );
    expect(badges()).toEqual(['CC']);
    menu.setAttribute('label-cc', 'Subtítols');
    expect(badges()).toEqual(['Subtítols']);
  });

  it('hides without text tracks, and the audio menu without a choice', async () => {
    const engine = tracksEngine([{ id: 'a-en', contentType: 'audio', lang: 'en' }]);
    const player = await over([fakeHandler(engine)]);
    expect(control(player, 'mbx-subtitles-menu').hidden).toBe(true);
    expect(control(player, 'mbx-audio-menu').hidden).toBe(true);
    expect(control(player, 'mbx-quality-menu').hidden).toBe(true);
  });

  it('hides for a native session', async () => {
    const player = await custom({ muted: '', src: silence(), type: 'audio/wav' });
    await expect.poll(() => player.player?.session?.handler).toBe('native');
    expect(control(player, 'mbx-subtitles-menu').hidden).toBe(true);
    expect(control(player, 'mbx-audio-menu').hidden).toBe(true);
    expect(control(player, 'mbx-quality-menu').hidden).toBe(true);
    expect(control(player, 'mbx-speed-menu').hidden).toBe(false);
  });
});

describe('the settings menu', () => {
  const tracks = [
    { id: 'a-en', contentType: 'audio', lang: 'en', role: 'main' },
    { id: 't-en', contentType: 'text', lang: 'en' },
  ];
  const FOLDED = ['mbx-subtitles-menu', 'mbx-audio-menu', 'mbx-quality-menu', 'mbx-speed-menu'];

  /** A player over `engine` whose bar holds a settings menu with `tags` inside. */
  async function folded(
    engine: Mattebox,
    tags: readonly string[] = FOLDED,
    attributes: Readonly<Record<string, string>> = {},
  ): Promise<[MatteboxPlayerElement, MbxSettingsMenu]> {
    const player = build([fakeHandler(engine)], {
      controls: 'custom',
      layout: 'regular',
      src: SOURCE,
      muted: '',
      ...attributes,
    });
    const settings = document.createElement('mbx-settings-menu');
    settings.append(...tags.map((tag) => document.createElement(tag)));
    const root = document.createElement('mbx-control-bar');
    root.append(
      document.createElement('mbx-play-button'),
      document.createElement('mbx-spacer'),
      settings,
      document.createElement('mbx-fullscreen-button'),
    );
    player.append(root);
    player.style.width = '800px';
    await settled();
    await expect.poll(() => player.engine).not.toBeNull();
    await media(player.media).metadata(10);
    await settled();
    return [player, settings];
  }

  const texts = (menu: HTMLElement): Array<string | null> =>
    items(menu).map((item) => item.textContent);
  const parts = (item: HTMLElement | undefined): string[] =>
    item?.getAttribute('part')?.split(' ') ?? [];
  const row = (menu: HTMLElement, name: string): HTMLButtonElement => {
    const found = items(menu).find((item) => parts(item).includes(`${name}-item`));
    if (found === undefined) throw new Error(`no ${name} row`);
    return found;
  };

  it('draws a link for each menu inside, with its name, its glyph and its choice', async () => {
    const [player, settings] = await folded(tracksEngine(tracks));
    expect(settings.hidden).toBe(false);
    expect(inner(settings).getAttribute('aria-label')).toBe('Settings');
    // One audio track and no rendition: the audio and quality menus have nothing to offer.
    expect(texts(settings)).toEqual(['SubtitlesOff', 'Playback speedNormal']);
    const speed = row(settings, 'speed');
    expect(parts(speed)).toEqual(expect.arrayContaining(['item', 'page-item', 'glyph-item']));
    expect(speed.getAttribute('role')).toBe('menuitem');
    expect(speed.getAttribute('aria-haspopup')).toBe('menu');
    expect(speed.querySelector('[part~="item-detail"]')?.textContent).toBe('Normal');
    // The link carries the glyph of the menu's own button.
    expect(speed.querySelector('svg path')?.getAttribute('d')).toBe(
      fallbackGlyph(control(player, 'mbx-speed-menu'), 'icon-default'),
    );
    expect(speed.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true');
    // The menus inside draw nothing themselves: their buttons are out of the page.
    for (const tag of FOLDED) {
      expect(inner(player.querySelector(tag) as HTMLElement).getClientRects().length).toBe(0);
    }
    // No empty list of its own before the links.
    expect(settings.shadowRoot?.querySelector('[part~="section"]')).toBeNull();
  });

  it('starts a link at the edge of the row, since the page has no dot to leave room for', async () => {
    const [, settings] = await folded(tracksEngine(tracks));
    const style = getComputedStyle(row(settings, 'speed'));
    // 1em, and not the gutter a row of a list keeps for its dot.
    expect(Number.parseFloat(style.paddingLeft)).toBeCloseTo(Number.parseFloat(style.fontSize), 1);
  });

  it('names the chapters on their link, and not the chapter that plays', async () => {
    const all = ['A long title of the first part', 'The second part'].map((title, i) => ({
      id: String(i),
      start: i * 4,
      end: i * 4 + 4,
      title,
    }));
    const chapters: ChaptersApi = {
      load: () => Promise.resolve(all.length),
      set: () => all.length,
      at: () => null,
      all,
      source: 'app',
    };
    const [, settings] = await folded(fakeEngine({ chapters }), [
      'mbx-chapters-menu',
      'mbx-speed-menu',
    ]);
    inner(settings).click();
    const link = row(settings, 'chapters');
    // The seek bar names the chapter that plays: the link has no detail.
    expect(link.textContent).toBe('Chapters');
    expect(link.querySelector('[part~="item-detail"]')).toBeNull();
    // The page still checks the chapter that plays.
    link.click();
    expect(
      items(settings).find((item) => item.getAttribute('aria-checked') === 'true')?.value,
    ).toBe('0');
  });

  it('cuts a long choice on a link, and keeps the name of a language whole', async () => {
    const long = 'A name from the stream that is far too long for a row';
    for (const [name, cut] of [
      [long, true],
      ['Norwegian Bokmål', false],
    ] as const) {
      const engine = tracksEngine([{ id: 't-1', contentType: 'text', name }]);
      engine.active = 't-1';
      const [, settings] = await folded(engine, ['mbx-subtitles-menu', 'mbx-speed-menu']);
      inner(settings).click();
      const detail = row(settings, 'subtitles').querySelector(
        '[part~="item-detail"]',
      ) as HTMLElement;
      // The whole name is in the row for a screen reader, and the ellipsis is drawn.
      expect(detail.textContent).toBe(name);
      expect(detail.scrollWidth > detail.clientWidth).toBe(cut);
    }
  });

  it('opens over the page from a player of one row, as any menu does, and its pages with it', async () => {
    const [player, settings] = await folded(tracksEngine(tracks));
    player.media.style.aspectRatio = 'auto';
    player.media.style.height = '0';
    (bar(player) as HTMLElement).style.position = 'static';
    await laidOut();
    expect(player.getBoundingClientRect().height).toBeLessThan(150);
    inner(settings).click();
    await expect.poll(() => popup(settings).hidden).toBe(false);
    const under = (): void => {
      const list = popup(settings).getBoundingClientRect();
      expect(list.height).toBeGreaterThan(96);
      expect(list.top).toBeGreaterThanOrEqual(inner(settings).getBoundingClientRect().bottom);
      expect(list.bottom).toBeLessThanOrEqual(document.documentElement.clientHeight);
    };
    under();
    row(settings, 'speed').click();
    expect(texts(settings).slice(0, 2)).toEqual(['Playback speed', '0.5×']);
    under();
  });

  it("opens a menu's page with a Back, keeps it open on a choice, and shows the choice on the link", async () => {
    const [player, settings] = await folded(tracksEngine(tracks));
    const focused = () => settings.shadowRoot?.activeElement ?? null;
    inner(settings).click();
    expect(settings.hasAttribute('open')).toBe(true);
    expect(focused()).toBe(items(settings)[0]);
    row(settings, 'speed').click();
    expect(items(settings)[0]?.getAttribute('aria-label')).toBe('Back from Playback speed');
    expect(focused()).toBe(items(settings)[0]);
    expect(texts(settings).slice(1)).toEqual(['0.5×', '0.75×', 'Normal', '1.25×', '1.5×', '2×']);
    const rate = (value: string) => items(settings).find((item) => item.value === value);
    rate('1.5')?.focus();
    rate('1.5')?.click();
    await once(player.media, 'ratechange');
    expect(player.media.playbackRate).toBe(1.5);
    // The page stays, the check moves, and the focus stays on the item chosen.
    await expect.poll(() => rate('1.5')?.getAttribute('aria-checked')).toBe('true');
    expect(items(settings)[0]?.getAttribute('aria-label')).toBe('Back from Playback speed');
    expect(popup(settings).hidden).toBe(false);
    expect(focused()).toBe(rate('1.5'));
    // Escape goes back a page, where the link shows the choice, then closes the menu.
    press(popup(settings), 'Escape');
    expect(row(settings, 'speed').querySelector('[part~="item-detail"]')?.textContent).toBe('1.5×');
    expect(popup(settings).hidden).toBe(false);
    press(popup(settings), 'Escape');
    expect(popup(settings).hidden).toBe(true);
    expect(focused()).toBe(inner(settings));
    // The menu opens on its first page again.
    inner(settings).click();
    row(settings, 'speed').click();
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    inner(settings).click();
    expect(texts(settings)).toEqual(['SubtitlesOff', 'Playback speed1.5×']);
  });

  it('opens Data saver as a page inside the page of the quality menu, with a Back at each level', async () => {
    const quality = ladder(2160, 1080, 480);
    Object.assign(quality.renditions[1] as object, { frameRate: 60, videoRange: 'PQ' });
    const engine = { ...fakeEngine({}), quality } as unknown as Mattebox;
    const [player, settings] = await folded(engine, ['mbx-quality-menu', 'mbx-speed-menu']);
    control(player, 'mbx-quality-menu').setAttribute('saver', '');
    const detail = (name: string) =>
      row(settings, name).querySelector('[part~="item-detail"]') as HTMLElement;
    const back = () => items(settings)[0]?.getAttribute('aria-label');
    const names = () => items(settings).map(rowName);
    const pick = (name: string): void => {
      items(settings)
        .find((item) => rowName(item) === name)
        ?.click();
    };
    inner(settings).click();
    await expect.poll(() => detail('quality').textContent).toBe('Auto');

    // Settings, then Quality: the page of the menu, with the Data saver row in it.
    row(settings, 'quality').click();
    await expect.poll(names).toEqual(['Quality', 'Auto', 'Data saver', '2160p', '1080p', '480p']);
    expect(back()).toBe('Back from Quality');
    expect(detail('saver').textContent).toBe('Off');
    expect(row(settings, 'saver').querySelector('svg')).not.toBeNull();
    // The marks are glyphs here too.
    expect(
      [...(items(settings)[4]?.querySelectorAll('[part~="item-glyph"]') ?? [])].map(
        (mark) => mark.textContent,
      ),
    ).toEqual(['HD', '60', 'HDR']);

    // Quality, then Data saver: a page inside a page.
    row(settings, 'saver').click();
    expect(back()).toBe('Back from Data saver');
    expect(names()).toEqual(['Data saver', 'Off', 'Balanced', 'Strong', 'Maximum']);
    expect(settings.shadowRoot?.activeElement).toBe(items(settings)[0]);
    // The settings menu draws the amount of a level, as the quality menu does.
    const level = items(settings).find((item) => rowName(item) === 'Balanced');
    expect(level?.querySelector('[part~="item-note"]')?.textContent).toBe('up to 1.1 GB an hour');
    pick('Balanced');
    expect(player.getAttribute('saver')).toBe('balanced');
    // The ladder has 2.4 Mbps at 480p, under the cap of Balanced.
    expect(quality.constraints.get('mbx-data-saver')).toEqual({ maxBitrate: 2_500_000 });
    // The choice leaves the page open, two pages down, with the check moved.
    await expect
      .poll(() => items(settings).find((item) => item.getAttribute('aria-checked') === 'true'))
      .toBeDefined();
    expect(back()).toBe('Back from Data saver');
    expect(
      rowName(items(settings).find((item) => item.getAttribute('aria-checked') === 'true')),
    ).toBe('Balanced');

    // Back to Quality: the row says the level, whole within the width a link gives its choice.
    items(settings)[0]?.click();
    expect(back()).toBe('Back from Quality');
    expect(detail('saver').textContent).toBe('Balanced');
    expect(detail('saver').scrollWidth).toBeLessThanOrEqual(detail('saver').clientWidth);
    // A pin from here: the Quality row of the settings names it as text, marks included.
    pick('1080p');
    expect(quality.pinned).toBe('v-1080');
    // Escape goes back a page at a time, as Back does.
    row(settings, 'saver').click();
    press(popup(settings), 'Escape');
    expect(back()).toBe('Back from Quality');
    press(popup(settings), 'Escape');
    await expect.poll(() => detail('quality').textContent).toBe('1080p60 HDR');
    expect(popup(settings).hidden).toBe(false);
    press(popup(settings), 'Escape');
    expect(popup(settings).hidden).toBe(true);
  });

  it('keeps the children of a menu inside, and the pages behind it', async () => {
    const engine = tracksEngine(tracks);
    const [player, settings] = await folded(engine);
    const subtitles = control(player, 'mbx-subtitles-menu');
    const child = menuChild();
    let on = false;
    const calls: string[] = [];
    child.addition = () => ({
      items: [{ value: 'spoken', label: 'Spoken' }],
      value: on ? 'spoken' : null,
      onSelect: () => {
        calls.push('select');
        on = true;
      },
      active: on,
      clear: () => {
        calls.push('clear');
        on = false;
      },
    });
    subtitles.append(child);
    inner(settings).click();
    row(settings, 'subtitles').click();
    await expect
      .poll(() => texts(settings))
      .toEqual(['Subtitles', 'Off', 'Spoken', 'English', 'Settings']);
    // The child's item turns the track off, as in the menu on its own.
    items(settings)[2]?.click();
    expect(calls).toEqual(['select']);
    expect(engine.chosen).toEqual(['off']);
    child.changed();
    await expect.poll(() => items(settings)[2]?.getAttribute('aria-checked')).toBe('true');
    // A track clears the child.
    items(settings)[3]?.click();
    expect(calls).toEqual(['select', 'clear']);
    expect(engine.chosen).toEqual(['off', 't-en']);
    // The Settings page of the subtitles menu, then the page of a look: three pages down.
    await expect.poll(() => items(settings)[3]?.getAttribute('aria-checked')).toBe('true');
    row(settings, 'settings').click();
    expect(items(settings)[0]?.getAttribute('aria-label')).toBe('Back from Settings');
    row(settings, 'size').click();
    items(settings)
      .find((item) => item.value === 'large')
      ?.click();
    expect(player.getAttribute('subtitle-size')).toBe('large');
    await settled();
    expect(items(settings)[0]?.getAttribute('aria-label')).toBe('Back from Size');
    // Back, page by page, to the link, which shows the track and the glyph of subtitles that are on.
    items(settings)[0]?.click();
    items(settings)[0]?.click();
    items(settings)[0]?.click();
    const link = row(settings, 'subtitles');
    expect(link.querySelector('[part~="item-detail"]')?.textContent).toBe('English');
    expect(link.querySelector('svg path')?.getAttribute('d')).toBe(
      fallbackGlyph(subtitles, 'icon-on'),
    );
  });

  it('shows no link for a menu with nothing to offer, and hides while it holds nothing', async () => {
    const engine = tracksEngine([{ id: 'a-en', contentType: 'audio', lang: 'en', role: 'main' }]);
    const [player, settings] = await folded(engine, [
      'mbx-subtitles-menu',
      'mbx-audio-menu',
      'mbx-quality-menu',
    ]);
    expect(settings.hidden).toBe(true);
    expect(inner(settings).getClientRects().length).toBe(0);
    // A menu that gets something to offer brings its link, and the button with it.
    const child = menuChild();
    child.addition = () => ({
      items: [{ value: 'spoken', label: 'Spoken' }],
      value: null,
      active: false,
      clear: () => {},
    });
    control(player, 'mbx-subtitles-menu').append(child);
    await expect.poll(() => settings.hidden).toBe(false);
    expect(texts(settings)).toEqual(['SubtitlesOff']);
    child.remove();
    await expect.poll(() => settings.hidden).toBe(true);
    // A menu that comes later is read, and one that goes takes its link along.
    const speed = document.createElement('mbx-speed-menu');
    settings.append(speed);
    await expect.poll(() => texts(settings)).toEqual(['Playback speedNormal']);
    expect(settings.hidden).toBe(false);
    speed.remove();
    await expect.poll(() => settings.hidden).toBe(true);
  });

  it('follows the words of a menu inside, and takes its own', async () => {
    const [player, settings] = await folded(tracksEngine(tracks));
    const speed = control(player, 'mbx-speed-menu');
    speed.setAttribute('label', 'Velocitat');
    speed.setAttribute('label-normal', 'Normal (1×)');
    await expect.poll(() => texts(settings)).toEqual(['SubtitlesOff', 'VelocitatNormal (1×)']);
    settings.setAttribute('label', 'Opcions');
    expect(inner(settings).getAttribute('aria-label')).toBe('Opcions');
    // The page's own glyph on a menu inside is the glyph of its link.
    const own = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    own.setAttribute('slot', 'icon-default');
    own.setAttribute('viewBox', '0 0 8 8');
    speed.append(own);
    await expect
      .poll(() => row(settings, 'speed').querySelector('svg')?.getAttribute('viewBox'))
      .toBe('0 0 8 8');
  });

  it('leaves the other children alone on a choice in a menu inside any menu', async () => {
    const engine = tracksEngine(tracks);
    const player = await over([fakeHandler(engine)]);
    const subtitles = control(player, 'mbx-subtitles-menu');
    const child = menuChild();
    const calls: string[] = [];
    child.addition = () => ({
      items: [{ value: 'spoken', label: 'Spoken' }],
      value: 'spoken',
      active: true,
      clear: () => {
        calls.push('clear');
      },
    });
    // The speed menu of the bar, moved into the subtitles menu: a link after the tracks.
    subtitles.append(child, control(player, 'mbx-speed-menu'));
    await expect
      .poll(() => texts(subtitles))
      .toEqual(['Off', 'Spoken', 'English', 'Playback speedNormal', 'Settings']);
    inner(subtitles).click();
    row(subtitles, 'speed').click();
    items(subtitles)
      .find((item) => item.value === '2')
      ?.click();
    await once(player.media, 'ratechange');
    expect(player.media.playbackRate).toBe(2);
    // The speed is no choice of the subtitles menu: the child's choice stays.
    expect(calls).toEqual([]);
    expect(engine.chosen).toEqual([]);
  });

  it('runs an action a child adds, after it closed and gave its button the focus', async () => {
    const [, settings] = await folded(tracksEngine(tracks));
    const child = menuChild();
    const seen: Array<[boolean, Element | null]> = [];
    const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    child.addition = () => ({
      entries: [
        {
          name: 'panel',
          label: 'Panel',
          glyph: () => glyph,
          detail: 'Open',
          onSelect: () => {
            seen.push([popup(settings).hidden, settings.shadowRoot?.activeElement ?? null]);
          },
        },
      ],
      active: false,
      clear: () => {},
      independent: true,
    });
    settings.append(child);
    await expect
      .poll(() => texts(settings))
      .toEqual(['SubtitlesOff', 'Playback speedNormal', 'PanelOpen']);
    const action = row(settings, 'panel');
    expect(parts(action)).toEqual(expect.arrayContaining(['item', 'action-item', 'glyph-item']));
    expect(action.getAttribute('role')).toBe('menuitem');
    expect(action.hasAttribute('aria-haspopup')).toBe(false);
    expect(action.querySelector('svg')).toBe(glyph);
    inner(settings).click();
    action.click();
    expect(seen).toEqual([[true, inner(settings)]]);
    expect(settings.hasAttribute('open')).toBe(false);
  });

  it('pages inside the drawer of a compact player, and Escape goes back a page', async () => {
    const [player, settings] = await folded(tracksEngine(tracks));
    player.setAttribute('layout', 'compact');
    player.setAttribute('drawer', '');
    await expect.poll(() => settings.getAttribute('layout')).toBe('compact');
    const list = popup(settings);
    inner(settings).click();
    await expect.poll(() => list.hidden).toBe(false);
    const dialog = settings.shadowRoot?.querySelector<HTMLDialogElement>('dialog[part~="drawer"]');
    expect(dialog?.matches(':modal')).toBe(true);
    expect(list.parentElement).toBe(dialog);
    // The first row of a compact menu is the way out, then the links.
    expect(texts(settings)).toEqual(['Settings', 'SubtitlesOff', 'Playback speedNormal']);
    row(settings, 'speed').click();
    expect(items(settings)[0]?.getAttribute('aria-label')).toBe('Back from Playback speed');
    expect(list.parentElement).toBe(dialog);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => texts(settings)[0]).toBe('Settings');
    expect(list.hidden).toBe(false);
    await userEvent.keyboard('{Escape}');
    await expect.poll(() => list.hidden).toBe(true);
    expect(settings.shadowRoot?.activeElement).toBe(inner(settings));
  });

  it('is a button in the bar like any menu, and a menu moved out of it is a button again', async () => {
    const [player, settings] = await folded(tracksEngine(tracks));
    const speed = control(player, 'mbx-speed-menu');
    settings.before(speed);
    await expect.poll(() => texts(settings)).toEqual(['SubtitlesOff']);
    expect(inner(speed).getClientRects().length).toBe(1);
    expect(texts(speed)).toEqual(['0.5×', '0.75×', 'Normal', '1.25×', '1.5×', '2×']);
    // The settings menu leaves the row with the subtitles menu, at their priority.
    await laidOut();
    expect(collapsed(player)).toEqual([]);
    player.style.width = '150px';
    await laidOut();
    expect(collapsed(player)).toEqual(['mbx-speed-menu', 'mbx-settings-menu']);
  });

  it('loses the links of the menus a device takes from the bar, and gets them back', async () => {
    // The player suspends the engine of the page for the time of the cast.
    const engine = Object.assign(tracksEngine(tracks), { suspend: () => {}, resume: () => {} });
    const [player, settings] = await folded(engine);
    expect(texts(settings)).toEqual(['SubtitlesOff', 'Playback speedNormal']);
    // A device that plays nothing, in the video's place.
    const device = Object.assign(new EventTarget(), {
      currentTime: 0,
      duration: 10,
      paused: true,
      ended: false,
      volume: 1,
      muted: false,
      seekable: { length: 0, start: () => 0, end: () => 0 },
      play: () => Promise.resolve(),
      pause: () => {},
    });
    const end = player.cast({
      target: { kind: 'chromecast', name: 'Living room' },
      media: device,
      load: () => Promise.resolve(),
      stop: () => {},
    });
    // The speed and the subtitles of the page change nothing on the device: no link, so no button.
    await expect.poll(() => texts(settings)).toEqual([]);
    expect(settings.hidden).toBe(true);
    end();
    await expect.poll(() => texts(settings)).toEqual(['SubtitlesOff', 'Playback speedNormal']);
    expect(settings.hidden).toBe(false);
  });

  it('leaves its links alone while a clock ticks under a menu that has nothing new', async () => {
    const [player, settings] = await folded(tracksEngine(tracks), [
      'mbx-chapters-menu',
      'mbx-quality-menu',
      'mbx-speed-menu',
    ]);
    inner(settings).click();
    const link = row(settings, 'speed');
    // The chapters and quality menus read the clock. A tick that changes nothing draws nothing.
    for (let i = 0; i < 3; i += 1) {
      tickClock(player);
      await settled();
    }
    expect(row(settings, 'speed')).toBe(link);
  });
});

describe('the video menu', () => {
  it('lists one entry per version, named from the kind, apart from the quality', async () => {
    const engine = tracksEngine([
      { id: 'a-de', contentType: 'audio', lang: 'de' },
      // The same picture in two codecs is one version.
      { id: 'v-avc', contentType: 'video', role: 'main' },
      { id: 'v-hevc', contentType: 'video', role: 'main' },
      { id: 'v-sign', contentType: 'video', role: 'sign', roles: ['sign'], lang: 'sgg' },
      { id: 'v-trick', contentType: 'video', role: 'trick' },
      { id: 'v-av1', contentType: 'video', name: 'Angle', role: 'alternate', playable: false },
    ]);
    engine.active = 'v-hevc';
    const player = await over([fakeHandler(engine)]);
    const menu = control(player, 'mbx-video-menu');
    expect(menu.hidden).toBe(false);
    expect(items(menu).map((item) => [item.value, item.textContent])).toEqual([
      ['v-hevc', 'Main'],
      ['v-sign', 'Sign language'],
    ]);
    expect(items(menu)[0]?.getAttribute('aria-checked')).toBe('true');
    menu.setAttribute('label-sign', 'Gebärdensprache');
    expect(items(menu)[1]?.textContent).toBe('Gebärdensprache');
    inner(menu).click();
    items(menu)[1]?.click();
    expect(engine.chosen).toEqual(['v-sign']);
  });

  it('hides with one version of the picture', async () => {
    const engine = tracksEngine([
      { id: 'v-avc', contentType: 'video', role: 'main' },
      { id: 'v-hevc', contentType: 'video', role: 'main' },
    ]);
    const player = await over([fakeHandler(engine)]);
    expect(control(player, 'mbx-video-menu').hidden).toBe(true);
  });

  it('plays a version at its own URL from the same position, and goes back', async () => {
    const loads: string[] = [];
    const handler: Handler = {
      name: 'fake',
      canHandle: () => 'probably',
      handle: (source) => {
        loads.push(source.url);
        return Promise.resolve({
          handler: 'fake',
          engine: tracksEngine([{ id: 'v', contentType: 'video' }]),
          dispose: () => Promise.resolve(),
        });
      },
    };
    const player = build([handler], { controls: 'custom', src: SOURCE });
    const version = document.createElement('mbx-video-track');
    version.setAttribute('src', 'https://cdn.test/sign');
    version.setAttribute('kind', 'sign');
    version.setAttribute('srclang', 'sgg');
    player.append(version, ...compose());
    await settled();
    await expect.poll(() => player.engine).not.toBeNull();
    const fake = media(player.media);
    await fake.metadata(60);
    player.media.currentTime = 20;
    const menu = control(player, 'mbx-video-menu');
    expect(items(menu).map((item) => [item.value, item.textContent])).toEqual([
      ['v', 'Main'],
      ['source:0', 'Sign language'],
    ]);

    inner(menu).click();
    items(menu)[1]?.click();
    expect(player.videoSource?.url).toBe('https://cdn.test/sign');
    await expect.poll(() => loads).toEqual([SOURCE, 'https://cdn.test/sign']);
    await fake.metadata(60);
    expect(player.media.currentTime).toBe(20);
    // On the version, the menu offers the way back instead of its tracks.
    expect(items(menu).map((item) => item.value)).toEqual(['source:', 'source:0']);
    expect(items(menu)[1]?.getAttribute('aria-checked')).toBe('true');
    // A retry on the version loads the version again, not the source.
    player.retry();
    await expect.poll(() => loads.length).toBe(3);
    expect(loads[2]).toBe('https://cdn.test/sign');
    expect(player.videoSource?.url).toBe('https://cdn.test/sign');

    inner(menu).click();
    items(menu)[0]?.click();
    expect(player.videoSource).toBeNull();
    await expect.poll(() => loads.length).toBe(4);
    expect(loads[3]).toBe(SOURCE);
    // A new source is a programme of its own, without the versions.
    player.setAttribute('src', 'https://cdn.test/other');
    player.querySelector('mbx-video-track')?.remove();
    await expect.poll(() => loads.length).toBe(5);
    expect(player.videoSources).toEqual([]);
  });
});

describe('a version on a native session', () => {
  it('starts where the source was, and ends the switch', async () => {
    // A real video: the order of its `emptied` and `loadedmetadata` is what this is about.
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    for (const [name, value] of Object.entries({
      controls: 'custom',
      muted: '',
      src: silence(4),
      type: 'audio/wav',
    })) {
      player.setAttribute(name, value);
    }
    const version = document.createElement('mbx-video-track');
    version.setAttribute('src', silence(4));
    version.setAttribute('type', 'audio/wav');
    version.setAttribute('kind', 'sign');
    player.append(version);
    document.body.append(player);
    await expect.poll(() => player.player?.session?.handler).toBe('native');
    await expect.poll(() => player.media.readyState).toBeGreaterThan(0);
    player.media.currentTime = 2;
    await expect.poll(() => player.media.currentTime).toBe(2);

    const sign = player.videoSources[0];
    if (sign === undefined) throw new Error('The player lists no version.');
    player.selectVideoSource(sign);
    expect(player.hasAttribute('switching')).toBe(true);
    // The video fires `emptied` for the source it left after the new `src` is set.
    await once(player.media, 'loadedmetadata');
    await expect.poll(() => player.hasAttribute('switching')).toBe(false);
    expect(player.media.currentTime).toBe(2);
  });
});

describe('switchSource', () => {
  it('loads another source in place, holding the controls in the state from before', async () => {
    const loads: string[] = [];
    const handler: Handler = {
      name: 'fake',
      canHandle: () => 'probably',
      handle: (source) => {
        loads.push(source.url);
        return Promise.resolve({
          handler: 'fake',
          engine: tracksEngine([{ id: 'v', contentType: 'video' }]),
          dispose: () => Promise.resolve(),
        });
      },
    };
    const player = build([handler], { controls: 'custom', src: SOURCE });
    player.append(...compose());
    await settled();
    await expect.poll(() => player.engine).not.toBeNull();
    const fake = media(player.media);
    await fake.metadata(60);
    player.media.currentTime = 20;
    await player.media.play();
    const play = inner(control(player, 'mbx-play-button'));
    expect(play.getAttribute('aria-label')).toBe('Pause');

    player.switchSource({ url: 'https://cdn.test/hls', type: 'application/vnd.apple.mpegurl' });
    expect(player.getAttribute('switching')).toBe('playing');
    // The new load empties and pauses the video, as a real one does.
    player.media.dispatchEvent(new Event('emptied'));
    player.media.pause();
    await settled();
    expect(play.getAttribute('aria-label')).toBe('Pause');
    expect(player.hasAttribute('playing')).toBe(true);
    expect(player.hasAttribute('started')).toBe(true);
    expect(control(player, 'mbx-title').hasAttribute('playing')).toBe(true);
    expect(control(player, 'mbx-start-button').hidden).toBe(true);

    await expect.poll(() => loads).toEqual([SOURCE, 'https://cdn.test/hls']);
    await fake.metadata(60);
    await expect.poll(() => player.hasAttribute('switching')).toBe(false);
    expect(player.media.currentTime).toBe(20);
    expect(player.media.paused).toBe(false);
    // A retry loads the switched source again, not the src attribute.
    player.retry();
    await expect.poll(() => loads.length).toBe(3);
    expect(loads[2]).toBe('https://cdn.test/hls');
  });
});

describe('the audio and subtitles menus over a native session', () => {
  /**
   * A native session under custom controls. `before` runs on the video
   * before the element connects, as Safari's lists exist before the source.
   */
  async function native(before: (video: HTMLVideoElement) => void = () => undefined) {
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    fakeMedia(player.media);
    before(player.media);
    for (const [name, value] of Object.entries({
      controls: 'custom',
      muted: '',
      src: silence(),
      type: 'audio/wav',
    })) {
      player.setAttribute(name, value);
    }
    player.append(...compose());
    player.style.width = '800px';
    document.body.append(player);
    await expect.poll(() => player.player?.session?.handler).toBe('native');
    return player;
  }

  /** An `AudioTrackList` as Safari's: indexed tracks, and `change` when one is enabled. */
  function audioTracks(video: HTMLVideoElement, labels: readonly string[]) {
    const list = new EventTarget() as EventTarget & Record<number, unknown> & { length: number };
    const tracks = labels.map((label, index) => {
      let enabled = index === 0;
      return {
        id: String(index + 1),
        kind: label === 'AD' ? 'description' : 'main',
        label: label === 'AD' ? '' : label,
        language: label === 'AD' ? 'en' : '',
        get enabled(): boolean {
          return enabled;
        },
        set enabled(on: boolean) {
          enabled = on;
          list.dispatchEvent(new Event('change'));
        },
      };
    });
    tracks.forEach((track, index) => {
      list[index] = track;
    });
    list.length = tracks.length;
    // Chromium has no `audioTracks`; WebKit's getter is shadowed by this one.
    Object.defineProperty(video, 'audioTracks', { value: list, configurable: true });
    return tracks;
  }

  it('lists the subtitles and captions of the video, and shows the one chosen', async () => {
    const player = await native();
    const menu = control(player, 'mbx-subtitles-menu');
    expect(menu.hidden).toBe(true);
    const en = player.media.addTextTrack('subtitles', 'English', 'en');
    const fr = player.media.addTextTrack('captions', '', 'fr');
    player.media.addTextTrack('metadata', 'ID3');
    await expect.poll(() => menu.hidden).toBe(false);
    expect(items(menu).map((item) => item.textContent)).toEqual([
      'Off',
      'English',
      'FrenchSDH',
      'Settings',
    ]);

    inner(menu).click();
    items(menu)[2]?.click();
    expect(fr.mode).toBe('showing');
    expect(en.mode).toBe('disabled');
    expect(shown(menu)).toBe('icon-on');

    inner(menu).click();
    items(menu)[0]?.click();
    expect(fr.mode).toBe('disabled');
    expect(shown(menu)).toBe('icon-off');
  });

  it('lists the audio tracks of the video, and enables the one chosen', async () => {
    let tracks: ReturnType<typeof audioTracks> = [];
    const player = await native((video) => {
      tracks = audioTracks(video, ['English', 'Français', 'AD']);
    });
    const menu = control(player, 'mbx-audio-menu');
    await expect.poll(() => menu.hidden).toBe(false);
    expect(items(menu).map((item) => item.textContent)).toEqual([
      'English',
      'Français',
      'EnglishAD',
    ]);
    expect(items(menu)[0]?.getAttribute('aria-checked')).toBe('true');

    inner(menu).click();
    items(menu)[1]?.click();
    expect(tracks.map((track) => track.enabled)).toEqual([false, true, false]);
    expect(items(menu)[1]?.getAttribute('aria-checked')).toBe('true');
  });

  it('hides the audio menu without a choice', async () => {
    const player = await native((video) => {
      audioTracks(video, ['English']);
    });
    expect(control(player, 'mbx-audio-menu').hidden).toBe(true);
  });
});

describe('the DRM badge', () => {
  /** An engine with a DRM namespace, and what the rest of the composition reads. */
  function drmEngine(keySystem: string | null, sessions: Array<{ keyId: string; status: string }>) {
    const listeners: Array<() => void> = [];
    const fake = {
      drm: { keySystem, sessions, setLicenseUrl(): void {} },
      quality: { renditions: [], selectable: [], pinned: null, playing: null, auto() {}, pin() {} },
      tracks: { all: [], video: NO_TRACKS, audio: NO_TRACKS, text: NO_TRACKS },
      stats: { snapshot: () => ({ scheduling: { bufferGoal: 30 } }) },
      on(_name: string, fn: () => void): () => void {
        listeners.push(fn);
        return () => undefined;
      },
    };
    return {
      fake: fake as unknown as Mattebox,
      fire(): void {
        for (const fn of listeners) fn();
      },
    };
  }

  async function badgeOver(engine: Mattebox): Promise<[MatteboxPlayerElement, HTMLElement]> {
    const player = await over([fakeHandler(engine)]);
    const badge = document.createElement('mbx-drm-badge');
    bar(player)?.append(badge);
    return [player, badge];
  }

  it('is hidden without a key system, and named and described with one', async () => {
    const { fake, fire } = drmEngine(null, []);
    const [, badge] = await badgeOver(fake);
    expect(badge.hidden).toBe(true);
    expect(badge.getAttribute('role')).toBe('img');
    expect(badge.tabIndex).toBe(0);

    (fake as unknown as { drm: { keySystem: string | null } }).drm.keySystem = 'com.widevine.alpha';
    fire();
    expect(badge.hidden).toBe(false);
    expect(badge.getAttribute('aria-label')).toBe('Protected by Widevine, no key yet');
  });

  it('shows the key system and the key statuses in a tooltip on hover and on focus', async () => {
    const { fake } = drmEngine('com.microsoft.playready', [
      { keyId: 'a', status: 'usable' },
      { keyId: 'b', status: 'usable' },
      { keyId: 'c', status: 'expired' },
    ]);
    const [, badge] = await badgeOver(fake);
    const tooltip = inside(badge, 'tooltip');
    expect(tooltip.hidden).toBe(true);
    expect(tooltip.textContent).toContain('PlayReady');
    expect(tooltip.textContent).toContain('com.microsoft.playready');
    expect(tooltip.textContent).toContain('3 keys: usable ×2, expired');

    badge.dispatchEvent(new PointerEvent('pointerenter'));
    expect(tooltip.hidden).toBe(false);
    badge.dispatchEvent(new PointerEvent('pointerleave'));
    expect(tooltip.hidden).toBe(true);
    badge.focus();
    expect(tooltip.hidden).toBe(false);
    badge.blur();
    expect(tooltip.hidden).toBe(true);
  });

  it('takes its words from the attributes', async () => {
    const { fake } = drmEngine('com.apple.fps.1_0', [{ keyId: 'a', status: 'usable' }]);
    const [, badge] = await badgeOver(fake);
    badge.setAttribute('label', 'Protegit per {system}: {keys}');
    badge.setAttribute('label-key', '{count} clau, {statuses}');
    expect(badge.getAttribute('aria-label')).toBe('Protegit per FairPlay: 1 clau, usable');
  });

  it('reads the DRM a native session attached', async () => {
    const listeners: Array<(payload: unknown) => void> = [];
    const drm = {
      keySystem: null as string | null,
      sessions: [],
      setLicenseUrl(): void {},
      setLicenseUrls(): void {},
      setCertificateUrl(): void {},
    };
    const handler: Handler = {
      name: 'native',
      canHandle: () => 'probably',
      handle: () =>
        Promise.resolve({
          handler: 'native',
          engine: null,
          eme: {
            drm,
            on(_name: string, fn: (payload: unknown) => void): () => void {
              listeners.push(fn);
              return () => undefined;
            },
            detach(): void {},
          },
          dispose: () => Promise.resolve(),
        }),
    };
    const player = build([handler], { controls: 'custom', src: SOURCE });
    const badge = document.createElement('mbx-drm-badge');
    player.append(badge);
    await expect.poll(() => player.player?.session?.handler).toBe('native');
    expect(badge.hidden).toBe(true);

    drm.keySystem = 'com.apple.fps';
    for (const fn of listeners) fn(undefined);
    expect(badge.hidden).toBe(false);
    expect(badge.getAttribute('aria-label')).toBe('Protected by FairPlay, no key yet');
  });
});
