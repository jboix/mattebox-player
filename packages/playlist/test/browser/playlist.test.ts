/**
 * The playlist in a real player: the markup loads its items, the end of one
 * plays the next, and the list follows the children. The items are short
 * WAV clips on a native session, so `ended` is the browser's own.
 */
import { MatteboxPlayerElement } from '@mattebox/player';
import { matteboxHandler, nativeHandler } from '@mattebox/player-core';
import { createPlaylist, playlistOf } from '@mattebox/player-playlist';
import hlsCmaf from 'mattebox/protocols/hls-cmaf';
import { afterEach, describe, expect, it } from 'vitest';
import { violations } from '../../../../test/browser/axe.js';
import { once, silence } from './helpers.js';

afterEach(() => {
  document.body.replaceChildren();
});

describe('<mbx-playlist>', () => {
  it('loads its children, plays the next one at the end, and follows edits', async () => {
    const clips = [silence(0.25), silence(0.25), silence(0.25)];
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('muted', '');
    player.innerHTML = `
      <mbx-title></mbx-title>
      <mbx-playlist repeat="all">
        <mbx-playlist-item src="${clips[0]}" type="audio/wav" heading="One"></mbx-playlist-item>
        <mbx-playlist-item src="${clips[1]}" type="audio/wav" heading="Two"></mbx-playlist-item>
      </mbx-playlist>`;
    document.body.append(player);
    await expect.poll(() => player.getAttribute('src')).toBe(clips[0]);
    const playlist = playlistOf(player);
    expect(playlist?.repeat).toBe('all');
    expect(player.querySelector('mbx-title')?.getAttribute('heading')).toBe('One');

    await once(player.media, 'loadedmetadata');
    await player.media.play();
    await expect.poll(() => player.getAttribute('src'), { timeout: 4000 }).toBe(clips[1]);
    await expect.poll(() => player.media.paused, { timeout: 4000 }).toBe(false);
    expect(player.querySelector('mbx-title')?.getAttribute('heading')).toBe('Two');

    const third = document.createElement('mbx-playlist-item');
    third.setAttribute('src', clips[2] as string);
    third.setAttribute('heading', 'Three');
    player.querySelector('mbx-playlist')?.append(third);
    await expect.poll(() => playlist?.items.length).toBe(3);
    expect(playlist?.index).toBe(1);
    expect(playlist?.upcoming?.heading).toBe('Three');
  });
});

/** The real button inside a control's shadow root. */
function inner(node: Element | null): HTMLButtonElement {
  const found = node?.shadowRoot?.querySelector('button');
  if (found === null || found === undefined) throw new Error('no button inside');
  return found;
}

describe('<mbx-playlist> outside the player', () => {
  /** A player with the bar's playlist buttons, and the list after it in the page, named with `for`. */
  async function beside(): Promise<{ player: MatteboxPlayerElement; list: HTMLElement }> {
    const clips = [silence(5), silence(5), silence(5)];
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.id = 'main';
    player.setAttribute('controls', 'custom');
    player.setAttribute('muted', '');
    player.style.width = '800px';
    player.style.height = '450px';
    player.innerHTML = `
      <mbx-control-bar>
        <mbx-play-button></mbx-play-button>
        <mbx-playlist-button></mbx-playlist-button>
      </mbx-control-bar>`;
    const holder = document.createElement('div');
    holder.innerHTML = `
      <mbx-playlist for="main" pause-on-open style="width: 320px; height: 450px">
        <mbx-playlist-item src="${clips[0]}" type="audio/wav" heading="One"></mbx-playlist-item>
        <mbx-playlist-item src="${clips[1]}" type="audio/wav" heading="Two"></mbx-playlist-item>
        <mbx-playlist-item src="${clips[2]}" type="audio/wav" heading="Three"></mbx-playlist-item>
      </mbx-playlist>
      <mbx-next-button for="main"></mbx-next-button>`;
    document.body.append(player, holder);
    const list = holder.querySelector('mbx-playlist') as HTMLElement;
    await expect.poll(() => playlistOf(player)?.items.length).toBe(3);
    return { player, list };
  }

  const rows = (list: HTMLElement): HTMLElement[] =>
    [...(list.shadowRoot?.querySelectorAll('[part~="item"]') ?? [])] as HTMLElement[];

  it('loads its items into the player it names, and shows them all the time', async () => {
    const { player, list } = await beside();
    await expect.poll(() => player.getAttribute('src')).not.toBe(null);
    expect(list.hasAttribute('outside')).toBe(true);
    expect(getComputedStyle(list).display).toBe('flex');
    expect(getComputedStyle(list).position).toBe('static');
    expect(rows(list).map((row) => row.textContent)).toEqual(['One', 'Two', 'Three']);
    expect(rows(list)[0]?.getAttribute('aria-current')).toBe('true');
    // Nothing closes it, and the bar has nothing to open.
    const close = list.shadowRoot?.querySelector('[part~="close"]') as HTMLElement;
    expect(getComputedStyle(close).display).toBe('none');
    expect((player.querySelector('mbx-playlist-button') as HTMLElement).hidden).toBe(true);
    expect(await violations(list)).toEqual([]);
  });

  it('plays the item picked, stays shown, and leaves Escape to the page', async () => {
    const { player, list } = await beside();
    await expect.poll(() => rows(list).length).toBe(3);
    rows(list)[1]?.click();
    expect(playlistOf(player)?.index).toBe(1);
    await expect.poll(() => rows(list)[1]?.getAttribute('aria-current')).toBe('true');
    expect(getComputedStyle(list).display).toBe('flex');

    // A next button outside moves the same playlist.
    const next = document.querySelector('mbx-next-button') as HTMLElement;
    await expect.poll(() => next.hidden).toBe(false);
    inner(next).click();
    expect(playlistOf(player)?.index).toBe(2);
    expect(next.hidden).toBe(true);

    let seen = 0;
    const listen = (): void => {
      seen += 1;
    };
    document.addEventListener('keydown', listen);
    rows(list)[0]?.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true }),
    );
    document.removeEventListener('keydown', listen);
    expect(seen).toBe(1);

    // `open` is for a list over the picture: here it takes no focus.
    list.setAttribute('open', '');
    expect(list.shadowRoot?.activeElement).toBe(null);
  });

  it('is the list over the picture again once moved into its player', async () => {
    const { player, list } = await beside();
    const opener = player.querySelector('mbx-playlist-button') as HTMLElement;
    player.append(list);
    await expect.poll(() => opener.hidden).toBe(false);
    expect(list.hasAttribute('outside')).toBe(false);
    expect(getComputedStyle(list).display).toBe('none');
    expect(playlistOf(player)?.items.length).toBe(3);
    inner(opener).click();
    expect(getComputedStyle(list).display).toBe('flex');
    expect(getComputedStyle(list).position).toBe('absolute');
    // Back beside the video: shown again, and the bar's button goes.
    document.body.append(list);
    await expect.poll(() => opener.hidden).toBe(true);
    expect(list.hasAttribute('outside')).toBe(true);
    expect(getComputedStyle(list).position).toBe('static');
  });
});

describe('the playlist controls', () => {
  async function mounted(): Promise<MatteboxPlayerElement> {
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('controls', 'custom');
    player.setAttribute('muted', '');
    player.style.width = '800px';
    player.style.height = '450px';
    player.innerHTML = `
      <mbx-up-next></mbx-up-next>
      <mbx-playlist label-close="Tanca" pause-on-open></mbx-playlist>
      <mbx-control-bar>
        <mbx-previous-button></mbx-previous-button>
        <mbx-play-button></mbx-play-button>
        <mbx-next-button></mbx-next-button>
        <mbx-playlist-button></mbx-playlist-button>
      </mbx-control-bar>`;
    document.body.append(player);
    await customElements.whenDefined('mattebox-player');
    createPlaylist(player).load([
      {
        src: silence(5),
        type: 'audio/wav',
        heading: 'One',
        subheading: 'S1',
        duration: 65,
        markers: [{ start: 0, end: 5, kind: 'closing-credits' }],
      },
      { src: silence(5), type: 'audio/wav', heading: 'Two' },
      { src: silence(5), type: 'audio/wav', heading: 'Three' },
    ]);
    return player;
  }

  it('pass axe-core with the list closed and open', async () => {
    const player = await mounted();
    const opener = player.querySelector('mbx-playlist-button') as HTMLElement;
    await expect.poll(() => opener.hidden).toBe(false);
    expect(await violations(player)).toEqual([]);
    inner(opener).click();
    await expect.poll(() => inner(opener).getAttribute('aria-expanded')).toBe('true');
    expect(await violations(player)).toEqual([]);
  });

  it('show next only while there is one, and previous while the list has items', async () => {
    const player = await mounted();
    const next = player.querySelector('mbx-next-button') as HTMLElement;
    const previous = player.querySelector('mbx-previous-button') as HTMLElement;
    await expect.poll(() => next.hidden).toBe(false);
    expect(previous.hidden).toBe(false);
    expect(inner(next).getAttribute('aria-label')).toBe('Next');
    inner(next).click();
    inner(next).click();
    expect(playlistOf(player)?.index).toBe(2);
    expect(next.hidden).toBe(true);
  });

  it('open a list that a script loaded, mark the item that plays, and play the one picked', async () => {
    const player = await mounted();
    const opener = player.querySelector('mbx-playlist-button') as HTMLElement;
    const panel = player.querySelector('mbx-playlist') as HTMLElement;
    await expect.poll(() => opener.hidden).toBe(false);
    expect(getComputedStyle(panel).display).toBe('none');
    inner(opener).click();
    expect(panel.hasAttribute('open')).toBe(true);
    await expect.poll(() => inner(opener).getAttribute('aria-expanded')).toBe('true');
    const rows = [...(panel.shadowRoot?.querySelectorAll('[part~="item"]') ?? [])] as HTMLElement[];
    expect(rows.map((row) => row.querySelector('[part~="item-title"]')?.textContent)).toEqual([
      'One',
      'Two',
      'Three',
    ]);
    expect(rows[0]?.getAttribute('aria-current')).toBe('true');
    expect(rows[0]?.querySelector('[part~="item-duration"]')?.textContent).toBe('1:05');
    expect(panel.shadowRoot?.activeElement).toBe(rows[0]);
    rows[1]?.click();
    expect(playlistOf(player)?.index).toBe(1);
    expect(panel.hasAttribute('open')).toBe(false);
    expect(playlistOf(player)?.items.length).toBe(3);
  });

  it('open the list from an item of the settings menu the button is inside', async () => {
    const player = await mounted();
    const opener = player.querySelector('mbx-playlist-button') as HTMLElement;
    const panel = player.querySelector('mbx-playlist') as HTMLElement;
    const settings = document.createElement('mbx-settings-menu');
    opener.before(settings);
    settings.append(opener);
    const rows = (): HTMLButtonElement[] => [
      ...(settings.shadowRoot?.querySelectorAll<HTMLButtonElement>('[part~="popup"] button') ?? []),
    ];
    await expect.poll(() => rows().map((row) => row.textContent)).toEqual(['Playlist']);
    expect(settings.hidden).toBe(false);
    expect(rows()[0]?.getAttribute('part')?.split(' ')).toEqual(
      expect.arrayContaining(['action-item', 'playlist-item', 'glyph-item']),
    );
    // The button itself draws nothing inside a menu.
    expect(inner(opener).getClientRects().length).toBe(0);
    inner(settings).click();
    rows()[0]?.click();
    expect(settings.hasAttribute('open')).toBe(false);
    expect(panel.hasAttribute('open')).toBe(true);
    // Closing the list gives the focus to the menu's button, the one the viewer pressed.
    panel.shadowRoot?.querySelector<HTMLElement>('[part~="close"]')?.click();
    expect(panel.hasAttribute('open')).toBe(false);
    expect(settings.shadowRoot?.activeElement).toBe(inner(settings));
    // Without items the item goes, and the menu with it.
    playlistOf(player)?.load([]);
    await expect.poll(() => settings.hidden).toBe(true);
  });

  it('toggle shuffle and cycle repeat from the list, with the 1 for repeat one', async () => {
    const player = await mounted();
    const panel = player.querySelector('mbx-playlist') as HTMLElement;
    await expect.poll(() => playlistOf(player)).not.toBeNull();
    const part = (name: string) =>
      panel.shadowRoot?.querySelectorAll('[part~="button"]')[
        ['shuffle', 'repeat', 'previous', 'next', 'close'].indexOf(name)
      ] as HTMLButtonElement;
    expect(part('close').getAttribute('aria-label')).toBe('Tanca');
    part('shuffle').click();
    expect(playlistOf(player)?.shuffle).toBe(true);
    await expect.poll(() => part('shuffle').getAttribute('aria-pressed')).toBe('true');
    part('repeat').click();
    part('repeat').click();
    expect(playlistOf(player)?.repeat).toBe('one');
    await expect.poll(() => part('repeat').getAttribute('aria-label')).toBe('Repeat one');
    const badge = panel.shadowRoot?.querySelector('[part~="badge"]') as HTMLElement;
    expect(badge.hidden).toBe(false);
    panel.setAttribute('open', '');
    panel.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(panel.hasAttribute('open')).toBe(false);
  });

  it('take the whole height for the list, pause while it is open, and play again on close', async () => {
    const player = await mounted();
    const opener = player.querySelector('mbx-playlist-button') as HTMLElement;
    const panel = player.querySelector('mbx-playlist') as HTMLElement;
    await expect.poll(() => opener.hidden).toBe(false);
    await once(player.media, 'loadedmetadata');
    await player.media.play();
    inner(opener).click();
    expect(panel.getBoundingClientRect().height).toBe(player.getBoundingClientRect().height);
    expect(player.media.paused).toBe(true);
    inner(opener).click();
    expect(panel.hasAttribute('open')).toBe(false);
    await expect.poll(() => player.media.paused).toBe(false);
  });

  it('offer the next item over the closing credits, play it, or stay on this one', async () => {
    const player = await mounted();
    const card = player.querySelector('mbx-up-next') as HTMLElement;
    await expect.poll(() => card.hidden).toBe(false);
    expect(player.hasAttribute('upnext')).toBe(true);
    const part = (name: string) =>
      card.shadowRoot?.querySelector(`[part~="${name}"]`) as HTMLElement;
    expect(part('heading').textContent).toBe('Up next');
    expect(part('title').textContent).toBe('Two');
    expect(part('button').getAttribute('aria-label')).toBe('Close');
    part('button').click();
    expect(card.hidden).toBe(true);
    expect(player.hasAttribute('upnext')).toBe(false);
    // Another item, a fresh card: the close held for the first item only.
    playlistOf(player)?.select(1);
    playlistOf(player)?.select(0);
    await expect.poll(() => card.hidden).toBe(false);
    part('play').click();
    expect(playlistOf(player)?.index).toBe(1);
    await expect.poll(() => card.hidden).toBe(true);
  });
});

describe("the list's ground", () => {
  it('is the popup token of the player, beside the picture and as a sheet', async () => {
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('controls', 'custom');
    player.setAttribute('layout', 'regular');
    player.style.width = '800px';
    player.style.height = '450px';
    player.innerHTML = '<mbx-playlist open></mbx-playlist>';
    document.body.append(player);
    await customElements.whenDefined('mattebox-player');
    createPlaylist(player).load([{ src: silence(5), type: 'audio/wav', heading: 'One' }]);
    const panel = player.querySelector('mbx-playlist') as HTMLElement;
    const header = panel.shadowRoot?.querySelector('[part~="header"]') as HTMLElement;
    await expect.poll(() => panel.getAttribute('layout')).toBe('regular');
    // Without the token, the colours drawn for a dark picture.
    expect(getComputedStyle(panel).backgroundColor).toBe('rgba(28, 28, 32, 0.95)');
    player.style.setProperty('--mbx-popup', 'rgb(250, 249, 246)');
    expect(getComputedStyle(panel).backgroundColor).toBe('rgb(250, 249, 246)');

    player.setAttribute('layout', 'compact');
    await expect.poll(() => panel.getAttribute('layout')).toBe('compact');
    expect(getComputedStyle(header).backgroundColor).toBe('rgb(250, 249, 246)');
    player.style.removeProperty('--mbx-popup');
    expect(getComputedStyle(header).backgroundColor).toBe('rgb(28, 28, 32)');
  });
});

describe('the list on a compact player', () => {
  it('is a sheet inside the player, and beside the picture again on a larger player', async () => {
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('controls', 'custom');
    player.style.width = '390px';
    player.style.height = '219px';
    player.innerHTML = '<mbx-playlist></mbx-playlist>';
    document.body.append(player);
    await customElements.whenDefined('mattebox-player');
    createPlaylist(player).load([{ src: silence(5), type: 'audio/wav', heading: 'One' }]);
    const panel = player.querySelector('mbx-playlist') as HTMLElement;

    await expect.poll(() => panel.getAttribute('layout')).toBe('compact');
    panel.setAttribute('open', '');
    // The sheet's host covers the player and nothing of the page around it.
    expect(getComputedStyle(panel).position).toBe('absolute');
    const box = player.getBoundingClientRect();
    const sheet = panel.getBoundingClientRect();
    expect([sheet.left, sheet.top, sheet.width, sheet.height].map(Math.round)).toEqual(
      [box.left, box.top, box.width, box.height].map(Math.round),
    );
    // A press beside the list, on the dimmed picture, closes it.
    panel.click();
    expect(panel.hasAttribute('open')).toBe(false);

    player.style.width = '800px';
    player.style.height = '450px';
    await expect.poll(() => panel.getAttribute('layout')).toBe('regular');
    panel.setAttribute('open', '');
    expect(getComputedStyle(panel).position).toBe('absolute');
  });
});

describe("the list's header", () => {
  /** A player of a size, with a list of four items open. */
  async function opened(width: number, height: number, layout: string): Promise<ShadowRoot> {
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('controls', 'custom');
    player.style.width = `${width}px`;
    player.style.height = `${height}px`;
    player.innerHTML = '<mbx-playlist></mbx-playlist>';
    document.body.append(player);
    await customElements.whenDefined('mattebox-player');
    createPlaylist(player).load(
      ['One', 'Two', 'Three', 'Four'].map((heading) => ({
        src: silence(5),
        type: 'audio/wav',
        heading,
      })),
    );
    const panel = player.querySelector('mbx-playlist') as HTMLElement;
    await expect.poll(() => panel.getAttribute('layout')).toBe(layout);
    panel.setAttribute('open', '');
    return panel.shadowRoot as ShadowRoot;
  }

  /** The box of a part of the list. */
  const box = (root: ShadowRoot, part: string): DOMRect =>
    (root.querySelector(`[part~="${part}"]`) as HTMLElement).getBoundingClientRect();

  it('is one row on a compact player, Close last, with three items in view', async () => {
    const root = await opened(390, 219, 'compact');
    const heading = box(root, 'heading');
    const controls = box(root, 'controls');
    const close = box(root, 'close');
    // One row: the controls and Close start within the heading's height.
    expect(controls.top).toBeLessThan(heading.bottom);
    expect(close.top).toBeLessThan(heading.bottom);
    expect(heading.right).toBeLessThanOrEqual(controls.left);
    expect(controls.right).toBeLessThanOrEqual(close.left);
    // A finger's measure.
    expect(Math.round(close.width)).toBe(44);
    expect(Math.round(close.height)).toBe(44);
    // The third item is whole, inside the list.
    const list = box(root, 'list');
    const third = root.querySelectorAll('[part~="item"]')[2] as HTMLElement;
    expect(third.getBoundingClientRect().bottom).toBeLessThanOrEqual(list.bottom);
  });

  it('is one row on a larger player too, Close last', async () => {
    const root = await opened(800, 450, 'regular');
    const heading = box(root, 'heading');
    const controls = box(root, 'controls');
    const close = box(root, 'close');
    expect(controls.top).toBeLessThan(heading.bottom);
    expect(close.top).toBeLessThan(heading.bottom);
    expect(heading.right).toBeLessThanOrEqual(controls.left);
    expect(controls.right).toBeLessThanOrEqual(close.left);
  });

  it('tabs through the header in the order it reads', async () => {
    const root = await opened(800, 450, 'regular');
    const labels = [...root.querySelectorAll('[part~="header"] [part~="button"]')].map((button) =>
      (button.getAttribute('part') ?? '').replace('button ', ''),
    );
    expect(labels[labels.length - 1]).toBe('close');
  });
});

describe('the list on a compact player with drawer', () => {
  /** A compact player with a drawer, with a list of eight items. */
  async function paged(): Promise<[MatteboxPlayerElement, HTMLElement]> {
    const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
    player.setAttribute('controls', 'custom');
    player.setAttribute('drawer', '');
    player.style.width = '390px';
    player.style.height = '219px';
    player.innerHTML = '<mbx-playlist-button></mbx-playlist-button><mbx-playlist></mbx-playlist>';
    document.body.append(player);
    await customElements.whenDefined('mattebox-player');
    createPlaylist(player).load(
      ['One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight'].map((heading) => ({
        src: silence(5),
        type: 'audio/wav',
        heading,
      })),
    );
    const panel = player.querySelector('mbx-playlist') as HTMLElement;
    await expect.poll(() => panel.getAttribute('layout')).toBe('compact');
    return [player, panel];
  }

  /** The drawer the list shows in, or null. */
  const drawer = (panel: HTMLElement): HTMLDialogElement | null =>
    panel.shadowRoot?.querySelector<HTMLDialogElement>('dialog[part~="drawer"]') ?? null;
  const part = (panel: HTMLElement, name: string): HTMLElement =>
    panel.shadowRoot?.querySelector(`[part~="${name}"]`) as HTMLElement;

  it('is a modal dialog over the page, with more of the list than the player holds', async () => {
    const [player, panel] = await paged();
    panel.setAttribute('open', '');
    const dialog = drawer(panel);
    expect(dialog?.matches(':modal')).toBe(true);
    expect(dialog?.getAttribute('aria-label')).toBe('Playlist');
    expect(panel.hasAttribute('in-drawer')).toBe(true);
    const header = part(panel, 'header');
    const list = part(panel, 'list');
    expect(header.parentElement).toBe(dialog);
    expect(list.parentElement).toBe(dialog);
    // The list ends at the foot of the viewport, under its header, and is
    // taller than the whole player.
    expect(Math.round(list.getBoundingClientRect().bottom)).toBe(window.innerHeight);
    expect(Math.round(header.getBoundingClientRect().bottom)).toBe(
      Math.round(list.getBoundingClientRect().top),
    );
    expect(list.getBoundingClientRect().height).toBeGreaterThan(
      player.getBoundingClientRect().height,
    );
    // The dialog dims the page: the element over the player draws nothing.
    expect(getComputedStyle(panel).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    // The item that plays has the focus.
    expect(panel.shadowRoot?.activeElement?.getAttribute('aria-current')).toBe('true');
  });

  it('closes with Close, and the header and the list go back to the element', async () => {
    const [player, panel] = await paged();
    panel.setAttribute('open', '');
    part(panel, 'close').click();
    expect(panel.hasAttribute('open')).toBe(false);
    expect(panel.hasAttribute('in-drawer')).toBe(false);
    expect(drawer(panel)).toBeNull();
    const root = panel.shadowRoot;
    expect(part(panel, 'header').parentNode).toBe(root);
    expect(part(panel, 'list').parentNode).toBe(root);
    // The header is before the list still.
    expect(part(panel, 'header').nextElementSibling).toBe(part(panel, 'list'));
    expect(player.querySelector('mbx-playlist-button')?.shadowRoot?.activeElement).not.toBeNull();
  });

  it('closes on a press on the dim, and on a picked item', async () => {
    const [player, panel] = await paged();
    panel.setAttribute('open', '');
    drawer(panel)?.click();
    expect(panel.hasAttribute('open')).toBe(false);
    expect(drawer(panel)).toBeNull();

    panel.setAttribute('open', '');
    expect(drawer(panel)).not.toBeNull();
    panel.shadowRoot?.querySelectorAll<HTMLElement>('[part~="item"]')[2]?.click();
    expect(playlistOf(player)?.index).toBe(2);
    expect(panel.hasAttribute('open')).toBe(false);
    expect(drawer(panel)).toBeNull();
  });

  it('stays inside the player without the attribute', async () => {
    const [player, panel] = await paged();
    player.removeAttribute('drawer');
    panel.setAttribute('open', '');
    expect(drawer(panel)).toBeNull();
    expect(panel.hasAttribute('in-drawer')).toBe(false);
    expect(getComputedStyle(panel).backgroundColor).toBe('rgba(0, 0, 0, 0.5)');
  });

  it("follows its own drawer over the player's", async () => {
    const [player, panel] = await paged();
    // Off on the list, on for the player: the list stays inside the player.
    panel.setAttribute('drawer', 'off');
    panel.setAttribute('open', '');
    expect(drawer(panel)).toBeNull();
    panel.removeAttribute('open');
    // On for the list alone.
    player.removeAttribute('drawer');
    panel.setAttribute('drawer', '');
    panel.setAttribute('open', '');
    expect(drawer(panel)).not.toBeNull();
    expect(panel.hasAttribute('in-drawer')).toBe(true);
  });

  it('goes back inside the player when the player is no longer compact', async () => {
    const [player, panel] = await paged();
    panel.setAttribute('open', '');
    expect(drawer(panel)).not.toBeNull();
    player.style.width = '800px';
    player.style.height = '450px';
    await expect.poll(() => drawer(panel)).toBeNull();
    expect(panel.hasAttribute('open')).toBe(true);
    expect(part(panel, 'list').parentNode).toBe(panel.shadowRoot);
  });
});

describe('the preload of the next item', () => {
  const MASTER = `#EXTM3U
#EXT-X-VERSION:7
#EXT-X-STREAM-INF:BANDWIDTH=300000,CODECS="avc1.42c015",RESOLUTION=480x270
v1.m3u8
`;
  const MEDIA = `#EXTM3U
#EXT-X-VERSION:7
#EXT-X-TARGETDURATION:4
#EXT-X-MEDIA-SEQUENCE:0
#EXT-X-PLAYLIST-TYPE:VOD
#EXT-X-MAP:URI="init.mp4"
#EXTINF:4.0,
seg1.m4s
#EXT-X-ENDLIST
`;
  const HLS = 'application/vnd.apple.mpegurl';

  it('reaches the engine, and the next item then starts without a second manifest request', async () => {
    const fetched: string[] = [];
    const player = new MatteboxPlayerElement({
      handlers: [
        matteboxHandler({
          stages: [hlsCmaf()],
          transport: {
            fetchImpl: (url: string) => {
              const path = new URL(url).pathname;
              fetched.push(path);
              const body = path.endsWith('master.m3u8')
                ? MASTER
                : path.endsWith('v1.m3u8')
                  ? MEDIA
                  : null;
              return Promise.resolve(
                body === null
                  ? new Response(null, { status: 404 })
                  : new Response(body, { status: 200, headers: { 'content-type': HLS } }),
              );
            },
            retry: { maxAttempts: 1 },
          },
        }),
      ],
    });
    player.setAttribute('muted', '');
    document.body.append(player);
    const playlist = createPlaylist(player, { skipOnError: false });
    playlist.load([
      { src: 'https://cdn.test/a/master.m3u8', type: HLS },
      { src: 'https://cdn.test/b/master.m3u8', type: HLS },
    ]);
    await expect.poll(() => fetched).toContain('/a/v1.m3u8');
    expect(fetched).not.toContain('/b/master.m3u8');

    // The last seconds of the first item, without playing it.
    Object.defineProperty(player.media, 'duration', { configurable: true, value: 4 });
    player.media.dispatchEvent(new Event('timeupdate'));
    await expect.poll(() => fetched).toContain('/b/master.m3u8');
    // The engine keeps the bytes once it has read them.
    await new Promise((resolve) => setTimeout(resolve, 50));

    playlist.next();
    await expect.poll(() => fetched).toContain('/b/v1.m3u8');
    expect(player.player?.session?.source.url).toBe('https://cdn.test/b/master.m3u8');
    expect(fetched.filter((path) => path === '/b/master.m3u8')).toHaveLength(1);
    expect(fetched.filter((path) => path === '/a/master.m3u8')).toHaveLength(1);
  });

  /** An engine player over the fake CDN, with a connector that resolves an id to its master playlist. */
  function connected(fetched: string[], asked: string[]): MatteboxPlayerElement {
    return new MatteboxPlayerElement({
      connectors: [
        {
          type: 'example/show',
          fetch: async (id) => {
            asked.push(id);
            return { id };
          },
          resolve: (data) => {
            const { id } = data as { id: string };
            return {
              sources: [{ url: `https://cdn.test/${id}/master.m3u8`, type: HLS }],
              metadata: { title: `Show ${id}`, image: `https://cdn.test/${id}.jpg` },
            };
          },
        },
      ],
      handlers: [
        matteboxHandler({
          stages: [hlsCmaf()],
          transport: {
            fetchImpl: (url: string) => {
              const path = new URL(url).pathname;
              fetched.push(path);
              const body = path.endsWith('master.m3u8')
                ? MASTER
                : path.endsWith('v1.m3u8')
                  ? MEDIA
                  : null;
              return Promise.resolve(
                body === null
                  ? new Response(null, { status: 404 })
                  : new Response(body, { status: 200, headers: { 'content-type': HLS } }),
              );
            },
            retry: { maxAttempts: 1 },
          },
        }),
      ],
    });
  }

  it('resolves a connector item ahead, so its start asks the content API nothing', async () => {
    const fetched: string[] = [];
    const asked: string[] = [];
    const player = connected(fetched, asked);
    player.setAttribute('muted', '');
    document.body.append(player);
    const playlist = createPlaylist(player, { skipOnError: false });
    playlist.load([
      { src: 'a', type: 'example/show' },
      { src: 'b', type: 'example/show' },
    ]);
    await expect.poll(() => fetched).toContain('/a/v1.m3u8');
    expect(asked).toEqual(['a']);

    Object.defineProperty(player.media, 'duration', { configurable: true, value: 4 });
    player.media.dispatchEvent(new Event('timeupdate'));
    await expect.poll(() => fetched).toContain('/b/master.m3u8');
    expect(asked).toEqual(['a', 'b']);
    // What the up next card and the system's controls show of the next item.
    expect(player.player?.preloaded?.metadata?.title).toBe('Show b');
    await new Promise((resolve) => setTimeout(resolve, 50));

    playlist.next();
    await expect.poll(() => fetched).toContain('/b/v1.m3u8');
    expect(asked).toEqual(['a', 'b']);
    expect(player.programme?.metadata?.title).toBe('Show b');
    expect(fetched.filter((path) => path === '/b/master.m3u8')).toHaveLength(1);
  });

  it('plays an item with the programme data the page gave, without a fetch', async () => {
    const fetched: string[] = [];
    const asked: string[] = [];
    const player = connected(fetched, asked);
    player.setAttribute('muted', '');
    document.body.append(player);
    const playlist = createPlaylist(player, { skipOnError: false });
    playlist.load([{ src: 'c', type: 'example/show', programmeData: { id: 'c' } }]);
    await expect.poll(() => fetched).toContain('/c/v1.m3u8');
    expect(asked).toEqual([]);
    expect(player.hasAttribute('src')).toBe(false);
  });
});
