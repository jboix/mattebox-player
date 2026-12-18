/**
 * The TV page, and the tabs every demo page shares. The remote is pressed
 * with a pointer, as a visitor presses it, and the page plays nothing from
 * the internet.
 */
import { afterEach, expect, it } from 'vitest';
import { userEvent } from 'vitest/browser';
import view360 from '../../demo/360.html?raw';
import ads from '../../demo/ads.html?raw';
import index from '../../demo/index.html?raw';
import playlist from '../../demo/playlist.html?raw';
import reels from '../../demo/reels.html?raw';
import tv from '../../demo/tv.html?raw';
import type { Demo } from './harness.js';
import { mount, unmount, visible } from './harness.js';

afterEach(() => {
  unmount();
});

/** The tag of the control that has focus: the host when the focus is in its shadow root. */
function focused(): string {
  return document.activeElement?.localName ?? '';
}

/** Presses buttons of the remote in turn, by their names. */
async function press({ $ }: Demo, ...names: string[]): Promise<void> {
  for (const name of names) {
    const button = name === 'OK' ? $('.pad-ok') : $(`#remote [aria-label="${name}"]`);
    await userEvent.click(button);
  }
}

it('every demo page carries the same tabs, and marks its own', () => {
  const pages = { './': index, './playlist.html': playlist, './reels.html': reels };
  const more = { './ads.html': ads, './360.html': view360, './tv.html': tv };
  const all = Object.entries({ ...pages, ...more });
  for (const [own, html] of all) {
    const page = new DOMParser().parseFromString(html, 'text/html');
    const links = [...page.querySelectorAll('.page-link')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual(all.map(([href]) => href));
    const current = links.filter((link) => link.getAttribute('aria-current') === 'page');
    expect(current.map((link) => link.getAttribute('href'))).toEqual([own]);
  }
});

it('the remote moves focus between the controls and never takes it', async () => {
  const demo = await mount({ page: 'tv', row: 'none' });
  // The first key only places focus, on the play button.
  await press(demo, 'OK');
  expect(focused()).toBe('mbx-play-button');
  expect(demo.player().hasAttribute('focus-ring')).toBe(true);
  await press(demo, 'Up');
  expect(focused()).toBe('mbx-seek-bar');
  await press(demo, 'Down');
  expect(focused()).toBe('mbx-play-button');
  // Back leaves the controls.
  await press(demo, 'Back');
  expect(focused()).toBe('body');
  expect(demo.$('#log .log-lines').textContent).toContain('GoBack');
});

it('down from the buttons opens the films, and up or Back returns to the player', async () => {
  const demo = await mount({ page: 'tv', row: 'none' });
  const rail = demo.$('#rail');
  expect(visible(rail)).toBe(false);
  await press(demo, 'OK', 'Down');
  expect(visible(rail)).toBe(true);
  const cards = demo.$$('.rail-card');
  expect(document.activeElement).toBe(cards[0]);
  await press(demo, 'Right');
  expect(document.activeElement).toBe(cards[1]);
  await press(demo, 'Up');
  expect(visible(rail)).toBe(false);
  expect(focused()).toBe('mbx-play-button');
  await press(demo, 'Down', 'Back');
  expect(visible(rail)).toBe(false);
  expect(focused()).toBe('mbx-play-button');
});

it('a press on the remote keeps an open menu open', async () => {
  const demo = await mount({ page: 'tv', row: 'none' });
  // The one menu that needs no stream, beside the play button.
  const menu = document.createElement('mbx-speed-menu');
  demo.$('mbx-play-button').after(menu);
  await press(demo, 'OK', 'Right', 'OK');
  expect(menu.hasAttribute('open')).toBe(true);
  const before = menu.shadowRoot?.activeElement;
  await press(demo, 'Down');
  expect(menu.hasAttribute('open')).toBe(true);
  expect(menu.shadowRoot?.activeElement).not.toBe(before);
  await press(demo, 'Back');
  expect(menu.hasAttribute('open')).toBe(false);
});

it('with focus on nothing, the arrows of the keyboard reach the TV and light the remote', async () => {
  const demo = await mount({ page: 'tv', row: 'none' });
  (document.activeElement as HTMLElement | null)?.blur();
  await userEvent.keyboard('{ArrowUp>}');
  expect(demo.$('.pad-up').classList.contains('pressed')).toBe(true);
  await userEvent.keyboard('{/ArrowUp}');
  expect(demo.$('.pad-up').classList.contains('pressed')).toBe(false);
  expect(focused()).toBe('mbx-play-button');
});

it('the volume keys act on the video, and the options reach the elements and the markup', async () => {
  const demo = await mount({ page: 'tv', row: 'none' });
  const { media } = demo.player();
  expect(media.muted).toBe(true);
  await press(demo, 'Mute');
  expect(media.muted).toBe(false);
  await press(demo, 'Volume down');
  expect(media.volume).toBeCloseTo(0.95);
  const code = demo.$('#code');
  expect(code.textContent).toContain('key-mode="preview"');
  await userEvent.selectOptions(demo.$<HTMLSelectElement>('#key-mode'), 'instant');
  expect(demo.$('mbx-seek-bar').getAttribute('key-mode')).toBe('instant');
  expect(code.textContent).not.toContain('key-mode');
  await userEvent.selectOptions(demo.$<HTMLSelectElement>('#initial'), 'mbx-seek-bar');
  expect(code.textContent).toContain('<mbx-spatial-nav initial="mbx-seek-bar">');
  await press(demo, 'OK');
  expect(focused()).toBe('mbx-seek-bar');
});
