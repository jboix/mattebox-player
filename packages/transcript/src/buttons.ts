/**
 * <mbx-transcript-button>: opens and closes the transcript of its player.
 * It reads pressed while the transcript is open. Hidden without an
 * `<mbx-transcript>` in the player, and where that element has nothing it
 * can read. A transcript outside the player shows all the time, so the
 * button hides for it too. The glyph is the default content of the `icon`
 * slot.
 *
 * Inside a menu, as in <mbx-settings-menu>, the button is an item of that
 * menu instead, with the same name and glyph. The menu closes on a press,
 * and the transcript opens.
 */
import type { MenuAddition, PlayerHost } from '@mattebox/player';
import BUTTON_STYLE from './button.css?inline';
import { icon } from './icons.js';
import type {} from './messages.js';
import { button, style, TranscriptControl } from './ui.js';

export class MbxTranscriptButton extends TranscriptControl {
  static get observedAttributes(): readonly string[] {
    return ['label'];
  }

  declare private readonly button: HTMLButtonElement;

  constructor() {
    super();
    const root = this.attachShadow({ mode: 'open' });
    this.button = button('button');
    const slot = document.createElement('slot');
    slot.name = 'icon';
    slot.append(icon('transcript'));
    this.button.append(slot);
    this.button.addEventListener('click', () => {
      this.toggle();
    });
    root.append(style(BUTTON_STYLE), this.button);
  }

  /** Opens the transcript, or closes it. */
  private toggle(): void {
    const panel = this.panel();
    if (panel !== null && !panel.hasAttribute('unavailable')) panel.toggleAttribute('open');
  }

  /** What a menu around the button draws for it: one item. Null where the button would be hidden. */
  menuAddition(): MenuAddition | null {
    const panel = this.panel();
    if (this.player === null || panel === null || panel.hasAttribute('unavailable')) return null;
    // The page's own glyph, when it slotted one.
    const own = this.querySelector(':scope > svg[slot="icon"]');
    return {
      entries: [
        {
          name: 'transcript',
          label: this.word('label', 'transcript', 'Transcript'),
          glyph: () => {
            if (own === null) return icon('transcript');
            const copy = own.cloneNode(true) as SVGSVGElement;
            copy.removeAttribute('slot');
            copy.setAttribute('aria-hidden', 'true');
            return copy;
          },
          onSelect: () => {
            this.toggle();
          },
        },
      ],
      active: false,
      clear: () => {},
      independent: true,
    };
  }

  /** The transcript of the player. */
  private panel(): HTMLElement | null {
    return this.player?.querySelector('mbx-transcript') ?? null;
  }

  protected override attach(player: PlayerHost): void {
    // The transcript says by its attributes whether it is open and whether it can open.
    const watcher = new MutationObserver(() => {
      this.render();
    });
    // The panel may come after the button, and a page may move it out of the player and back.
    const follow = (): void => {
      watcher.disconnect();
      const panel = this.panel();
      if (panel !== null) {
        watcher.observe(panel, { attributes: true, attributeFilter: ['open', 'unavailable'] });
      }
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

  protected render(): void {
    const panel = this.panel();
    const open = panel?.hasAttribute('open') === true;
    this.button.setAttribute('aria-label', this.word('label', 'transcript', 'Transcript'));
    this.button.setAttribute('aria-expanded', String(open));
    this.button.setAttribute('aria-pressed', String(open));
    this.hidden = panel === null || panel.hasAttribute('unavailable');
    // A menu around the button draws its item again. In the bar nobody listens.
    this.dispatchEvent(new Event('menuchange', { bubbles: true }));
  }
}
