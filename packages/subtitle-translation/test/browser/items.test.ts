/**
 * <mbx-subtitle-translation-items> inside the player's real subtitles
 * menu. The test writes the player's attributes itself, as
 * <mbx-subtitle-translation> does, so no translator runs here.
 */
import { MatteboxPlayerElement } from '@mattebox/player';
import { nativeHandler } from '@mattebox/player-core';
import '@mattebox/player-subtitle-translation';
import { afterEach, describe, expect, it } from 'vitest';
import { once, silence } from '../../../player/test/browser/helpers.js';

afterEach(() => {
  document.body.replaceChildren();
});

/** A player that plays, with the subtitles menu in its bar and the translated languages' element in the menu. */
async function mount(): Promise<{
  readonly player: MatteboxPlayerElement;
  readonly menu: HTMLElement;
  readonly element: HTMLElement;
}> {
  const player = new MatteboxPlayerElement({ handlers: [nativeHandler()] });
  player.setAttribute('controls', 'custom');
  // A blob URL has no extension, so the type is the page's to give.
  player.setAttribute('type', 'audio/wav');
  player.setAttribute('muted', '');
  const bar = document.createElement('mbx-control-bar');
  const menu = document.createElement('mbx-subtitles-menu');
  const element = document.createElement('mbx-subtitle-translation-items');
  menu.append(element);
  bar.append(menu);
  player.append(bar);
  const loaded = once(player, 'sourcechange');
  player.setAttribute('src', silence(2));
  document.body.append(player);
  await loaded;
  return { player, menu, element };
}

/** Every item of the menu's popup. */
function items(menu: HTMLElement): HTMLButtonElement[] {
  return [
    ...(menu.shadowRoot?.querySelectorAll<HTMLButtonElement>('[part~="popup"] button') ?? []),
  ];
}

/** Opens the popup, as a viewer does. */
function open(menu: HTMLElement): void {
  menu.shadowRoot?.querySelector('button')?.click();
}

/** What <mbx-subtitle-translation> writes while a Japanese track shows. */
function offer(player: HTMLElement): void {
  player.setAttribute('subtitle-translation-languages', 'de en es');
  player.setAttribute('subtitle-translation', 'off');
  player.setAttribute('subtitle-translation-source', 'ja');
}

describe('<mbx-subtitle-translation-items>', () => {
  it('adds nothing until a track to translate shows, then a link named after its language', async () => {
    const { player, menu } = await mount();
    const texts = (): Array<string | null> => items(menu).map((item) => item.textContent);
    // Nothing shows: the menu has nothing to list, and stays hidden.
    expect(menu.hidden).toBe(true);
    player.setAttribute('subtitle-translation-languages', 'de en es');
    player.setAttribute('subtitle-translation', 'off');
    // Languages without a track they translate: there is nothing to name.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(menu.hidden).toBe(true);
    player.setAttribute('subtitle-translation-source', 'ja');
    // The link says what it translates, and that it does not yet.
    await expect.poll(texts).toEqual(['Off', 'Translate from JapaneseOff', 'Settings']);
    expect(menu.hidden).toBe(false);
    const link = items(menu)[1];
    expect(link?.getAttribute('part')).toContain('translate-item');
    expect(link?.querySelector('svg')).not.toBeNull();
    expect(link?.querySelector('[part~="item-detail"]')?.textContent).toBe('Off');
    // The page: the track's own words first, then the viewer's languages, then the others by name.
    open(menu);
    link?.click();
    expect(texts()).toEqual([
      'Translate from Japanese',
      'Original',
      'English',
      'German',
      'Spanish',
    ]);
    expect(items(menu)[1]?.getAttribute('aria-checked')).toBe('true');
    const headings = [...(menu.shadowRoot?.querySelectorAll('[part~="section-label"]') ?? [])].map(
      (node) => node.textContent,
    );
    expect(headings).toContain('Your languages');
    expect(headings).toContain('Other languages');
  });

  it("writes the language chosen, says it at the link's end, and goes off with any other choice", async () => {
    const { player, menu } = await mount();
    const texts = (): Array<string | null> => items(menu).map((item) => item.textContent);
    const first = ['Off', 'Translate from JapaneseGerman', 'Settings'];
    offer(player);
    await expect.poll(() => items(menu).length).toBe(3);
    open(menu);
    items(menu)[1]?.click();
    items(menu)[3]?.click();
    expect(player.getAttribute('subtitle-translation')).toBe('de');
    // The menu stays on the page of languages, with the check moved from Original.
    await expect.poll(() => items(menu)[3]?.getAttribute('aria-checked')).toBe('true');
    expect(texts()).toEqual([
      'Translate from Japanese',
      'Original',
      'English',
      'German',
      'Spanish',
    ]);
    expect(items(menu)[1]?.getAttribute('aria-checked')).toBe('false');
    // Back on the first page, the link says the language.
    items(menu)[0]?.click();
    expect(texts()).toEqual(first);
    // The menu's own choice stays checked: the translation is how it reads, not another choice.
    expect(items(menu)[0]?.getAttribute('aria-checked')).toBe('true');
    expect(menu.shadowRoot?.querySelector('slot[name="icon-on"]')?.hasAttribute('hidden')).toBe(
      true,
    );
    player.setAttribute('subtitle-translation-progress', '40');
    await expect
      .poll(() => items(menu)[1]?.querySelector('[part~="item-detail"]')?.textContent)
      .toBe('German 40%');
    player.removeAttribute('subtitle-translation-progress');
    await expect
      .poll(() => items(menu)[1]?.querySelector('[part~="item-detail"]')?.textContent)
      .toBe('German');
    // Original writes off.
    items(menu)[1]?.click();
    items(menu)[1]?.click();
    expect(player.getAttribute('subtitle-translation')).toBe('off');
    await expect.poll(() => items(menu)[1]?.getAttribute('aria-checked')).toBe('true');
    items(menu)[0]?.click();
    // A choice in the menu's own list writes off too: the row shows as it is written.
    player.setAttribute('subtitle-translation', 'de');
    await expect.poll(texts).toEqual(first);
    items(menu)[0]?.click();
    expect(player.getAttribute('subtitle-translation')).toBe('off');
    // The track stopped showing: the link goes.
    player.removeAttribute('subtitle-translation-source');
    await expect.poll(() => menu.hidden).toBe(true);
  });

  it('takes its words from its own attributes', async () => {
    const { player, menu, element } = await mount();
    offer(player);
    await expect.poll(() => items(menu).length).toBe(3);
    element.setAttribute('label', 'Tradueix de: {language}');
    element.setAttribute('label-off', 'No');
    element.setAttribute('label-original', 'Sense traduir');
    element.setAttribute('label-your-languages', 'Els teus idiomes');
    element.setAttribute('label-other-languages', 'Altres idiomes');
    expect(items(menu).map((item) => item.textContent)).toEqual([
      'Off',
      'Tradueix de: JapaneseNo',
      'Settings',
    ]);
    open(menu);
    items(menu)[1]?.click();
    expect(items(menu)[1]?.textContent).toBe('Sense traduir');
    const headings = [...(menu.shadowRoot?.querySelectorAll('[part~="section-label"]') ?? [])].map(
      (node) => node.textContent,
    );
    expect(headings).toContain('Els teus idiomes');
    expect(headings).toContain('Altres idiomes');
  });
});
