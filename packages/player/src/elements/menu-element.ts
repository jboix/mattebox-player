/**
 * What the menus share: the primitive in the shadow root, the glyph slots
 * on its button, the name from `label`, the Back item's name from
 * `label-back`, the popup fitted under the top of the picture, and what
 * the menu's children add to it. A subclass fills the entries in
 * `render()`, which runs on attach, on every observed attribute, and
 * whenever it asks.
 *
 * Children: an element inside a menu that has a `menuAddition()` method
 * adds items to the menu's main list, and lists and links after it
 * (`menu-children.ts`). A subclass draws through `compose()`, which reads
 * them. The menu draws again when a child dispatches `menuchange`, and
 * when a child comes or goes.
 */
import type { IconName } from '../controls/icons.js';
import { icon } from '../controls/icons.js';
import type { Menu, MenuEntry, MenuGroup } from '../controls/menu.js';
import { menu } from '../controls/menu.js';
import { fill } from '../labels.js';
import type { MenuAddition, MenuChild, MenuItem, MenuLink, MenuList } from '../menu-children.js';
import type { Messages } from '../messages.js';
import { Component } from './component.js';
import { iconSlots, MENU_STYLE, style } from './shared.js';

/** Where the children's items go, and how the menu's own choice goes off. */
export interface ComposeOptions {
  /** The index in the main list the children's items start at. The end by default. */
  readonly at?: number;
  /** Turns the menu's own choice off, for a menu whose choice can be off. */
  readonly off?: () => void;
}

/** What the children added, for the menu to show itself and its glyph by. */
export interface Composed {
  /** Whether a child added an item, a list or a link. */
  readonly added: boolean;
  /** Whether a child's choice is the one in force. */
  readonly active: boolean;
}

type Glyphs = Record<string, () => SVGSVGElement>;

/** An item as the primitive takes it. Its badges' glyphs go to `glyphs`, by their text. */
function row(item: MenuItem, value: string, glyphs: Glyphs): MenuGroup['items'][number] {
  const badges = (item.badges ?? []).map((badge) => {
    if (badge.glyph !== undefined) glyphs[badge.label] = badge.glyph;
    return badge.label;
  });
  return [value, item.label, item.detail, item.image, badges];
}

export abstract class MenuElement<S extends string = 'default'> extends Component {
  declare protected readonly menu: Menu;
  declare protected readonly slots: Record<S, HTMLSlotElement>;
  /** Bumped when a child's answer may have changed, for a menu that skips a draw it already made. */
  declare protected revision: number;

  constructor(states: readonly S[], glyphs: (state: S) => SVGSVGElement) {
    super();
    const root = this.attachShadow({ mode: 'open' });
    this.menu = menu({
      host: this,
      picture: () => this.player?.media.getBoundingClientRect() ?? null,
      frame: () => this.player,
      back: (page) => fill(this.word('label-back', 'menuBack', 'Back from {page}'), { page }),
      // The drawer is the compact player's. A menu outside the player is the page's.
      drawer: (nodes, options) =>
        this.hasAttribute('outside') ? null : (this.player?.drawer(nodes, options) ?? null),
    });
    this.slots = iconSlots(states, glyphs);
    for (const state of states) this.menu.button.append(this.slots[state]);
    root.append(style(MENU_STYLE), this.menu.button, this.menu.backdrop, this.menu.popup);
    this.revision = 0;
    const changed = (): void => {
      this.revision += 1;
      if (this.player !== null) this.render();
    };
    // On the menu itself, so both live as long as it does.
    this.addEventListener('menuchange', (event) => {
      // A menu's children are its own: a menu around this one does not draw for them.
      event.stopPropagation();
      changed();
    });
    new MutationObserver(changed).observe(this, { childList: true });
  }

  /** The id and the English of the button's default name. */
  protected abstract name(): readonly [keyof Messages, string];

  protected override detach(): void {
    this.menu.close();
  }

  protected override render(): void {
    this.menu.label(this.word('label', ...this.name()));
  }

  /**
   * Fills the menu: `main` with the children's items in it, then the
   * children's lists and links, then `rest`. One choice is checked across
   * all of them: choosing the menu's own item clears every child, and
   * choosing a child's clears the others.
   */
  protected compose(
    main: MenuGroup,
    rest: readonly MenuEntry[] = [],
    options: ComposeOptions = {},
  ): Composed {
    const additions: MenuAddition[] = [];
    for (const child of Array.from(this.children)) {
      // An element not yet defined has no method: it dispatches `menuchange` once it attaches.
      if (typeof (child as Partial<MenuChild>).menuAddition !== 'function') continue;
      const addition = (child as MenuChild).menuAddition();
      if (addition !== null) additions.push(addition);
    }
    const clear = (but: MenuAddition | null): void => {
      for (const addition of additions) if (addition !== but) addition.clear();
    };
    const glyphs: Glyphs = { ...main.badgeGlyphs };
    /** A child's item in the main list, by the value it has there. */
    const added = new Map<string, readonly [MenuAddition, string]>();
    const items: Array<MenuGroup['items'][number]> = [];
    const entries: MenuEntry[] = [];
    let checked: string | null = null;
    const entry = (from: MenuList | MenuLink, addition: MenuAddition): MenuEntry => {
      if ('entries' in from) {
        return { ...from, entries: from.entries.map((inner) => entry(inner, addition)) };
      }
      const badgeGlyphs: Glyphs = {};
      return {
        name: from.name,
        ...(from.label === undefined ? {} : { label: from.label }),
        ...(from.hideLabel === undefined ? {} : { hideLabel: from.hideLabel }),
        items: from.items.map((item) => row(item, item.value, badgeGlyphs)),
        badgeGlyphs,
        value: from.value ?? '',
        onSelect: (value) => {
          clear(addition);
          from.onSelect(value);
        },
      };
    };
    for (const addition of additions) {
      for (const item of addition.items ?? []) {
        // A value of the menu's own making: a child's value may be a track's id.
        const value = `mbx-added-${added.size}`;
        added.set(value, [addition, item.value]);
        items.push(row(item, value, glyphs));
        if (addition.value === item.value) checked = value;
      }
      for (const from of addition.entries ?? []) entries.push(entry(from, addition));
    }
    const active = additions.some((addition) => addition.active);
    const at = options.at ?? main.items.length;
    this.menu.fill([
      {
        ...main,
        items: [...main.items.slice(0, at), ...items, ...main.items.slice(at)],
        badgeGlyphs: glyphs,
        // A child's choice in force is checked where the child drew it.
        value: checked ?? (active ? '' : main.value),
        onSelect: (value) => {
          const chosen = added.get(value);
          if (chosen === undefined) {
            clear(null);
            main.onSelect(value);
            return;
          }
          // The other children first: one that follows the menu's own choice must not see it go while its own is on.
          clear(chosen[0]);
          options.off?.();
          chosen[0].onSelect?.(chosen[1]);
        },
      },
      ...entries,
      ...rest,
    ]);
    return { added: items.length > 0 || entries.length > 0, active };
  }
}

/** A glyph that never changes, for a menu of one state. */
export function single(name: IconName): [readonly ['default'], () => SVGSVGElement] {
  return [['default'], () => icon(name)];
}
