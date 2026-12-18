/**
 * <mbx-volume>: the mute button with the slider unfolding from it under
 * the pointer or keyboard focus, the way a bar keeps its width for the
 * rest. The two are its children, in light DOM, so the page labels and
 * styles each; a group left empty fills itself with both. The slider
 * folds to nothing otherwise, and a page that wants it always out sets
 * its width on `mbx-volume-slider` itself.
 *
 * Keyboard focus, not any focus: a click leaves focus on the mute button,
 * and a slider that stayed out until something else took it would read as
 * stuck. So the group carries `pointer` from a pointer press until a key
 * is pressed or focus leaves, and focus unfolds the slider only without it.
 *
 * A slider with `orientation="vertical"` opens upward instead, over the
 * mute button, and takes no room in the row. The group then carries
 * `vertical`, and the mute button shows no tooltip, which would sit where
 * the slider opens. The slider is never taller than the room the player has
 * over the group, measured when the pointer or the focus comes in. Outside
 * the player the room is the viewport's. `--mbx-volume-gap` on the group
 * lifts that slider off the group by a length, as a menu floats over its
 * button. The `gap` part fills the space between the two, inside the
 * group, so the pointer crosses it without leaving the group.
 *
 * A finger has no hover to hold that slider open, and where it folds under
 * a finger the tap falls on the picture. So the group carries `touch` from
 * a finger's press inside it until a press outside, and holds the vertical
 * slider open meanwhile.
 */
import { el } from '../dom.js';
import type { PlayerHost } from '../host.js';
import { MUTE_BUTTON, VOLUME_SLIDER } from '../tags.js';
import { Component } from './component.js';
import { style } from './shared.js';
import STYLE from './volume.css?inline';

/** Air between the top of a slider that opens upward and the player's, in pixels. */
const AIR = 8;

export class MbxVolume extends Component {
  /** The space between the group and a slider that opens upward. */
  declare private readonly gap: HTMLDivElement;

  constructor() {
    super();
    this.gap = el('div', 'gap');
    this.attachShadow({ mode: 'open' }).append(
      style(STYLE),
      document.createElement('slot'),
      this.gap,
    );
  }

  /** Both parts, when the page wrote none: a constructor must not add children. */
  override connectedCallback(): void {
    if (this.childElementCount === 0) {
      this.append(document.createElement(MUTE_BUTTON), document.createElement(VOLUME_SLIDER));
    }
    super.connectedCallback();
  }

  protected override attach(player: PlayerHost): void {
    this.listen(this, ['pointerdown'], (event) => {
      this.toggleAttribute('pointer', true);
      this.toggleAttribute('touch', (event as PointerEvent).pointerType === 'touch');
    });
    this.listen(this, ['keydown', 'focusout'], () => {
      this.removeAttribute('pointer');
    });
    this.listen(document, ['pointerdown'], (event) => {
      if (!event.composedPath().includes(this)) this.removeAttribute('touch');
    });
    const fit = (): void => {
      const slider = this.querySelector<HTMLElement>(VOLUME_SLIDER);
      const up = slider?.getAttribute('orientation') === 'vertical';
      this.toggleAttribute('vertical', up);
      if (slider === null) return;
      const top = this.hasAttribute('outside') ? 0 : player.getBoundingClientRect().top;
      // The gap has its height only once the group carries `vertical`.
      const gap = this.gap.getBoundingClientRect().height;
      slider.style.maxHeight = up
        ? `${Math.max(0, this.getBoundingClientRect().top - gap - top - AIR)}px`
        : '';
    };
    this.listen(this, ['pointerenter', 'focusin'], fit);
    fit();
  }

  protected override detach(): void {
    for (const name of ['pointer', 'vertical', 'touch']) this.removeAttribute(name);
  }
}
