/**
 * What the menus share: the primitive in the shadow root, the glyph slots
 * on its button, the name from `label`, the Back item's name from
 * `label-back`, the popup fitted under the top of the player, and what
 * the menu's children add to it. A subclass fills the entries in
 * `render()`, which runs on attach, on every observed attribute, and
 * whenever it asks.
 *
 * Children: an element inside a menu that has a `menuAddition()` method
 * adds items to the menu's main list, and lists and links after it
 * (`menu-children.ts`). A subclass draws through `compose()`, which reads
 * them. The menu draws again when a child dispatches `menuchange`, and
 * when a child comes or goes.
 *
 * A menu inside a menu is a child itself: `menuAddition()` answers one
 * link with the menu's name, its glyph and its choice, and the entries it
 * would have shown in its own popup are the link's page. Its own button
 * never shows there, since a menu has no slot for its children.
 */
import type { IconName } from '../controls/icons.js';
import { icon } from '../controls/icons.js';
import type { Menu, MenuEntry, MenuGroup } from '../controls/menu.js';
import { menu } from '../controls/menu.js';
import { fill } from '../labels.js';
import type {
  MenuAction,
  MenuAddition,
  MenuChild,
  MenuItem,
  MenuLink,
  MenuList,
} from '../menu-children.js';
import type { Messages } from '../messages.js';
import { Component } from './component.js';
import { iconSlots, MENU_STYLE, style } from './shared.js';

/** Where the children's items go, and how the menu's own choice goes off. */
export interface ComposeOptions {
  /** The index in the main list the children's items start at. The end by default. */
  readonly at?: number;
  /** Turns the menu's own choice off, for a menu whose choice can be off. */
  readonly off?: () => void;
  /**
   * Whether the menu's row, inside another menu, shows the choice at its
   * end. True by default. False for a list of places in the video, as the
   * chapters are: the seek bar shows the place, and a title is long. A
   * text is shown as the choice, for a menu whose items are not text alone.
   */
  readonly detail?: boolean | string;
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
  return [value, item.label, item.detail, item.image, badges, item.note];
}

/** An entry of the primitive as a child states it, for the menu around a menu. */
function stated(entry: MenuEntry): MenuList | MenuLink | MenuAction {
  if (!('items' in entry)) {
    return 'entries' in entry ? { ...entry, entries: entry.entries.map(stated) } : entry;
  }
  return {
    name: entry.name,
    ...(entry.label === undefined ? {} : { label: entry.label }),
    ...(entry.hideLabel === undefined ? {} : { hideLabel: entry.hideLabel }),
    items: entry.items.map(([value, label, detail, image, badges, note]) => ({
      value,
      label,
      ...(detail === undefined ? {} : { detail }),
      ...(image === undefined ? {} : { image }),
      ...(note === undefined ? {} : { note }),
      badges: (badges ?? []).map((text) => {
        const glyph = entry.badgeGlyphs?.[text];
        return glyph === undefined ? { label: text } : { label: text, glyph };
      }),
    })),
    value: entry.value,
    onSelect: entry.onSelect,
  };
}

export abstract class MenuElement<S extends string = 'default'>
  extends Component
  implements MenuChild
{
  declare protected readonly menu: Menu;
  declare protected readonly slots: Record<S, HTMLSlotElement>;
  /** Bumped when a child's answer may have changed, for a menu that skips a draw it already made. */
  declare protected revision: number;
  /** What the last draw composed, and the text of its checked item. Null before the first. */
  declare private page: { readonly entries: readonly MenuEntry[]; readonly detail?: string } | null;
  /** How many times the menu composed. */
  declare private draws: number;
  /** What the menu around this one last heard of, and whether a word to it is on its way. */
  declare private told: string;
  declare private telling: boolean;

  constructor(states: readonly S[], glyphs: (state: S) => SVGSVGElement) {
    super();
    const root = this.attachShadow({ mode: 'open' });
    this.menu = menu({
      host: this,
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
    this.page = null;
    this.draws = 0;
    this.told = '';
    this.telling = false;
    const changed = (): void => {
      this.revision += 1;
      if (this.player !== null) this.render();
    };
    // On the menu itself, so both live as long as it does.
    this.addEventListener('menuchange', (event) => {
      // This menu's own word, to the menu around it.
      if (event.target === this) return;
      // A menu's children are its own: a menu around this one does not draw for them.
      event.stopPropagation();
      changed();
    });
    new MutationObserver(changed).observe(this, { childList: true });
  }

  /** The id and the English of the button's default name. */
  protected abstract name(): readonly [keyof Messages, string];

  /** What the menu is called: on its button, and on its row inside another menu. */
  protected caption(): string {
    return this.word('label', ...this.name());
  }

  protected override detach(): void {
    this.menu.close();
    this.page = null;
  }

  protected override render(): void {
    this.menu.label(this.caption());
    this.tell();
  }

  /** Whether this menu is inside another, which draws it as a link. */
  private nested(): boolean {
    return this.parentElement instanceof MenuElement;
  }

  /** The glyph slot that shows. */
  private glyph(): HTMLSlotElement | undefined {
    return (Object.keys(this.slots) as S[])
      .map((state) => this.slots[state])
      .find((slot) => !slot.hidden);
  }

  /** Whether the menu has something to offer: a subclass hides it otherwise, and a device takes it away. */
  private offered(): boolean {
    return this.player !== null && this.page !== null && !this.hidden && !this.hasAttribute('away');
  }

  /**
   * Tells the menu around this one to draw again, when what this one adds
   * there changed. A turn later: a subclass sets `hidden` and its glyph
   * after it composed, and a draw that changed nothing says nothing.
   */
  private tell(): void {
    if (this.telling || !this.nested()) return;
    this.telling = true;
    void Promise.resolve().then(() => {
      this.telling = false;
      const now = [
        this.draws,
        this.offered(),
        this.menu.button.getAttribute('aria-label'),
        this.glyph()?.name,
      ].join('|');
      if (now === this.told || !this.nested()) return;
      this.told = now;
      this.dispatchEvent(new Event('menuchange', { bubbles: true }));
    });
  }

  /**
   * What this menu adds to the menu it is inside: a link to its own page,
   * named as its button is, with its glyph and the choice in force. Null
   * while it has nothing to offer, where its button would be hidden.
   */
  menuAddition(): MenuAddition | null {
    const page = this.page;
    if (page === null || !this.offered()) return null;
    const slot = this.glyph();
    // The page's own glyph, when it slotted one, else the default.
    const drawn =
      slot === undefined
        ? null
        : (this.querySelector(`:scope > svg[slot="${slot.name}"]`) ?? slot.querySelector('svg'));
    return {
      entries: [
        {
          name: this.name()[0],
          label: this.caption(),
          ...(drawn === null
            ? {}
            : {
                glyph: () => {
                  const copy = drawn.cloneNode(true) as SVGSVGElement;
                  copy.removeAttribute('slot');
                  copy.setAttribute('aria-hidden', 'true');
                  return copy;
                },
              }),
          ...(page.detail === undefined ? {} : { detail: page.detail }),
          entries: page.entries.map(stated),
        },
      ],
      active: false,
      clear: () => {},
      independent: true,
    };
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
      for (const addition of additions) {
        if (addition !== but && addition.independent !== true) addition.clear();
      }
    };
    const glyphs: Glyphs = { ...main.badgeGlyphs };
    /** A child's item in the main list, by the value it has there. */
    const added = new Map<string, readonly [MenuAddition, string]>();
    const items: Array<MenuGroup['items'][number]> = [];
    const entries: MenuEntry[] = [];
    let checked: string | null = null;
    const entry = (from: MenuList | MenuLink | MenuAction, addition: MenuAddition): MenuEntry => {
      if (!('items' in from)) {
        return 'entries' in from
          ? { ...from, entries: from.entries.map((inner) => entry(inner, addition)) }
          : from;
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
          if (addition.independent !== true) clear(addition);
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
    const list = [...main.items.slice(0, at), ...items, ...main.items.slice(at)];
    // A child's choice in force is checked where the child drew it.
    const value = checked ?? (active ? '' : main.value);
    const group: MenuGroup = {
      ...main,
      items: list,
      badgeGlyphs: glyphs,
      value,
      onSelect: (picked) => {
        const chosen = added.get(picked);
        if (chosen === undefined) {
          clear(null);
          main.onSelect(picked);
          return;
        }
        // The other children first: one that follows the menu's own choice must not see it go while its own is on.
        clear(chosen[0]);
        options.off?.();
        chosen[0].onSelect?.(chosen[1]);
      },
    };
    // A menu with no list of its own, as the settings menu is, draws no empty one.
    const filled = [...(list.length === 0 ? [] : [group]), ...entries, ...rest];
    const detail =
      typeof options.detail === 'string'
        ? options.detail
        : options.detail === false
          ? undefined
          : list.find(([id]) => id === value)?.[1];
    this.page = { entries: filled, ...(detail === undefined ? {} : { detail }) };
    this.draws += 1;
    // Inside another menu, that menu draws the entries, and this popup never shows.
    if (!this.nested()) this.menu.fill(filled);
    return { added: items.length > 0 || entries.length > 0, active };
  }
}

/** A glyph that never changes, for a menu of one state. */
export function single(name: IconName): [readonly ['default'], () => SVGSVGElement] {
  return [['default'], () => icon(name)];
}
