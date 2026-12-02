/**
 * <mbx-settings-menu>: one button for the menus the page puts inside it.
 * It has no list of its own. Each menu inside is a link with the menu's
 * name, its glyph and its choice, which opens that menu's page with a
 * Back at its top. The menus are the same elements the bar takes, with
 * their own attributes and their own children:
 *
 *   <mbx-settings-menu>
 *     <mbx-subtitles-menu></mbx-subtitles-menu>
 *     <mbx-quality-menu></mbx-quality-menu>
 *   </mbx-settings-menu>
 *
 * A menu that has nothing to offer adds no link, as it shows no button in
 * the bar. Hidden while nothing inside adds anything. Any element with a
 * `menuAddition()` method adds to it too (`menu-children.ts`), as the
 * button of a panel does with an action. The name comes from `label`.
 */
import type { PlayerHost } from '../host.js';
import type { Messages } from '../messages.js';
import { MenuElement, single } from './menu-element.js';
import { show } from './shared.js';

export class MbxSettingsMenu extends MenuElement {
  static get observedAttributes(): readonly string[] {
    return ['label', 'label-back'];
  }

  constructor() {
    super(...single('settings'));
    show(this.slots, 'default');
  }

  protected override name(): readonly [keyof Messages, string] {
    return ['settings', 'Settings'];
  }

  protected override attach(_player: PlayerHost): void {
    this.render();
  }

  protected override render(): void {
    super.render();
    const { added } = this.compose({
      name: 'setting',
      items: [],
      value: '',
      onSelect: () => {},
    });
    this.hidden = !added;
  }
}
