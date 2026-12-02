/**
 * What the two elements share: finding their player, and letting go of it.
 * A copy of the player's own base, because the player exports no base
 * class: a control of the page's own implements the contract from outside
 * (player guide, chapter 03), and so does this package.
 *
 * A control attaches when it is connected and has a player, once the player
 * is defined and upgraded, and detaches when it is removed or loses the
 * player. Its player is the nearest one above it, or the one `for` names
 * (`followPlayer`). Every listener a control adds goes through `listen`, so
 * detaching drops them all. A control without a player is inert. Moving
 * one to another player detaches and attaches again, so a framework that
 * reorders children is safe.
 *
 * No class fields: the ES2015 build would lower them into helpers, and the
 * emit check bans helpers. State is declared, then assigned in the
 * constructor.
 */

import type { Messages } from '@mattebox/player';
import type { Mattebox } from 'mattebox';
import type { PlayerHost } from './host.js';
import { followPlayer } from './host.js';
import type {} from './messages.js';

export abstract class Component extends HTMLElement {
  declare protected player: PlayerHost | null;
  declare private offs: Array<() => void>;
  /** Stops following the player, while the element is connected. */
  declare private unfollow: (() => void) | null;

  constructor() {
    super();
    this.player = null;
    this.offs = [];
    this.unfollow = null;
  }

  connectedCallback(): void {
    this.unfollow = followPlayer(this, (found) => {
      this.release();
      if (found === null) return;
      this.player = found;
      this.listen(found, ['localechange'], () => {
        this.render();
      });
      this.attach(found);
    });
  }

  disconnectedCallback(): void {
    this.unfollow?.();
    this.unfollow = null;
    this.release();
  }

  /** Lets go of the player: every listener, then what the element undoes itself. */
  private release(): void {
    for (const off of this.offs) off();
    this.offs = [];
    const player = this.player;
    if (player === null) return;
    this.player = null;
    this.detach(player);
  }

  attributeChangedCallback(): void {
    if (this.player !== null) this.render();
  }

  /**
   * A word the element shows: its `attribute` when the page set one, else
   * the player's language's `id`, else `english`.
   */
  protected word(attribute: string, id: keyof Messages, english: string): string {
    return this.getAttribute(attribute) ?? this.player?.message(id) ?? english;
  }

  /** Adds `fn` for every name on `target`, to be removed on detach. */
  protected listen(target: EventTarget, names: readonly string[], fn: () => void): void {
    for (const name of names) target.addEventListener(name, fn);
    this.offs.push(() => {
      for (const name of names) target.removeEventListener(name, fn);
    });
  }

  /** Keeps `off` to run on detach. */
  protected keep(off: () => void): void {
    this.offs.push(off);
  }

  /**
   * Runs `fn` over the current engine now and on every session change,
   * running what the last call returned first, so a control's engine
   * subscriptions live exactly as long as the session. Detach runs it too.
   */
  protected follow(
    player: PlayerHost,
    fn: (engine: Mattebox | null) => (() => void) | undefined,
  ): void {
    let off: (() => void) | undefined;
    const run = (): void => {
      off?.();
      off = fn(player.engine);
    };
    this.listen(player, ['sourcechange'], run);
    this.offs.push(() => {
      off?.();
      off = undefined;
    });
    run();
  }

  /** Runs `fn` when any of `names` changes on `target`, or under it with `subtree`, until detach. */
  protected observe(
    target: Element,
    names: readonly string[],
    fn: () => void,
    subtree = false,
  ): void {
    const observer = new MutationObserver(fn);
    observer.observe(target, { attributes: true, attributeFilter: [...names], subtree });
    this.offs.push(() => {
      observer.disconnect();
    });
  }

  /** The control is connected inside an upgraded player. Subscribe and render. */
  protected abstract attach(player: PlayerHost): void;

  /** The control left its player. Listeners are already gone; undo anything else. */
  protected detach(_player: PlayerHost): void {}

  /** Draws the current state. Called on every observed attribute change while attached. */
  protected render(): void {}
}
