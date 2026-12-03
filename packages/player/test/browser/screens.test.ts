/**
 * <mbx-title> and <mbx-spinner>: the two screens over the picture that read
 * only the video's events. Over a deterministic video, so play and pause
 * move state and fire what a real video fires, and the waits are dispatched
 * as a real video would dispatch them.
 */
import { MatteboxPlayerElement } from '@mattebox/player';
import { nativeHandler } from '@mattebox/player-core';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeMedia } from './helpers.js';

function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** A player under custom controls with its own bar, a title and a spinner beside the video. */
async function mount(titleAttributes: Readonly<Record<string, string>> = {}): Promise<{
  player: MatteboxPlayerElement;
  title: HTMLElement;
  spinner: HTMLElement;
}> {
  const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
  fakeMedia(player.media);
  player.setAttribute('controls', 'custom');
  player.setAttribute('src', 'https://cdn.test/source');
  const title = document.createElement('mbx-title');
  for (const [name, value] of Object.entries(titleAttributes)) title.setAttribute(name, value);
  const spinner = document.createElement('mbx-spinner');
  const bar = document.createElement('mbx-control-bar');
  player.append(title, spinner, bar);
  document.body.append(player);
  await settled();
  return { player, title, spinner };
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('<mbx-title>', () => {
  it('draws the heading, the subheading and the artwork, and nothing without them', async () => {
    const { title } = await mount();
    expect(title.hasAttribute('empty')).toBe(true);
    title.setAttribute('heading', 'The rodents');
    title.setAttribute('subheading', 'Episode 3');
    title.setAttribute('artwork', 'https://cdn.test/rodents.jpg');
    expect(title.hasAttribute('empty')).toBe(false);
    const root = title.shadowRoot;
    expect(root?.querySelector('[part~="heading"]')?.textContent).toBe('The rodents');
    expect(root?.querySelector('[part~="subheading"]')?.textContent).toBe('Episode 3');
    const artwork = root?.querySelector<HTMLImageElement>('[part~="artwork"]');
    expect(artwork?.src).toBe('https://cdn.test/rodents.jpg');
    expect(artwork?.hidden).toBe(false);
    title.removeAttribute('artwork');
    expect(artwork?.hidden).toBe(true);
  });

  it('carries playing while the video plays, and sits above the bar', async () => {
    const { player, title } = await mount({ heading: 'The rodents' });
    expect(title.hasAttribute('playing')).toBe(false);
    expect(getComputedStyle(title).display).toBe('flex');
    await player.media.play();
    expect(title.hasAttribute('playing')).toBe(true);
    expect(getComputedStyle(title).display).toBe('none');
    player.media.pause();
    await settled();
    expect(title.hasAttribute('playing')).toBe(false);
    // The height of the bar's rows, for the text to sit just above them.
    const bar = player.querySelector('mbx-control-bar') as HTMLElement;
    const rows = (): string =>
      `${bar.getBoundingClientRect().height - Number.parseFloat(getComputedStyle(bar).paddingTop)}px`;
    // The title measures the bar again when the size tier changes its rows.
    await expect.poll(() => title.style.getPropertyValue('--mbx-bar-rows')).toBe(rows());
  });

  it('shows the heading alone on a compact player, and all of it with full', async () => {
    const { player, title } = await mount({
      heading: 'The rodents',
      subheading: 'Episode 3',
      artwork: 'https://cdn.test/rodents.jpg',
    });
    const shown = (part: string): string =>
      getComputedStyle(title.shadowRoot?.querySelector(`[part~="${part}"]`) as Element).display;
    const heading = (): string =>
      getComputedStyle(title.shadowRoot?.querySelector('[part~="heading"]') as Element).whiteSpace;
    player.setAttribute('layout', 'compact');
    await expect.poll(() => title.getAttribute('layout')).toBe('compact');
    expect([shown('artwork'), shown('subheading'), heading()]).toEqual(['none', 'none', 'nowrap']);
    title.toggleAttribute('full', true);
    expect([shown('artwork'), shown('subheading'), heading()]).toEqual([
      'block',
      'block',
      'normal',
    ]);
    // It stays at the top: the foot is the bar's.
    expect(getComputedStyle(title).top).toBe('0px');
  });

  it('lets the page keep it to the time before the first play', async () => {
    const { player, title } = await mount({ heading: 'The rodents' });
    const sheet = document.createElement('style');
    sheet.textContent = 'mattebox-player[started] mbx-title { display: none; }';
    document.head.append(sheet);
    try {
      expect(getComputedStyle(title).display).toBe('flex');
      await player.media.play();
      player.media.pause();
      await settled();
      expect(player.hasAttribute('started')).toBe(true);
      expect(getComputedStyle(title).display).toBe('none');
    } finally {
      sheet.remove();
    }
  });
});

describe('<mbx-spinner>', () => {
  it('shows while the video plays and waits for data, and names itself', async () => {
    const { player, spinner } = await mount();
    const video = player.media;
    expect(spinner.getAttribute('aria-label')).toBe('Loading');
    expect(getComputedStyle(spinner).display).toBe('none');
    await video.play();

    video.dispatchEvent(new Event('waiting'));
    expect(player.hasAttribute('waiting')).toBe(true);
    expect(spinner.hasAttribute('waiting')).toBe(true);
    expect(getComputedStyle(spinner).display).toBe('block');

    video.dispatchEvent(new Event('canplay'));
    expect(player.hasAttribute('waiting')).toBe(false);
    expect(spinner.hasAttribute('waiting')).toBe(false);

    video.dispatchEvent(new Event('stalled'));
    expect(spinner.hasAttribute('waiting')).toBe(false);
    video.dispatchEvent(new Event('waiting'));
    expect(spinner.hasAttribute('waiting')).toBe(true);
    video.dispatchEvent(new Event('playing'));
    expect(spinner.hasAttribute('waiting')).toBe(false);
  });

  it('leaves the centre to the start button while a paused video waits, as for a seek', async () => {
    const { player, spinner } = await mount();
    const start = document.createElement('mbx-start-button');
    player.append(start);
    await settled();
    expect(start.hidden).toBe(false);
    player.media.dispatchEvent(new Event('waiting'));
    expect(player.hasAttribute('waiting')).toBe(true);
    expect(start.hidden).toBe(false);
    expect(spinner.hasAttribute('waiting')).toBe(false);

    // Playing, a wait gives the centre to the spinner.
    await player.media.play();
    player.media.dispatchEvent(new Event('waiting'));
    expect(start.hidden).toBe(true);
    expect(spinner.hasAttribute('waiting')).toBe(true);
    player.media.dispatchEvent(new Event('playing'));
    expect(spinner.hasAttribute('waiting')).toBe(false);
  });

  it('takes the words and the glyph the page gives', async () => {
    const { player, spinner } = await mount();
    spinner.setAttribute('label', 'Carregant');
    expect(spinner.getAttribute('aria-label')).toBe('Carregant');
    const glyph = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    glyph.setAttribute('slot', 'icon');
    spinner.append(glyph);
    await settled();
    expect(spinner.shadowRoot?.querySelector<HTMLElement>('[part~="ring"]')?.hidden).toBe(true);
    await player.media.play();
    player.media.dispatchEvent(new Event('waiting'));
    expect(getComputedStyle(spinner).display).toBe('block');
  });
});
