/**
 * The caption layer, `player.captions`: what it draws for the owners, and
 * where. The sizes, the backgrounds and the rest above the bar are the
 * native cues', so the tests read them from the cue lift's own constants.
 */
import type { Caption, MbxControlBar } from '@mattebox/player';
import { MatteboxPlayerElement } from '@mattebox/player';
import { nativeHandler } from '@mattebox/player-core';
import { afterEach, describe, expect, it } from 'vitest';
import { CUE_SIZE, LINE_HEIGHT, SCALES } from '../../src/controls/cues.js';
import { compose, fakeMedia, media, silence } from './helpers.js';

/** Room for the browser under a full run. */
const ROOM = { timeout: 5000 };

/** A source for a handler that never reads it: the element loads on any `src`. */
const SOURCE = 'https://cdn.test/source';

/** A player 800 pixels wide over a deterministic video, so its picture is 450 pixels tall. */
function mount(attributes: Readonly<Record<string, string>> = {}): MatteboxPlayerElement {
  const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
  fakeMedia(player.media);
  for (const [name, value] of Object.entries(attributes)) player.setAttribute(name, value);
  player.style.width = '800px';
  document.body.append(player);
  return player;
}

/** The same player under custom controls, with every control in. */
function composed(attributes: Readonly<Record<string, string>> = {}): MatteboxPlayerElement {
  const player = mount({ controls: 'custom', ...attributes });
  player.append(...compose());
  return player;
}

function layer(player: MatteboxPlayerElement): HTMLElement {
  const node = player.shadowRoot?.querySelector<HTMLElement>('[part~="captions"]');
  if (node == null) throw new Error('no caption layer');
  return node;
}

/** The spans that hold the words, from the top. */
function spans(player: MatteboxPlayerElement): HTMLElement[] {
  return [...layer(player).querySelectorAll<HTMLElement>('[part~="caption-text"]')];
}

function words(player: MatteboxPlayerElement): Array<string | null> {
  return spans(player).map((span) => span.textContent);
}

function picture(player: MatteboxPlayerElement): DOMRect {
  return (player.querySelector('video') as HTMLVideoElement).getBoundingClientRect();
}

/** A cue line in pixels at `size`, as the cue lift counts it. */
function line(player: MatteboxPlayerElement, size = 'medium'): number {
  return picture(player).height * CUE_SIZE * (SCALES[size] ?? 1) * LINE_HEIGHT;
}

/** Pixels from the bottom of the layer's text to the bottom of the picture. */
function lift(player: MatteboxPlayerElement): number {
  return picture(player).bottom - layer(player).getBoundingClientRect().bottom;
}

function bar(player: MatteboxPlayerElement): MbxControlBar {
  return player.querySelector('mbx-control-bar') as MbxControlBar;
}

afterEach(() => {
  for (const node of document.querySelectorAll('mattebox-player')) node.remove();
});

describe('player.captions', () => {
  it('draws an owner’s captions, a line per line break, and takes them off for an empty list', () => {
    const player = mount();
    const heard: Array<readonly Caption[]> = [];
    player.addEventListener('captionschange', (event) => heard.push(event.detail));
    expect(layer(player).hidden).toBe(true);
    expect(player.captions.list).toEqual([]);

    player.captions.set('test', [{ text: 'Good evening\nand welcome' }]);
    expect(layer(player).hidden).toBe(false);
    expect(words(player)).toEqual(['Good evening\nand welcome']);
    expect(player.captions.list).toEqual([{ text: 'Good evening\nand welcome' }]);
    // Two lines on screen: the block is twice as tall as one line of it.
    const two = spans(player)[0]?.parentElement?.getBoundingClientRect().height ?? 0;
    player.captions.set('test', [{ text: 'Good evening' }]);
    const one = spans(player)[0]?.parentElement?.getBoundingClientRect().height ?? 0;
    expect(two).toBeCloseTo(one * 2, 0);

    // The same words again draw nothing and tell nobody.
    player.captions.set('test', [{ text: 'Good evening' }]);
    expect(heard).toHaveLength(2);
    expect(heard[1]).toEqual([{ text: 'Good evening' }]);

    player.captions.set('test', []);
    expect(layer(player).hidden).toBe(true);
    expect(words(player)).toEqual([]);
    expect(heard[2]).toEqual([]);
    // An owner with nothing on screen has nothing to take off.
    player.captions.set('test', []);
    player.captions.set('other', [{ text: '' }]);
    expect(heard).toHaveLength(3);
  });

  it('is a picture of words: no pointer event, and nothing for a screen reader', () => {
    const player = mount();
    player.captions.set('test', [{ text: 'Hello' }]);
    expect(layer(player).getAttribute('aria-hidden')).toBe('true');
    expect(getComputedStyle(layer(player)).pointerEvents).toBe('none');
  });

  it('shows a notice in italics', () => {
    const player = mount();
    player.captions.set('test', [{ text: 'Preparing', notice: true }]);
    const span = spans(player)[0] as HTMLElement;
    expect(span.parentElement?.getAttribute('part')).toBe('caption notice');
    expect(getComputedStyle(span).fontStyle).toBe('italic');
    player.captions.set('test', [{ text: 'Hello' }]);
    expect(span.parentElement?.getAttribute('part')).toBe('caption');
    expect(getComputedStyle(span).fontStyle).toBe('normal');
  });

  it('sizes the text as the cues: a twentieth of the picture’s height, scaled by subtitle-size', async () => {
    const player = mount();
    player.captions.set('test', [{ text: 'Hello' }]);
    const size = (): number => Number.parseFloat(getComputedStyle(layer(player)).fontSize);
    const height = picture(player).height;
    expect(height).toBeCloseTo(450, 0);
    expect(size()).toBe(Math.round(height * CUE_SIZE));
    for (const [name, scale] of Object.entries(SCALES)) {
      player.setAttribute('subtitle-size', name);
      await expect.poll(size, ROOM).toBe(Math.round(height * CUE_SIZE * scale));
    }
    // A picture that grows, as in fullscreen, grows the text with it.
    player.removeAttribute('subtitle-size');
    player.style.width = '1200px';
    await expect.poll(size, ROOM).toBe(Math.round(picture(player).height * CUE_SIZE));
  });

  it('draws the background subtitle-background names, behind the words alone', () => {
    const player = mount();
    player.captions.set('test', [{ text: 'Hello' }]);
    const background = (): string =>
      getComputedStyle(spans(player)[0] as HTMLElement).backgroundColor;
    expect(background()).toBe('rgba(0, 0, 0, 0.6)');
    player.setAttribute('subtitle-background', 'dark');
    expect(background()).toBe('rgba(0, 0, 0, 0.6)');
    player.setAttribute('subtitle-background', 'solid');
    expect(background()).toBe('rgb(0, 0, 0)');
    player.setAttribute('subtitle-background', 'none');
    expect(background()).toBe('rgba(0, 0, 0, 0)');
    // The box is as wide as the words, not as the picture.
    const span = (spans(player)[0] as HTMLElement).getBoundingClientRect();
    expect(span.width).toBeLessThan(picture(player).width / 2);
    // Centred over the picture.
    const centre = span.left + span.width / 2;
    expect(centre).toBeCloseTo(picture(player).left + picture(player).width / 2, 0);
  });

  it('rests one line off the picture’s edge without a bar, at every size', async () => {
    const player = mount();
    player.captions.set('test', [{ text: 'Hello' }]);
    for (const name of Object.keys(SCALES)) {
      player.setAttribute('subtitle-size', name);
      await expect.poll(() => Math.abs(lift(player) - line(player, name)), ROOM).toBeLessThan(1);
    }
  });

  it('rests on the picture’s edge, not the player’s, where the page gives the player more height', async () => {
    const player = mount();
    player.style.height = '600px';
    player.captions.set('test', [{ text: 'Hello' }]);
    // The picture is centred in the taller stage.
    expect(player.getBoundingClientRect().bottom - picture(player).bottom).toBeCloseTo(75, 0);
    await expect.poll(() => Math.abs(lift(player) - line(player)), ROOM).toBeLessThan(1);
  });

  it('sits above the bar while it shows, and back off the edge while it hides', async () => {
    const player = composed({ layout: 'regular' });
    bar(player).setAttribute('idle-ms', '50');
    await media(player.media).metadata(10);
    player.captions.set('test', [{ text: 'Hello' }]);
    // The bar holds while the video is paused.
    expect(player.hasAttribute('idle')).toBe(false);
    const covered = bar(player).covered();
    const rows = covered.bottom - covered.top;
    expect(rows).toBeGreaterThan(20);
    // Whole cue lines that clear the rows and six pixels of air, as the cue lift counts.
    const unit = line(player);
    const lines = Math.ceil((rows + 6) / unit);
    expect(Math.abs(lift(player) - lines * unit)).toBeLessThan(1);
    expect(layer(player).getBoundingClientRect().bottom).toBeLessThanOrEqual(covered.top - 5);

    await player.media.play();
    await expect.poll(() => player.hasAttribute('idle'), ROOM).toBe(true);
    await expect.poll(() => Math.abs(lift(player) - unit), ROOM).toBeLessThan(1);

    // The pointer wakes the bar, and the text climbs again.
    player.dispatchEvent(new PointerEvent('pointermove', { bubbles: true }));
    expect(player.hasAttribute('idle')).toBe(false);
    await expect.poll(() => Math.abs(lift(player) - lines * unit), ROOM).toBeLessThan(1);
  });

  it('clears the bar of a compact player', async () => {
    const player = composed();
    player.style.width = '400px';
    await expect.poll(() => player.getAttribute('layout'), ROOM).toBe('compact');
    await media(player.media).metadata(10);
    player.captions.set('test', [{ text: 'Hello' }]);
    const size = (): number => Number.parseFloat(getComputedStyle(layer(player)).fontSize);
    await expect.poll(size, ROOM).toBe(Math.round(picture(player).height * CUE_SIZE));
    const covered = bar(player).covered();
    const lines = Math.ceil((covered.bottom - covered.top + 6) / line(player));
    await expect.poll(() => Math.abs(lift(player) - lines * line(player)), ROOM).toBeLessThan(1);
    expect(layer(player).getBoundingClientRect().bottom).toBeLessThanOrEqual(covered.top - 5);
    expect(layer(player).getBoundingClientRect().top).toBeGreaterThan(picture(player).top);
  });

  it('stacks two owners: the first stays where it is, and the next goes above it', () => {
    const player = mount();
    player.captions.set('first', [{ text: 'First' }]);
    // The paragraphs: a span's background runs a little past its line, into the next one's.
    const blocks = (): DOMRect[] =>
      spans(player).map((span) => (span.parentElement as HTMLElement).getBoundingClientRect());
    const before = blocks()[0] as DOMRect;
    player.captions.set('second', [{ text: 'Second' }, { text: 'Second, below' }]);
    expect(words(player)).toEqual(['Second', 'Second, below', 'First']);
    expect(player.captions.list.map((caption) => caption.text)).toEqual(words(player));
    const [top, middle, low] = blocks();
    expect(low?.top).toBeCloseTo(before.top, 0);
    expect(middle?.bottom).toBeLessThanOrEqual((low?.top ?? 0) + 1);
    expect(top?.bottom).toBeLessThanOrEqual((middle?.top ?? 0) + 1);

    // An owner's new words stay in its place; the other's are untouched.
    player.captions.set('first', [{ text: 'First, again' }]);
    expect(words(player)).toEqual(['Second', 'Second, below', 'First, again']);
    player.captions.set('first', []);
    expect(words(player)).toEqual(['Second', 'Second, below']);
    // An owner that comes back is the newest again.
    player.captions.set('first', [{ text: 'First' }]);
    expect(words(player)).toEqual(['First', 'Second', 'Second, below']);
  });

  it('hides under controls="none" and under an error, as a child of the player does', () => {
    const player = mount({ controls: 'custom' });
    player.captions.set('test', [{ text: 'Hello' }]);
    const display = (): string => getComputedStyle(layer(player)).display;
    expect(display()).toBe('flex');
    player.setAttribute('controls', 'none');
    expect(display()).toBe('none');
    player.setAttribute('controls', 'custom');
    player.setAttribute('error', '');
    expect(display()).toBe('none');
    player.removeAttribute('error');
    expect(display()).toBe('flex');
  });

  it('lifts a native cue above its text while both show, and lets it back down after', async () => {
    // The browser's own pipeline: a cue is active only on a real video.
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('controls', 'custom');
    player.setAttribute('muted', '');
    player.setAttribute('src', silence(10));
    player.style.width = '800px';
    player.append(...compose());
    document.body.append(player);
    await expect.poll(() => player.media.readyState, ROOM).toBeGreaterThan(0);
    const track = player.media.addTextTrack('subtitles', 'Test', 'en');
    track.mode = 'showing';
    const cue = new VTTCue(0, 10, 'Hello');
    track.addCue(cue);
    // Cues become active when time marches, which a seek makes it do.
    player.media.currentTime = 1;
    const active = (): number => (player.media.seeking ? 0 : (track.activeCues?.length ?? 0));
    await expect.poll(active, ROOM).toBe(1);
    // The bar shows over a paused video, and lifts the cue above itself.
    await expect.poll(() => typeof cue.line, ROOM).toBe('number');
    const alone = cue.line as number;

    player.captions.set('test', [{ text: 'Words of an owner' }]);
    const text = layer(player).getBoundingClientRect().height;
    // The cue climbs by the whole lines that clear the text and six pixels of air.
    const climb = Math.ceil((text + 6) / line(player));
    expect(climb).toBeGreaterThan(0);
    await expect.poll(() => cue.line, ROOM).toBe(alone - climb);

    // The lift rebuilds the track's display, and WebKit empties the active cues for a moment while it does.
    await expect.poll(active, ROOM).toBe(1);
    player.captions.set('test', []);
    await expect.poll(() => cue.line, ROOM).toBe(alone);
  });
});

describe('a control of the page’s own', () => {
  it('writes through player.captions the way a package does', async () => {
    class Clock extends HTMLElement {
      connectedCallback(): void {
        const player = this.closest('mattebox-player');
        if (player === null) return;
        void customElements.whenDefined('mattebox-player').then(() => {
          player.captions.set('clock', [{ text: 'Half past nine' }]);
        });
      }
    }
    if (customElements.get('test-clock') === undefined) customElements.define('test-clock', Clock);
    const player = mount({ src: SOURCE });
    player.append(document.createElement('test-clock'));
    await expect.poll(() => words(player), ROOM).toEqual(['Half past nine']);
  });
});
