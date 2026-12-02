/** `@mattebox/player/elements/settings-menu`: registers <mbx-settings-menu>, and the player with it. */
import '../element-entry.js';
import { MbxSettingsMenu } from '../elements/settings-menu.js';
import { SETTINGS_MENU } from '../tags.js';

if (customElements.get(SETTINGS_MENU) === undefined) {
  customElements.define(SETTINGS_MENU, MbxSettingsMenu);
}

export { MbxSettingsMenu };
