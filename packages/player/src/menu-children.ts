/**
 * What a child of a menu adds to it. A page puts an element inside
 * <mbx-subtitles-menu>, or any other menu, and that element says what it
 * adds: items in the menu's main list, lists after it, and links to pages
 * of further lists. The menu draws them as it draws its own, so they look
 * and behave the same: the keys, the check mark, the part names.
 *
 * The contract is a method and an event, so a package needs only these
 * types from the player:
 *
 * - The menu calls `menuAddition()` on each of its children that has one,
 *   every time it draws.
 * - A child dispatches `menuchange`, bubbling, when its answer changed.
 *   The menu stops the event and draws again.
 *
 * A child is not drawn itself: the menu has no slot for it.
 *
 * A menu is a child too. A menu inside another menu adds one link there,
 * with its name, its glyph and its choice, and its own entries are the
 * link's page. A button that opens a panel adds an action in the same way.
 */

/** A badge after an item's text, such as the mark of words a machine wrote. */
export interface MenuBadge {
  /** What the badge says. A screen reader reads it, and it is the badge's tooltip. */
  readonly label: string;
  /** Drawn in place of the text. */
  readonly glyph?: () => SVGSVGElement;
}

/** One choice in a list. */
export interface MenuItem {
  /** What `onSelect` receives. Unique among the items of its list. */
  readonly value: string;
  readonly label: string;
  /** Drawn at the end of the item, such as the progress of a download. */
  readonly detail?: string;
  /** The URL of a picture drawn at the start of the item. */
  readonly image?: string;
  readonly badges?: readonly MenuBadge[];
  /** Drawn under the label, smaller, such as what the choice costs. */
  readonly note?: string;
}

/** A list of choices, one of them checked at most, drawn after the menu's main list. */
export interface MenuList {
  /** Starts the list's part names: `dubbed` gives `dubbed-section`, `dubbed-label` and `dubbed-item`. */
  readonly name: string;
  /** The heading. */
  readonly label?: string;
  /** The label names the list for a screen reader, and no heading is drawn. */
  readonly hideLabel?: boolean;
  readonly items: readonly MenuItem[];
  /** The checked item's value, or null for none. */
  readonly value: string | null;
  readonly onSelect: (value: string) => void;
}

/** An item that opens a page of lists and further links, with a Back at its top. */
export interface MenuLink {
  /** Starts the item's part name: `languages` gives `languages-item`. */
  readonly name: string;
  readonly label: string;
  /** Drawn before the label. */
  readonly glyph?: () => SVGSVGElement;
  /** Drawn at the end of the item, such as the value chosen on the page. */
  readonly detail?: string;
  readonly entries: ReadonlyArray<MenuList | MenuLink | MenuAction>;
}

/** An item that runs an action, such as opening a panel. The menu closes first. */
export interface MenuAction {
  /** Starts the item's part name: `transcript` gives `transcript-item`. */
  readonly name: string;
  readonly label: string;
  /** Drawn before the label. */
  readonly glyph?: () => SVGSVGElement;
  /** Drawn at the end of the item. */
  readonly detail?: string;
  readonly onSelect: () => void;
}

export interface MenuAddition {
  /** Items in the menu's main list, among its own. */
  readonly items?: readonly MenuItem[];
  /** The checked one of `items`, or null for none. */
  readonly value?: string | null;
  /**
   * One of `items` was chosen. The menu cleared the other children first,
   * then turned its own choice off, where it can be off, as subtitles can.
   */
  readonly onSelect?: (value: string) => void;
  /** Lists, links and actions drawn after the main list. */
  readonly entries?: ReadonlyArray<MenuList | MenuLink | MenuAction>;
  /**
   * Whether a choice of this child is the one in force. The menu's main
   * list then checks none of its own items, and the menu's glyph is on.
   * False for a child that changes how the menu's own choice reads, as a
   * translation of the track that shows does.
   */
  readonly active: boolean;
  /**
   * The viewer chose something else in the menu: the menu's own item, or
   * another child's. Turn this child's choice off.
   */
  readonly clear: () => void;
  /**
   * The lists, links and actions of this child have nothing to do with the
   * menu's choice, as a menu inside a menu has its own. A choice in them
   * clears no other child, and the menu never calls this child's `clear`.
   */
  readonly independent?: boolean;
}

/** An element a menu reads as a child. `menuAddition()` returns null while it adds nothing. */
export interface MenuChild extends HTMLElement {
  menuAddition(): MenuAddition | null;
}
