/**
 * <mbx-live-captions-item>: live captions as a choice in the player's
 * subtitles menu. Place it inside <mbx-subtitles-menu>. It adds one item
 * after Off while the player carries `live-captions`, which
 * <mbx-live-captions> sets where the browser can recognize speech.
 * Choosing the item writes `on`; choosing a track, Off or another child's
 * item writes `off`.
 *
 * The item carries a sparkle badge that says a machine wrote the words.
 * `label` names the item, and `label-generated` is the words of the badge.
 * The element draws nothing itself: the menu draws what it adds.
 */
import type { MenuAddition } from '@mattebox/player';
import { Component } from './component.js';
import type { PlayerHost } from './host.js';
import { LIVE_CAPTIONS } from './shared.js';

const SVG = 'http://www.w3.org/2000/svg';

/** Sparkles: words a machine made, not a person. Mattebox's own drawing, on a 32-unit viewBox. */
const SPARKLES =
  'M13 6Q13.8 15.2 23 16Q13.8 16.8 13 26Q12.2 16.8 3 16Q12.2 15.2 13 6zM24 2Q24.4 6.6 29 7Q24.4 7.4 24 12Q23.6 7.4 19 7Q23.6 6.6 24 2z';

/** The badge's glyph, hidden from the accessibility tree: the badge carries the words. */
function sparkles(): SVGSVGElement {
  const svg = document.createElementNS(SVG, 'svg');
  svg.setAttribute('viewBox', '0 0 32 32');
  svg.setAttribute('aria-hidden', 'true');
  svg.setAttribute('part', 'icon');
  const path = document.createElementNS(SVG, 'path');
  path.setAttribute('fill-rule', 'evenodd');
  path.setAttribute('d', SPARKLES);
  svg.append(path);
  return svg;
}

export class MbxLiveCaptionsItem extends Component {
  static get observedAttributes(): readonly string[] {
    return ['label', 'label-generated'];
  }

  protected override attach(player: PlayerHost): void {
    this.observe(player, [LIVE_CAPTIONS], () => {
      this.render();
    });
    this.render();
  }

  /** The menu draws again: the item's words or its state changed. */
  protected override render(): void {
    this.dispatchEvent(new Event('menuchange', { bubbles: true }));
  }

  /** What the menu reads: the item, checked while live captions are on. Null while they are not offered. */
  menuAddition(): MenuAddition | null {
    const player = this.player;
    const state = player?.getAttribute(LIVE_CAPTIONS) ?? null;
    if (player === null || state === null) return null;
    const on = state === 'on';
    return {
      items: [
        {
          value: 'on',
          label: this.word('label', 'liveCaptions', 'Live captions'),
          badges: [
            {
              label: this.word(
                'label-generated',
                'liveCaptionsGenerated',
                'Generated automatically from speech',
              ),
              glyph: sparkles,
            },
          ],
        },
      ],
      value: on ? 'on' : null,
      onSelect: () => {
        player.setAttribute(LIVE_CAPTIONS, 'on');
      },
      active: on,
      clear: () => {
        if (player.getAttribute(LIVE_CAPTIONS) === 'on') player.setAttribute(LIVE_CAPTIONS, 'off');
      },
    };
  }
}
