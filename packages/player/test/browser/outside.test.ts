/**
 * A control outside its player: `for` names the player by its id, as
 * `<label for>` names a field. The lookup follows the page: the player that
 * comes late, the id that changes, the player that goes. A mute button
 * stands for every control, since they share the lookup: its press mutes
 * the player it found, and no other.
 */
import { MatteboxPlayerElement } from '@mattebox/player';
import { nativeHandler } from '@mattebox/player-core';
import { afterEach, describe, expect, it } from 'vitest';
import { fakeMedia, media } from './helpers.js';

/** A player with a deterministic video, in the page under `id`. */
function player(id?: string): MatteboxPlayerElement {
  const node = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
  fakeMedia(node.media);
  node.setAttribute('controls', 'custom');
  if (id !== undefined) node.id = id;
  document.body.append(node);
  return node;
}

/** A control of `tag`, with `for` when given. Not yet in the page. */
function control(tag: string, target?: string): HTMLElement {
  const node = document.createElement(tag);
  if (target !== undefined) node.setAttribute('for', target);
  return node;
}

/** The button a control draws. */
function inner(node: HTMLElement): HTMLButtonElement {
  const button = node.shadowRoot?.querySelector('button');
  if (button == null) throw new Error(`${node.localName} drew no button`);
  return button;
}

/** One task: the lookup runs again in a microtask after the page changes. */
function settled(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 0));
}

/** Whether the mute button drives `target`: a press mutes it and nothing else. */
function drives(mute: HTMLElement, target: MatteboxPlayerElement): boolean {
  const before = target.media.muted;
  inner(mute).click();
  const changed = target.media.muted !== before;
  if (changed) inner(mute).click();
  return changed;
}

afterEach(() => {
  document.body.replaceChildren();
});

describe('a control outside its player', () => {
  it('finds the player its for attribute names, and says it is outside', async () => {
    const main = player('main');
    const mute = control('mbx-mute-button', 'main');
    document.body.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(true);
    expect(mute.hasAttribute('outside')).toBe(true);
    expect(inner(mute).getAttribute('aria-label')).toBe('Mute');
  });

  it('stays inert without for, as before', async () => {
    const main = player('main');
    const mute = control('mbx-mute-button');
    document.body.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(false);
    expect(mute.hasAttribute('outside')).toBe(false);
  });

  it('waits for a player that comes after it', async () => {
    const mute = control('mbx-mute-button', 'main');
    document.body.append(mute);
    await settled();
    // Outside already, for the page's stylesheet, while its player is not there.
    expect(mute.hasAttribute('outside')).toBe(true);
    const main = player('main');
    await settled();
    expect(drives(mute, main)).toBe(true);
  });

  it('finds the player once its id appears, and lets go when the id changes', async () => {
    const main = player();
    const mute = control('mbx-mute-button', 'main');
    document.body.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(false);
    main.id = 'main';
    await settled();
    expect(drives(mute, main)).toBe(true);
    main.id = 'other';
    await settled();
    expect(drives(mute, main)).toBe(false);
  });

  it('follows a change of for from one player to another, and its removal', async () => {
    const first = player('first');
    const second = player('second');
    const mute = control('mbx-mute-button', 'first');
    document.body.append(mute);
    await settled();
    expect(drives(mute, first)).toBe(true);
    expect(drives(mute, second)).toBe(false);
    mute.setAttribute('for', 'second');
    await settled();
    expect(drives(mute, first)).toBe(false);
    expect(drives(mute, second)).toBe(true);
    mute.removeAttribute('for');
    await settled();
    expect(drives(mute, second)).toBe(false);
    expect(mute.hasAttribute('outside')).toBe(false);
  });

  it('lets go of a player that leaves the page, and takes the one that replaces it', async () => {
    const main = player('main');
    const mute = control('mbx-mute-button', 'main');
    document.body.append(mute);
    await settled();
    main.remove();
    await settled();
    expect(drives(mute, main)).toBe(false);
    const next = player('main');
    await settled();
    expect(drives(mute, next)).toBe(true);
    expect(drives(mute, main)).toBe(false);
  });

  it('keeps two players apart', async () => {
    const first = player('first');
    const second = player('second');
    const one = control('mbx-mute-button', 'first');
    const two = control('mbx-mute-button', 'second');
    document.body.append(one, two);
    await settled();
    inner(two).click();
    expect(first.media.muted).toBe(false);
    expect(second.media.muted).toBe(true);
    inner(one).click();
    expect(first.media.muted).toBe(true);
  });

  it('attaches when moved into a player, and detaches when moved out', async () => {
    const main = player('main');
    const mute = control('mbx-mute-button');
    document.body.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(false);
    main.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(true);
    expect(mute.hasAttribute('outside')).toBe(false);
    document.body.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(false);
  });

  it('keeps the player for names when moved into another player', async () => {
    const first = player('first');
    const second = player('second');
    const mute = control('mbx-mute-button', 'first');
    document.body.append(mute);
    await settled();
    second.append(mute);
    await settled();
    expect(drives(mute, first)).toBe(true);
    expect(drives(mute, second)).toBe(false);
    expect(mute.hasAttribute('outside')).toBe(true);
  });

  it('is not outside when for names the player it is in', async () => {
    const main = player('main');
    const mute = control('mbx-mute-button', 'main');
    main.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(true);
    expect(mute.hasAttribute('outside')).toBe(false);
  });

  it('takes for from a custom element around it, and not from a label', async () => {
    const main = player('main');
    // The volume group fills itself with a mute button and a slider.
    const volume = control('mbx-volume', 'main');
    const label = document.createElement('label');
    label.setAttribute('for', 'main');
    const lone = control('mbx-mute-button');
    label.append(lone);
    document.body.append(volume, label);
    await settled();
    const mute = volume.querySelector<HTMLElement>('mbx-mute-button');
    if (mute === null) throw new Error('the volume group has no mute button');
    expect(drives(mute, main)).toBe(true);
    expect(mute.hasAttribute('outside')).toBe(true);
    expect(drives(lone, main)).toBe(false);
  });

  it('finds a player of the document from inside a shadow root', async () => {
    const main = player('main');
    const host = document.createElement('div');
    const root = host.attachShadow({ mode: 'open' });
    const mute = control('mbx-mute-button', 'main');
    root.append(mute);
    document.body.append(host);
    await settled();
    expect(drives(mute, main)).toBe(true);
    main.remove();
    await settled();
    expect(drives(mute, main)).toBe(false);
  });

  it('ignores an id that is not a player', async () => {
    const main = player('main');
    const other = document.createElement('div');
    other.id = 'other';
    const mute = control('mbx-mute-button', 'other');
    document.body.append(other, mute);
    await settled();
    expect(drives(mute, main)).toBe(false);
  });

  it('carries the tokens of the player, which a rule of the page replaces', async () => {
    player('main');
    const mute = control('mbx-mute-button', 'main');
    const style = document.createElement('style');
    style.textContent = '.own { --mbx-accent: rgb(1, 2, 3); }';
    document.body.append(style, mute);
    await settled();
    const token = (): string => getComputedStyle(mute).getPropertyValue('--mbx-accent').trim();
    expect(token()).toBe('#e0543c');
    mute.className = 'own';
    expect(token()).toBe('rgb(1, 2, 3)');
    // Without a player the control sets none.
    mute.className = '';
    mute.removeAttribute('for');
    await settled();
    expect(token()).toBe('');
  });

  it('has no size tier of the player, which lays out what is inside it', async () => {
    const main = player('main');
    main.setAttribute('layout', 'compact');
    const outside = control('mbx-mute-button', 'main');
    const inside = control('mbx-mute-button');
    main.append(inside);
    document.body.append(outside);
    await settled();
    expect(inside.getAttribute('layout')).toBe('compact');
    expect(outside.hasAttribute('layout')).toBe(false);
  });

  it('drives a player under the controls of the browser', async () => {
    const main = player('main');
    main.removeAttribute('controls');
    const mute = control('mbx-mute-button', 'main');
    document.body.append(mute);
    await settled();
    expect(drives(mute, main)).toBe(true);
  });

  it('opens a menu under its button where the page has no room above it', async () => {
    const main = player('main');
    main.setAttribute('layout', 'compact');
    main.setAttribute('drawer', '');
    const menu = control('mbx-speed-menu', 'main');
    // First in the page: its button is at the top of the window.
    document.body.prepend(menu);
    await settled();
    inner(menu).click();
    await settled();
    expect(menu.hasAttribute('open')).toBe(true);
    // In its own shadow root, and not in the drawer of the compact player.
    const popup = menu.shadowRoot?.querySelector<HTMLElement>('[part~="popup"]');
    if (popup == null) throw new Error('the menu drew no popup');
    expect(popup.getRootNode()).toBe(menu.shadowRoot);
    const box = popup.getBoundingClientRect();
    const button = inner(menu).getBoundingClientRect();
    expect(box.height).toBeGreaterThan(0);
    expect(box.top).toBeGreaterThanOrEqual(button.bottom - 1);
    expect(box.left).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(window.innerHeight);
  });

  it('plays, seeks and shows the time from outside', async () => {
    const main = player('main');
    await media(main.media).metadata(100);
    const play = control('mbx-play-button', 'main');
    const skip = control('mbx-skip-button', 'main');
    skip.setAttribute('seconds', '30');
    const time = control('mbx-current-time', 'main');
    document.body.append(play, skip, time);
    await settled();
    inner(play).click();
    await settled();
    expect(main.media.paused).toBe(false);
    inner(skip).click();
    await settled();
    expect(main.media.currentTime).toBe(30);
    expect(time.shadowRoot?.textContent).toContain('0:30');
  });
});
