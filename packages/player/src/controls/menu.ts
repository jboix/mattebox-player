/**
 * The menu primitive the quality, audio, subtitles and speed menus share: a
 * button that opens a popup of radio items above it, in one or more groups
 * with a heading each, and pages behind entries that open them. The button
 * carries the name and `aria-expanded`; the popup is `role="menu"`, every
 * choice a `menuitemradio` with `aria-checked`, the checked one also
 * carrying `checked` on its part name, because an item inside a shadow
 * root has no other seam a page can style; an entry that opens a page is
 * a `menuitem` with `aria-haspopup`, and the page starts with a Back. An
 * entry that runs an action is a `menuitem` too.
 *
 * Open on click. Inside, the arrows move focus across every item, Home and
 * End jump, Enter and Space choose, Escape goes back a page or closes and
 * hands focus to the button. A choice leaves the popup open, on the page
 * it was made on, with the check moved: the viewer sees what was chosen
 * and may choose again. A pointer down anywhere else closes it, and so
 * does a press on the button. An action closes it too: what it opens shows
 * in the menu's place.
 *
 * The popup never leaves the player: on opening it takes the room above
 * the button up to the top of the player's box as its height and scrolls
 * past that, and the room from its right edge to the player's left as its
 * width, where a long item ends in an ellipsis. The box and not the video:
 * a player of sound alone may give its video no height. A menu outside its
 * player, which carries `outside`, has the viewport in the player's place.
 * So has a menu in a player with no room over the button, as a player of
 * one row is: its popup opens over the page. The element that owns the
 * menu carries `open` while the popup shows, which the bar reads to hold
 * its fade.
 *
 * On a compact player the popup is a sheet from the foot of the player.
 * With `drawer` on the menu or on its player, the popup shows in a drawer
 * over the page instead: `drawer()` moves it there, and the menu works the
 * same in it.
 */
import { el, setChildren, state } from '../dom.js';
import type { DrawerOptions } from './drawer.js';

export interface MenuGroup {
  /** The part suffix: `track`, `size`. */
  readonly name: string;
  /** A heading, or none for a menu of one group. */
  readonly label?: string;
  /** The label names the group for a screen reader, and no heading is drawn. */
  readonly hideLabel?: boolean;
  /**
   * Each item's id, its text, a detail drawn at its end, such as a chapter's
   * time, the URL of a picture drawn at its start, short badges drawn
   * after the text, such as "AD" on an audio description track, and a note
   * drawn under the text, such as what a choice costs.
   */
  readonly items: ReadonlyArray<
    readonly [
      string,
      string,
      (string | undefined)?,
      (string | undefined)?,
      (readonly string[])?,
      (string | undefined)?,
    ]
  >;
  readonly value: string;
  readonly onSelect: (value: string) => void;
  /**
   * The badges drawn as a glyph, by their text. The text stays in the
   * badge for a screen reader and as its tooltip.
   */
  readonly badgeGlyphs?: Readonly<Record<string, () => SVGSVGElement>>;
}

/** An entry that opens a page of groups, with a Back at its top. */
export interface MenuPage {
  readonly name: string;
  readonly label: string;
  readonly entries: readonly MenuEntry[];
  /** A glyph drawn before the label of the item that opens the page. */
  readonly glyph?: () => SVGSVGElement;
  /** A detail drawn at the end of that item, such as the value chosen on the page. */
  readonly detail?: string;
}

/** An entry that runs an action, such as opening a panel. The menu closes first, and its button takes the focus. */
export interface MenuAction {
  readonly name: string;
  readonly label: string;
  readonly onSelect: () => void;
  /** A glyph drawn before the label. */
  readonly glyph?: () => SVGSVGElement;
  /** A detail drawn at the end of the item. */
  readonly detail?: string;
}

export type MenuEntry = MenuGroup | MenuPage | MenuAction;

export interface MenuOptions {
  /** The element the menu belongs to: it carries `open`, and a pointer inside it is not outside. */
  readonly host: HTMLElement;
  /**
   * The player, whose box the popup never leaves, and a compact player's
   * sheet fills from the foot. The box can be taller than the picture: a
   * video letterboxed in its player leaves bars the controls sit over.
   * The menu watches its size while it is open.
   */
  readonly frame: () => Element | null;
  /** The name of the Back item, from the page it leaves: "Back from {page}". */
  readonly back: (page: string) => string;
  /**
   * Shows the popup in a drawer over the page, and returns the function
   * that closes it. Null when the player keeps its sheet inside itself.
   */
  readonly drawer: (nodes: readonly HTMLElement[], options: DrawerOptions) => (() => void) | null;
}

export interface Menu {
  readonly button: HTMLButtonElement;
  readonly popup: HTMLElement;
  /** The dim over the picture behind a compact player's sheet. A press on it closes the menu. */
  readonly backdrop: HTMLElement;
  /** The accessible name of the button and the popup. */
  label(text: string): void;
  /** Replaces the entries, back at the first page. */
  fill(entries: readonly MenuEntry[]): void;
  close(): void;
  dispose(): void;
}

/** Air between the popup's top and the player's. */
const AIR = 8;

/**
 * The least room a popup opens in, in pixels: about its title and a row
 * and a half. A player with less over the button has no place for it.
 */
const LEAST = 96;

/**
 * The tallest a popup grows, in pixels: the title and about seven and a half rows, so
 * the half row at the foot says the list goes on. A page sets its own
 * with `--mbx-menu-max-height`.
 */
/* In em of the menu's own font size. */
const MAX_HEIGHT = 22;

/** An item's picture. Decorative: the item's text names it. Loaded when the popup first shows it. */
function picture(url: string): HTMLImageElement {
  const node = el('img', 'item-image');
  node.alt = '';
  node.loading = 'lazy';
  node.decoding = 'async';
  node.src = url;
  return node;
}

function isPage(entry: MenuEntry): entry is MenuPage {
  return 'entries' in entry;
}

export function menu(options: MenuOptions): Menu {
  const { host } = options;
  const button = el('button', 'button');
  button.type = 'button';
  button.setAttribute('aria-haspopup', 'menu');
  button.setAttribute('aria-expanded', 'false');
  const popup = el('div', 'popup');
  popup.setAttribute('role', 'menu');
  popup.hidden = true;
  const backdrop = el('div', 'backdrop');
  backdrop.hidden = true;
  backdrop.addEventListener('click', () => {
    close();
  });

  let open = false;
  /**
   * While the menu is open it follows its player: a change of tier draws
   * the page again, as a popup or as a sheet, and a change of size places
   * it again. A page that resizes with a menu open sees it keep up.
   */
  const tiers =
    typeof MutationObserver === 'undefined'
      ? null
      : new MutationObserver(() => {
          if (!open) return;
          // The rows are drawn again, so the focus goes back to one of them.
          const held = popup.contains(focused());
          place();
          render();
          if (held) (checked() ?? items()[0])?.focus();
        });
  const sizes =
    typeof ResizeObserver === 'undefined'
      ? null
      : new ResizeObserver(() => {
          if (open) fit();
        });
  /** Closes the drawer the popup shows in, or null while it shows in the player. */
  let leave: (() => void) | null = null;
  /** Whether the page drawn last was drawn for a compact player. */
  let drawnCompact = false;
  let name = '';
  let first: readonly MenuEntry[] = [];
  /** The pages opened, the first being the menu itself. */
  let stack: MenuPage[] = [];
  const handlers = new WeakMap<HTMLButtonElement, () => void>();

  function items(): HTMLButtonElement[] {
    return [...popup.querySelectorAll('button')];
  }

  function checked(): HTMLButtonElement | undefined {
    return items().find((item) => item.getAttribute('aria-checked') === 'true');
  }

  /** The focused element as this tree sees it: inside shadow DOM, `document.activeElement` is the host. */
  function focused(): Element | null {
    return (popup.getRootNode() as Document | ShadowRoot).activeElement;
  }

  function outside(event: PointerEvent): void {
    if (!event.composedPath().includes(host)) close();
  }

  /**
   * The popup's height: its maximum, or the room above the button if that
   * is less, so the popup never leaves the player. Its width: the room
   * left of its right edge.
   */
  function fit(): void {
    const compact = host.getAttribute('layout') === 'compact';
    const picture = options.frame()?.getBoundingClientRect() ?? null;
    backdrop.hidden = true;
    for (const node of [popup, backdrop]) {
      node.style.left = node.style.bottom = node.style.width = '';
    }
    backdrop.style.height = '';
    for (const side of ['top', 'right', 'marginTop', 'marginBottom'] as const) {
      popup.style[side] = '';
    }
    // In the drawer, the drawer's own style places the popup and sizes it.
    if (leave !== null) popup.style.maxHeight = popup.style.maxWidth = '';
    if (picture === null || leave !== null) return;
    // The sheet has the whole box, and the popup what is over the button.
    const room =
      (compact ? picture.bottom : button.getBoundingClientRect().top) - picture.top - AIR;
    if (host.hasAttribute('outside') || room < LEAST) {
      float(compact ? picture : null);
      return;
    }
    // A compact player's menu is a sheet from the foot of the player, as wide
    // as the player and never taller, over the controls. It stays inside the
    // player: a page around a small player keeps its own space. The dim
    // covers the rest of the player.
    if (compact) {
      backdrop.hidden = !open;
      const box = host.getBoundingClientRect();
      for (const node of [popup, backdrop]) {
        node.style.left = `${picture.left - box.left}px`;
        node.style.bottom = `${box.bottom - picture.bottom}px`;
        node.style.width = `${picture.width}px`;
      }
      backdrop.style.height = `${picture.height}px`;
      popup.style.maxHeight = `${Math.floor(room)}px`;
      popup.style.maxWidth = '';
      return;
    }
    popup.style.maxHeight = `${Math.floor(Math.min(tallest(), room))}px`;
    // The popup is anchored at the host's right edge and grows leftwards.
    const wide = host.getBoundingClientRect().right - picture.left - AIR;
    popup.style.maxWidth = `${Math.max(0, Math.floor(wide))}px`;
  }

  /** The tallest the popup grows, in pixels. */
  function tallest(): number {
    return (
      Number.parseFloat(getComputedStyle(host).getPropertyValue('--mbx-menu-max-height')) ||
      MAX_HEIGHT * (Number.parseFloat(getComputedStyle(host).fontSize) || 16)
    );
  }

  /**
   * Outside the player, or in a player with no room, there is no box to
   * stay in: the popup has the viewport. It opens above its button, or
   * below where it would not fit above and below has more room. It grows
   * from the button towards the side of the viewport with more room. A
   * compact player's sheet stays as wide as the player, `across`.
   */
  function float(across: DOMRect | null): void {
    const box = host.getBoundingClientRect();
    const view = document.documentElement;
    const above = box.top - AIR;
    const below = view.clientHeight - box.bottom - AIR;
    const most = tallest();
    const down = above < most && below > above;
    if (down) {
      popup.style.top = '100%';
      popup.style.bottom = 'auto';
      popup.style.marginTop = getComputedStyle(popup).marginBottom;
      popup.style.marginBottom = '0';
    }
    popup.style.maxHeight = `${Math.max(0, Math.floor(Math.min(most, down ? below : above)))}px`;
    if (across !== null) {
      popup.style.left = `${across.left - box.left}px`;
      popup.style.width = `${across.width}px`;
      popup.style.maxWidth = '';
      return;
    }
    const leftward = box.right - AIR;
    const rightward = view.clientWidth - box.left - AIR;
    if (rightward > leftward) {
      popup.style.left = '0';
      popup.style.right = 'auto';
    }
    popup.style.maxWidth = `${Math.max(0, Math.floor(Math.max(leftward, rightward)))}px`;
  }

  function clear(): void {
    for (const item of items()) {
      const handler = handlers.get(item);
      if (handler !== undefined) item.removeEventListener('click', handler);
    }
    setChildren(popup);
  }

  function item(part: string, text: string, handler: () => void): HTMLButtonElement {
    const node = el('button', part, text);
    node.type = 'button';
    node.tabIndex = -1;
    handlers.set(node, handler);
    node.addEventListener('click', handler);
    return node;
  }

  /** Draws the page on top of the stack. */
  function render(): void {
    clear();
    const page = stack[stack.length - 1];
    if (page === undefined) return;
    let tab = true;
    // The first page starts with the menu's name. On a compact player the
    // menu is a sheet over the controls, so the name is the way back: a
    // press on it closes the sheet. Elsewhere it is a title, and the popup
    // already carries the name for a screen reader.
    drawnCompact = host.getAttribute('layout') === 'compact';
    if (stack.length === 1 && name !== '' && drawnCompact) {
      const leave = item('item back-item', name, () => {
        close();
        button.focus();
      });
      leave.setAttribute('role', 'menuitem');
      leave.setAttribute('aria-label', options.back(name));
      popup.append(leave);
    } else if (stack.length === 1 && name !== '') {
      const title = el('div', 'title', name);
      title.setAttribute('aria-hidden', 'true');
      popup.append(title);
    }
    if (stack.length > 1) {
      const back = item('item back-item', page.label, () => {
        stack.pop();
        render();
        items()[0]?.focus();
      });
      back.setAttribute('role', 'menuitem');
      back.setAttribute('aria-label', options.back(page.label));
      popup.append(back);
    }
    for (const entry of page.entries) {
      if (!('items' in entry)) {
        const part = `item ${isPage(entry) ? 'page' : 'action'}-item ${entry.name}-item`;
        const link = item(
          part,
          entry.label,
          isPage(entry)
            ? () => {
                stack.push(entry);
                render();
                items()[0]?.focus();
              }
            : () => {
                // The button first: what the action opens may take the focus from it.
                close();
                button.focus();
                entry.onSelect();
              },
        );
        link.setAttribute('role', 'menuitem');
        if (isPage(entry)) link.setAttribute('aria-haspopup', 'menu');
        if (entry.glyph !== undefined) {
          link.prepend(entry.glyph());
          state(link, part, { 'glyph-item': true });
        }
        if (entry.detail !== undefined) link.append(el('span', 'item-detail', entry.detail));
        popup.append(link);
        continue;
      }
      const section = el('div', `section ${entry.name}-section`);
      section.setAttribute('role', 'group');
      if (entry.label !== undefined) {
        section.setAttribute('aria-label', entry.label);
        if (entry.hideLabel !== true) {
          section.append(el('div', `section-label ${entry.name}-label`, entry.label));
        }
      }
      for (const [id, text, detail, image, badges, note] of entry.items) {
        // The menu stays open: the viewer sees the check move, and may choose again.
        const choice = item(`item ${entry.name}-item`, text, () => {
          entry.onSelect(id);
        });
        for (const badge of badges ?? []) {
          const glyph = entry.badgeGlyphs?.[badge];
          if (glyph === undefined) {
            choice.append(el('span', 'item-badge', badge));
            continue;
          }
          // The glyph is what a viewer sees, and the text is what a screen reader says.
          const drawn = el('span', 'item-badge item-glyph');
          drawn.title = badge;
          drawn.append(glyph(), el('span', 'badge-text', badge));
          choice.append(drawn);
        }
        if (detail !== undefined) choice.append(el('span', 'item-detail', detail));
        if (image !== undefined || note !== undefined) {
          // The text in a box of its own: a long title ends in an ellipsis
          // beside the picture, and a note is a second line under the name.
          const [, ...rest] = choice.childNodes;
          const box = el('span', 'item-text', text);
          if (note !== undefined) box.append(el('span', 'item-note', note));
          setChildren(choice, box, ...rest);
          if (image !== undefined) choice.prepend(picture(image));
        }
        choice.value = id;
        choice.setAttribute('role', 'menuitemradio');
        const on = id === entry.value;
        choice.setAttribute('aria-checked', String(on));
        state(choice, `item ${entry.name}-item`, { checked: on });
        // One tab stop: the first checked item.
        if (on && tab) {
          choice.tabIndex = 0;
          tab = false;
        }
        section.append(choice);
      }
      popup.append(section);
    }
    fit();
  }

  /** Escape, or the drawer's own way out: back a page, or out of the menu to its button. */
  function back(): void {
    if (stack.length > 1) {
      stack.pop();
      render();
      items()[0]?.focus();
      return;
    }
    close();
    button.focus();
  }

  /** Puts the open popup where the player shows it now: over the page, or in the player. */
  function place(): void {
    leave?.();
    leave = open ? options.drawer([popup], { label: name, dismiss: back }) : null;
  }

  function close(): void {
    if (!open) return;
    open = false;
    place();
    tiers?.disconnect();
    sizes?.disconnect();
    popup.hidden = true;
    backdrop.hidden = true;
    button.setAttribute('aria-expanded', 'false');
    host.removeAttribute('open');
    document.removeEventListener('pointerdown', outside, true);
    if (stack.length > 1) {
      stack = stack.slice(0, 1);
      render();
    }
  }

  function show(): void {
    if (open) return;
    open = true;
    // The tier may have changed since the page was drawn: its first row differs.
    if ((host.getAttribute('layout') === 'compact') !== drawnCompact) render();
    popup.hidden = false;
    place();
    button.setAttribute('aria-expanded', 'true');
    host.setAttribute('open', '');
    document.addEventListener('pointerdown', outside, true);
    tiers?.observe(host, { attributes: true, attributeFilter: ['layout'] });
    const frame = options.frame();
    if (frame !== null) sizes?.observe(frame);
    fit();
    (checked() ?? items()[0])?.focus();
  }

  function toggle(): void {
    if (open) close();
    else show();
  }

  function key(event: KeyboardEvent): void {
    // Handled already, by a handler that decides first.
    if (event.defaultPrevented) return;
    const list = items();
    const index = list.indexOf(focused() as HTMLButtonElement);
    let next: number;
    switch (event.key) {
      case 'ArrowDown':
        next = (index + 1) % list.length;
        break;
      case 'ArrowUp':
        next = (index - 1 + list.length) % list.length;
        break;
      case 'Home':
        next = 0;
        break;
      case 'End':
        next = list.length - 1;
        break;
      case 'Escape':
        event.preventDefault();
        back();
        return;
      default:
        return;
    }
    event.preventDefault();
    list[next]?.focus();
  }

  button.addEventListener('click', toggle);
  popup.addEventListener('keydown', key);

  return {
    button,
    popup,
    backdrop,
    label(text: string): void {
      name = text;
      button.setAttribute('aria-label', text);
      popup.setAttribute('aria-label', text);
      const root = stack[0];
      if (root !== undefined) stack[0] = { ...root, label: text };
    },
    fill(entries): void {
      first = entries;
      // The page that is open stays open, by its name, where the new entries still have it:
      // a choice fills the menu again, and must not send the viewer back to the first page.
      const path = stack.slice(1).map((page) => page.name);
      stack = [{ name: 'menu', label: name, entries: first }];
      for (const wanted of path) {
        const next = stack[stack.length - 1]?.entries.find(
          (entry): entry is MenuPage => isPage(entry) && entry.name === wanted,
        );
        if (next === undefined) break;
        stack.push(next);
      }
      // The rows are drawn again: the focus and the scroll stay where the viewer left them.
      const at = items().indexOf(focused() as HTMLButtonElement);
      const scrolled = popup.scrollTop;
      render();
      if (at === -1) return;
      popup.scrollTop = scrolled;
      const list = items();
      list[Math.min(at, list.length - 1)]?.focus({ preventScroll: true });
    },
    close,
    dispose(): void {
      close();
      clear();
      button.removeEventListener('click', toggle);
      popup.removeEventListener('keydown', key);
    },
  };
}
