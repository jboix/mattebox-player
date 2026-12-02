/**
 * What the transcript's elements share: finding the player, the words, and
 * the small DOM helpers.
 */
import type { Messages, PlayerHost } from '@mattebox/player';
import type {} from './messages.js';

/** The player's tag: a control waits for its definition. */
const PLAYER = 'mattebox-player';

/** The parent, or the host of the shadow root `node` sits in, or null at the document. */
function above(node: Node): Node | null {
  const parent = node.parentNode;
  if (parent !== null) return parent;
  return node instanceof ShadowRoot ? node.host : null;
}

/**
 * The first element from `node` up, through shadow hosts, that decides its
 * player: a player, or a custom element with a `for` attribute. A custom
 * element only, because a `<label for>` around a control names a field.
 */
function decider(node: Node): HTMLElement | null {
  for (let current: Node | null = node; current !== null; current = above(current)) {
    if (!(current instanceof HTMLElement)) continue;
    if (current.localName === PLAYER) return current;
    if (current.localName.includes('-') && current.hasAttribute('for')) return current;
  }
  return null;
}

/** The player with `id` in the tree of `node`, else in the trees around it. */
function named(node: Node, id: string): HTMLElement | null {
  let root = node.getRootNode();
  for (;;) {
    const found = 'getElementById' in root ? (root as Document).getElementById(id) : null;
    if (found !== null) return found.localName === PLAYER ? found : null;
    if (!(root instanceof ShadowRoot)) return null;
    root = root.host.getRootNode();
  }
}

/**
 * Follows the player of a connected `node`, and returns the function that
 * stops. The player is the nearest one above the node. A `for` attribute
 * names another by its id, as `<label for>` names a field: on the node, or
 * on a custom element around it.
 *
 * `fn` gets the player once it is defined and upgraded, and null when the
 * node loses it. `outside` says a `for` decides and the node is not inside
 * the player it names. The node then carries `outside`, for its stylesheet
 * and the page's, also while the player it names is not in the page.
 *
 * A node inside its player follows its own `for` and nothing else, since a
 * move connects it again. A node outside one depends on the page: the
 * lookup runs again when an element comes or goes, and when an `id` or a
 * `for` changes.
 */
function followPlayer(
  node: HTMLElement,
  fn: (player: PlayerHost | null, outside: boolean) => void,
): () => void {
  let current: HTMLElement | null = null;
  let wide: boolean | null = null;
  /** Bumped at each change, so a late upgrade answers only for the player still found. */
  let epoch = 0;
  const observer = new MutationObserver(() => {
    look();
  });
  const watch = (all: boolean): void => {
    if (all === wide) return;
    wide = all;
    observer.disconnect();
    observer.observe(node, { attributes: true, attributeFilter: ['for'] });
    if (!all) return;
    for (let root = node.getRootNode(); ; root = (root as ShadowRoot).host.getRootNode()) {
      observer.observe(root, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['id', 'for'],
      });
      if (!(root instanceof ShadowRoot)) break;
    }
  };
  const look = (): void => {
    const from = decider(node);
    const direct = from !== null && from.localName === PLAYER;
    watch(!direct);
    const found = direct || from === null ? from : named(from, from.getAttribute('for') ?? '');
    // Outside: a `for` decides, and it does not name the player the node is in.
    let outside = from !== null && !direct;
    for (let up: Node | null = node; up !== null && outside; up = above(up)) outside = up !== found;
    node.toggleAttribute('outside', outside);
    if (found === current) return;
    if (current !== null) fn(null, false);
    current = found;
    epoch += 1;
    if (found === null) return;
    const mine = epoch;
    const ready = (): void => {
      if (mine !== epoch) return;
      // Defined, and this instance upgraded: `media` is on the prototype.
      customElements.upgrade(found);
      if ('media' in found) fn(found as PlayerHost, outside);
    };
    if ('media' in found) ready();
    else void customElements.whenDefined(PLAYER).then(ready);
  };
  look();
  return () => {
    epoch += 1;
    observer.disconnect();
    node.removeAttribute('outside');
  };
}

/** A `<style>` with `text`. */
export function style(text: string): HTMLStyleElement {
  const node = document.createElement('style');
  node.textContent = text;
  return node;
}

/** An element with its `part`, and its text when given. */
export function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  part: string,
  text?: string,
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  node.setAttribute('part', part);
  if (text !== undefined) node.textContent = text;
  return node;
}

/** A button that submits no form. */
export function button(part: string, text?: string): HTMLButtonElement {
  const node = el('button', part, text);
  node.type = 'button';
  return node;
}

/** `text` with each `{name}` replaced by its value. */
export function fill(text: string, values: Readonly<Record<string, string | number>>): string {
  return text.replace(/\{(\w+)\}/g, (whole, name: string) =>
    name in values ? String(values[name]) : whole,
  );
}

/**
 * A control of the transcript: it attaches once its player is upgraded,
 * carries the player's size tier in `layout`, and draws again when the
 * player's language changes.
 */
export abstract class TranscriptControl extends HTMLElement {
  declare protected player: PlayerHost | null;
  declare private offs: Array<() => void>;
  /** Stops following the player, while the control is connected. */
  declare private unfollow: (() => void) | null;

  constructor() {
    super();
    this.player = null;
    this.offs = [];
    this.unfollow = null;
  }

  connectedCallback(): void {
    this.unfollow = followPlayer(this, (player, outside) => {
      this.release();
      if (player === null) return;
      this.player = player;
      const render = (): void => {
        this.render();
      };
      // The player's size tier, on the control itself, for its stylesheet.
      // Outside the player the page lays the control out, so it has no tier.
      const tier = (): void => {
        const layout = outside ? null : player.getAttribute('layout');
        if (layout === null) this.removeAttribute('layout');
        else this.setAttribute('layout', layout);
      };
      player.addEventListener('layoutchange', tier);
      player.addEventListener('localechange', render);
      this.offs.push(() => {
        player.removeEventListener('layoutchange', tier);
        player.removeEventListener('localechange', render);
      });
      tier();
      this.attach(player);
      this.render();
    });
  }

  disconnectedCallback(): void {
    this.unfollow?.();
    this.unfollow = null;
    this.release();
  }

  /** Lets go of the player. */
  private release(): void {
    for (const off of this.offs.splice(0)) off();
    this.player = null;
  }

  attributeChangedCallback(_name?: string): void {
    if (this.player !== null) this.render();
  }

  /**
   * A word the element shows: its `attribute` when the page set one, else
   * the player's language's `id`, else `english`.
   */
  protected word(attribute: string, id: keyof Messages, english: string): string {
    return this.getAttribute(attribute) ?? this.player?.message(id) ?? english;
  }

  /** Keeps `off` to run on disconnect. */
  protected keep(off: () => void): void {
    this.offs.push(off);
  }

  /** The control has its player. */
  protected attach(_player: PlayerHost): void {}

  /** Draws the words and what the control shows of the player. */
  protected abstract render(): void;
}
