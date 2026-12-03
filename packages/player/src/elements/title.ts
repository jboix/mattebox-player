/**
 * <mbx-title>: the heading, the subheading and the artwork of what plays,
 * as a lower third across the picture above the bar: a scrim that fades
 * upward, the artwork in the first column, the two lines in the second,
 * so a heading alone sits on a band and never floats. The content comes
 * from attributes, `heading`,
 * `subheading` and `artwork`, because the stream carries none of it: a page
 * writes what it knows, and a Cast receiver writes what the sender said.
 * A heading or subheading the page leaves out takes the programme's title
 * or subtitle, from what a connector resolved. The artwork comes from the
 * attribute only: the programme's image is the poster already. With none,
 * the element draws nothing.
 *
 * A compact player shows the heading alone, on one line at the top of the
 * picture. `full` keeps the artwork, the subheading and the heading's
 * lines there, for a narrow player that has the room, such as a card for
 * sound alone. The stylesheet reads it, and the script does not.
 *
 * Shown while the video is paused, which includes before the first play,
 * and hidden while it plays. A drag on the seek bar and a switch to another
 * source keep the state from before, so a seek while playing never shows
 * it. The element carries `playing` for that rule,
 * so a page changes it in CSS: `mattebox-player[started] mbx-title
 * { display: none }` keeps it to the time before the first play, like the
 * poster, and `mattebox-player:hover mbx-title { display: flex }` brings it
 * back on hover. The height of the bar's rows, its box less the fade it
 * pads itself with, goes on the host as `--mbx-bar-rows`, so the text sits
 * just above the seek row while the band runs under the bar to the bottom
 * edge, one ramp with the bar's own fade. The scrim is the page's to
 * override. Placed first among the screens, so the start button, the
 * error screen and the spinner paint over its band.
 */
import { el } from '../dom.js';
import type { PlayerHost } from '../host.js';
import { Component } from './component.js';
import { HELD, shownPaused, style } from './shared.js';
import STYLE from './title.css?inline';

export class MbxTitle extends Component {
  static get observedAttributes(): readonly string[] {
    return ['heading', 'subheading', 'artwork'];
  }

  declare private readonly artwork: HTMLImageElement;
  declare private readonly heading: HTMLElement;
  declare private readonly subheading: HTMLElement;
  /** Watches the player's box: the height of the bar's rows decides where the text sits. */
  declare private resizer: ResizeObserver | null;

  constructor() {
    super();
    this.resizer = null;
    const root = this.attachShadow({ mode: 'open' });
    this.artwork = el('img', 'artwork');
    this.artwork.alt = '';
    this.artwork.hidden = true;
    const text = el('div', 'text');
    this.heading = el('div', 'heading');
    this.subheading = el('div', 'subheading');
    text.append(this.heading, this.subheading);
    root.append(style(STYLE), this.artwork, text);
  }

  protected override attach(player: PlayerHost): void {
    this.listen(player.media, ['play', 'pause', 'ended', 'emptied'], () => {
      this.state(player);
    });
    this.observe(player, HELD, () => {
      this.state(player);
    });
    this.listen(player, ['programmechange'], () => {
      this.render();
    });
    if (typeof ResizeObserver !== 'undefined') {
      this.resizer = new ResizeObserver(() => {
        this.fit(player);
      });
      this.resizer.observe(player);
      // The bar's rows change height with the player's size tier, without
      // the player's box changing.
      const bar = player.querySelector('mbx-control-bar');
      if (bar !== null) this.resizer.observe(bar);
    }
    this.fit(player);
    this.state(player);
    this.render();
  }

  protected override detach(): void {
    this.resizer?.disconnect();
    this.resizer = null;
    this.removeAttribute('playing');
    this.style.removeProperty('--mbx-bar-rows');
  }

  /** `playing` on the element, for its own stylesheet and the page's. */
  private state(player: PlayerHost): void {
    // The pause of a drag or of a switch to another source is no pause.
    this.toggleAttribute('playing', !shownPaused(player));
  }

  /** The height of the bar's rows: its box less the padding above them, which is its fade. Zero without a bar. */
  private fit(player: PlayerHost): void {
    const bar = player.querySelector('mbx-control-bar');
    let rows = 0;
    if (bar !== null) {
      const top = Number.parseFloat(getComputedStyle(bar).paddingTop) || 0;
      rows = Math.max(0, bar.getBoundingClientRect().height - top);
    }
    this.style.setProperty('--mbx-bar-rows', `${rows}px`);
  }

  protected override render(): void {
    const metadata = this.player?.programme?.metadata;
    const heading = this.getAttribute('heading') ?? metadata?.title ?? '';
    const subheading = this.getAttribute('subheading') ?? metadata?.subtitle ?? '';
    const artwork = this.getAttribute('artwork');
    this.heading.textContent = heading;
    this.subheading.textContent = subheading;
    if (artwork === null) {
      this.artwork.removeAttribute('src');
      this.artwork.hidden = true;
    } else {
      this.artwork.src = artwork;
      this.artwork.hidden = false;
    }
    this.toggleAttribute('empty', heading === '' && subheading === '' && artwork === null);
  }
}
