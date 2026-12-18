/**
 * The side panel, shown or folded away: one button in the masthead. With
 * the panel away, the player takes the width of the page and the page
 * scrolls as a whole. The choice is kept, and every demo page shares it. The
 * head of each page reads it before the first paint.
 *
 * On a narrow screen the panel sits under the player and the button hides.
 */
const KEY = 'mattebox.demo.panel';
const ICON =
  '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3.5 5h17v14h-17zM14.5 5v14" fill="none" stroke="currentColor" stroke-width="1.8"/><path class="panel-fill" d="M14.5 5h6v14h-6z" fill="currentColor"/></svg>';

export function wirePanel(button: HTMLButtonElement): void {
  const root = document.documentElement;
  button.innerHTML = ICON;
  function paint(): void {
    const open = root.dataset.panel !== 'closed';
    const label = open ? 'Hide the side panel' : 'Show the side panel';
    button.title = label;
    button.setAttribute('aria-label', label);
    button.setAttribute('aria-expanded', String(open));
  }
  button.addEventListener('click', () => {
    const open = root.dataset.panel !== 'closed';
    if (open) root.dataset.panel = 'closed';
    else delete root.dataset.panel;
    try {
      localStorage.setItem(KEY, open ? 'closed' : 'open');
    } catch {
      // Storage may be unavailable; the panel still folds.
    }
    paint();
  });
  paint();
}
