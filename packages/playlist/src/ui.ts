/**
 * What the playlist's elements share: finding their player and its
 * playlist, letting go of them, and the small DOM helpers. The player
 * exports no base class, so a package of controls carries its own, as the
 * cast package does.
 *
 * No class fields: the ES2015 build would lower them into helpers. State is
 * declared, then assigned in the constructor.
 */
import type { Messages, PlayerHost } from '@mattebox/player';
import type {} from './messages.js';
import type { Playlist } from './playlist.js';
import { playlistOf } from './playlist.js';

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

/** A `<style>` with `text`, for a shadow root. */
export function style(text: string): HTMLStyleElement {
  const node = document.createElement('style');
  node.textContent = text;
  return node;
}

/** An element with its part names, and its text when it has any. */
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

/** Replaces `parent`'s children; `replaceChildren` needs Chromium 86. */
export function setChildren(parent: Element, children: readonly Node[]): void {
  while (parent.firstChild !== null) parent.firstChild.remove();
  for (const child of children) parent.append(child);
}

/** A plain `<button>` with its part names. */
export function button(part: string): HTMLButtonElement {
  const node = el('button', part);
  node.type = 'button';
  return node;
}

function pad(n: number): string {
  return n < 10 ? `0${n}` : `${n}`;
}

/** `m:ss`, or `h:mm:ss` from an hour up; empty for no length. */
export function format(seconds: number | undefined): string {
  if (seconds === undefined || !Number.isFinite(seconds) || seconds <= 0) return '';
  const total = Math.floor(seconds);
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const rest = `${hours > 0 ? pad(minutes) : minutes}:${pad(total % 60)}`;
  return hours > 0 ? `${hours}:${rest}` : rest;
}

/**
 * A control of the playlist: it attaches once its player is upgraded, and
 * follows the player's playlist, which a script or the markup may make
 * after the control connects. The player says so with a `playlist` event.
 */
export abstract class PlaylistControl extends HTMLElement {
  declare protected player: PlayerHost | null;
  declare protected playlist: Playlist | null;
  declare private offs: Array<() => void>;
  /** Stops following the player, while the control is connected. */
  declare private unfollow: (() => void) | null;

  constructor() {
    super();
    this.player = null;
    this.playlist = null;
    this.offs = [];
    this.unfollow = null;
  }

  connectedCallback(): void {
    this.unfollow = followPlayer(this, (player, outside) => {
      this.release();
      if (player === null) {
        // The player went: the control shows that it has no playlist.
        this.render();
        return;
      }
      this.player = player;
      const render = (): void => {
        this.render();
      };
      let off = (): void => {};
      const follow = (): void => {
        off();
        this.playlist = playlistOf(player);
        this.playlist?.addEventListener('change', render);
        const playlist = this.playlist;
        off = () => playlist?.removeEventListener('change', render);
        this.render();
      };
      player.addEventListener('playlist', follow);
      this.offs.push(() => {
        off();
        player.removeEventListener('playlist', follow);
      });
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
      follow();
    });
  }

  disconnectedCallback(): void {
    this.unfollow?.();
    this.unfollow = null;
    this.release();
  }

  /** Lets go of the player and of its playlist. */
  private release(): void {
    for (const off of this.offs.splice(0)) off();
    this.player = null;
    this.playlist = null;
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

  /** The control has its player; the playlist follows right after. */
  protected attach(_player: PlayerHost): void {}

  protected abstract render(): void;
}
