/**
 * The remote control on the TV page. A press sends the key a TV remote
 * sends, as a `keydown` on what has focus on the screen, so the player gets
 * what it gets on a TV. The buttons never take focus: on a TV the remote is
 * not on the screen.
 */

/** A held button repeats, as a remote's does: after a delay, then at a pace. */
const REPEAT_DELAY_MS = 400;
const REPEAT_MS = 120;

/** The keys of a desktop keyboard that stand for a button with another name. */
const ALIASES: Readonly<Record<string, string>> = { Escape: 'GoBack', BrowserBack: 'GoBack' };

/** The element that has focus inside `root`, through shadow roots, or null when focus is elsewhere. */
export function focusedIn(root: HTMLElement): HTMLElement | null {
  let active = document.activeElement;
  if (active === null || active === root || !root.contains(active)) return null;
  while (active?.shadowRoot?.activeElement != null) active = active.shadowRoot.activeElement;
  return active instanceof HTMLElement ? active : null;
}

/**
 * Sends `key` to `target` as a key press. A browser clicks the focused
 * button on a real Enter and not on one from script, so the click comes
 * from here. Returns false when a handler took the key.
 */
export function sendKey(target: HTMLElement, key: string, repeat: boolean): boolean {
  const init = { key, repeat, bubbles: true, composed: true, cancelable: true };
  const free = target.dispatchEvent(new KeyboardEvent('keydown', init));
  if (free && key === 'Enter' && target instanceof HTMLButtonElement) target.click();
  return free;
}

/** Calls `press` for each button of `remote`, again while a button that repeats is held. */
export function wireRemote(
  remote: HTMLElement,
  press: (button: HTMLButtonElement, repeat: boolean) => void,
): void {
  let timer = 0;
  let held: HTMLButtonElement | null = null;

  const release = (): void => {
    clearTimeout(timer);
    held?.classList.remove('pressed');
    held = null;
  };
  const again = (): void => {
    if (held === null) return;
    press(held, true);
    timer = window.setTimeout(again, REPEAT_MS);
  };

  const down = (event: PointerEvent): void => {
    if (!(event.target instanceof Node) || !remote.contains(event.target)) return;
    // The player's open menu closes on a press anywhere else in the document.
    // A real remote presses nothing on the page, so this press stops here.
    event.stopPropagation();
    const button = (event.target as Element).closest('button');
    if (button === null || event.button !== 0) return;
    release();
    held = button;
    button.classList.add('pressed');
    press(button, false);
    // OK, Back, play and mute act once, however long they are held.
    const once = ['Enter', 'GoBack', 'MediaPlayPause'].includes(button.dataset.key ?? '');
    if (!once && button.dataset.volume !== 'mute')
      timer = window.setTimeout(again, REPEAT_DELAY_MS);
  };
  // On the window, which hears a press before the document and its listeners do.
  window.addEventListener('pointerdown', down, { capture: true });
  for (const name of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(name, release);
  remote.addEventListener('pointerleave', release);
  // The focus stays on the screen: a press on a button would move it here.
  remote.addEventListener('mousedown', (event) => event.preventDefault());
  // A long press on a touch screen repeats the key and opens no menu.
  remote.addEventListener('contextmenu', (event) => event.preventDefault());
  // Assistive technology clicks without a pointer: `detail` is 0 then.
  remote.addEventListener('click', (event) => {
    const button = (event.target as Element).closest('button');
    if (button !== null && event.detail === 0) press(button, false);
  });

  // A key of the real keyboard, or of a real remote, lights its button.
  const lit = (event: KeyboardEvent, on: boolean): void => {
    if (!event.isTrusted) return;
    const key = ALIASES[event.key] ?? event.key;
    remote.querySelector(`[data-key="${CSS.escape(key)}"]`)?.classList.toggle('pressed', on);
  };
  document.addEventListener('keydown', (event) => lit(event, true), { capture: true });
  document.addEventListener('keyup', (event) => lit(event, false), { capture: true });
}
