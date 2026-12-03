/**
 * <mbx-speed-menu>: the rate over `video.playbackRate`. Video-only, so it
 * works for every session, native included. The rates come from `rates`,
 * space-separated, and the video's own value is the truth, read on
 * `ratechange` and listed even when it is not one of them. The name comes
 * from `label`, the word for one from `label-normal`.
 *
 * The button holds the rate in force in its `value` part, in the words of
 * its row in the menu. The part is not displayed until a rule of the page
 * displays it, in place of the glyph or beside it. The button's name stays
 * the menu's: `aria-label` names it, so its text is not read after it.
 */
import { el } from '../dom.js';
import type { PlayerHost } from '../host.js';
import type { Messages } from '../messages.js';
import { MenuElement, single } from './menu-element.js';
import { show } from './shared.js';

const RATES = [0.5, 0.75, 1, 1.25, 1.5, 2];

export class MbxSpeedMenu extends MenuElement {
  static get observedAttributes(): readonly string[] {
    return ['rates', 'label', 'label-normal', 'label-back'];
  }

  declare private readonly value: HTMLElement;

  constructor() {
    super(...single('playback-speed'));
    this.value = el('span', 'value');
    this.menu.button.append(this.value);
    // A Chromecast plays its own engine, and an AirPlay target ignores the
    // video's rate: the speed would change nothing, under either.
    this.leaves = 'device';
    show(this.slots, 'default');
  }

  protected override name(): readonly [keyof Messages, string] {
    return ['speed', 'Playback speed'];
  }

  private rates(): number[] {
    const raw = this.getAttribute('rates');
    if (raw === null) return RATES;
    const out = raw
      .split(/\s+/)
      .map(Number)
      .filter((rate) => Number.isFinite(rate) && rate > 0);
    return out.length === 0 ? RATES : out;
  }

  protected override attach(player: PlayerHost): void {
    this.listen(player.media, ['ratechange'], () => {
      this.render();
    });
    this.render();
  }

  protected override render(): void {
    super.render();
    const video = this.player?.media;
    if (video === undefined) return;
    const normal = this.word('label-normal', 'speedNormal', 'Normal');
    const items: Array<readonly [string, string]> = this.rates().map((rate) => [
      String(rate),
      rate === 1 ? normal : `${rate}×`,
    ]);
    const current = String(video.playbackRate);
    if (!items.some(([id]) => id === current)) items.push([current, `${current}×`]);
    this.value.textContent = items.find(([id]) => id === current)?.[1] ?? '';
    this.compose({
      name: 'rate',
      items,
      value: current,
      onSelect: (value) => {
        video.playbackRate = Number(value);
      },
    });
  }
}
