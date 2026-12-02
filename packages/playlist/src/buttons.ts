/**
 * The playlist's buttons for the control bar:
 *
 * - <mbx-playlist-button> opens and closes the list, the player's
 *   <mbx-playlist>. Hidden without one in the player, or without items. A
 *   list outside the player shows all the time, so the button hides for it.
 * - <mbx-previous-button> goes to the previous item, or back to the start
 *   of this one after its first seconds. Hidden without items.
 * - <mbx-next-button> goes to the next item. Hidden when there is none.
 *
 * The name of each comes from `label`; the glyph from the `icon` slot.
 *
 * Inside a menu, as in <mbx-settings-menu>, <mbx-playlist-button> is an
 * item of that menu instead, with the same name and glyph. The menu
 * closes on a press, and the list opens.
 */
import type { MenuAddition, Messages, PlayerHost } from '@mattebox/player';
import BUTTON_STYLE from './button.css?inline';
import type { IconName } from './icons.js';
import { icon } from './icons.js';
import { button, PlaylistControl, style } from './ui.js';

abstract class PlaylistButton extends PlaylistControl {
  static get observedAttributes(): readonly string[] {
    return ['label'];
  }

  declare protected readonly button: HTMLButtonElement;

  constructor(glyph: IconName) {
    super();
    const root = this.attachShadow({ mode: 'open' });
    this.button = button('button');
    const slot = document.createElement('slot');
    slot.name = 'icon';
    slot.append(icon(glyph));
    this.button.append(slot);
    this.button.addEventListener('click', () => {
      this.press();
    });
    root.append(style(BUTTON_STYLE), this.button);
  }

  /** The id and the English of the name it has without a `label`. */
  protected abstract name(): readonly [keyof Messages, string];

  protected abstract press(): void;

  /** Whether it shows, for the playlist as it stands. */
  protected abstract shown(): boolean;

  protected render(): void {
    this.button.setAttribute('aria-label', this.word('label', ...this.name()));
    this.hidden = !this.shown();
  }
}

export class MbxPlaylistButton extends PlaylistButton {
  constructor() {
    super('playlist');
  }

  /** The list this button opens: the player's <mbx-playlist>. */
  private list(): HTMLElement | null {
    return this.player?.querySelector('mbx-playlist') ?? null;
  }

  protected override attach(player: PlayerHost): void {
    // The list opens and closes by its `open` attribute; follow it.
    const watcher = new MutationObserver(() => {
      this.render();
    });
    // The list may come after the button, and a page may move it out of the player and back.
    const follow = (): void => {
      watcher.disconnect();
      const list = this.list();
      if (list !== null) watcher.observe(list, { attributes: true, attributeFilter: ['open'] });
      this.render();
    };
    const children = new MutationObserver(follow);
    children.observe(player, { childList: true, subtree: true });
    follow();
    this.keep(() => {
      watcher.disconnect();
      children.disconnect();
    });
  }

  protected name(): readonly [keyof Messages, string] {
    return ['playlist', 'Playlist'];
  }

  protected press(): void {
    const list = this.list();
    if (list !== null) list.toggleAttribute('open');
  }

  protected shown(): boolean {
    const list = this.list();
    this.button.setAttribute('aria-expanded', String(list?.hasAttribute('open') === true));
    return list !== null && (this.playlist?.items.length ?? 0) > 0;
  }

  protected override render(): void {
    super.render();
    // A menu around the button draws its item again. In the bar nobody listens.
    this.dispatchEvent(new Event('menuchange', { bubbles: true }));
  }

  /** What a menu around the button draws for it: one item. Null where the button would be hidden. */
  menuAddition(): MenuAddition | null {
    if (this.player === null || !this.shown()) return null;
    // The page's own glyph, when it slotted one.
    const own = this.querySelector(':scope > svg[slot="icon"]');
    return {
      entries: [
        {
          name: 'playlist',
          label: this.word('label', ...this.name()),
          glyph: () => {
            if (own === null) return icon('playlist');
            const copy = own.cloneNode(true) as SVGSVGElement;
            copy.removeAttribute('slot');
            copy.setAttribute('aria-hidden', 'true');
            return copy;
          },
          onSelect: () => {
            this.press();
          },
        },
      ],
      active: false,
      clear: () => {},
      independent: true,
    };
  }
}

export class MbxPreviousButton extends PlaylistButton {
  constructor() {
    super('previous');
  }

  protected name(): readonly [keyof Messages, string] {
    return ['playlistPrevious', 'Previous'];
  }

  protected press(): void {
    this.playlist?.previous();
  }

  protected shown(): boolean {
    return (this.playlist?.items.length ?? 0) > 0;
  }
}

export class MbxNextButton extends PlaylistButton {
  constructor() {
    super('next');
  }

  protected name(): readonly [keyof Messages, string] {
    return ['playlistNext', 'Next'];
  }

  protected press(): void {
    this.playlist?.next();
  }

  protected shown(): boolean {
    return this.playlist?.hasNext() === true;
  }
}
