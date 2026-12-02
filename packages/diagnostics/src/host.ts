/**
 * The contract of a control of the page's own, as guide chapter 03 of the
 * player states it: the nearest <mattebox-player> above, through shadow
 * hosts, or the one a `for` attribute names, awaited until defined and upgraded, then read for `media`,
 * `engine`, `player` and `error`, with `sourcechange` and `error` heard on
 * it. This package implements the contract from outside, on purpose: the
 * player exports no base class, and a control that needs more than this
 * surface has found a gap in the player's API.
 */
import type { PlayerHost } from '@mattebox/player';

export type { PlayerHost };

/** The core's error shape, as the player exposes it: taken from the host, so the core is not a dependency. */
export type PlayerError = NonNullable<PlayerHost['error']>;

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
export function followPlayer(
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
