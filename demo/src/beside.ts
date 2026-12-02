/**
 * A panel beside the video. The page keeps the panel outside the player,
 * where `for` names the player by its id, and lays the two out in a row.
 * Fullscreen is the player alone, so the page moves the panel into the
 * player for that time: there the panel's button in the bar opens it.
 */

/** The page's CSS for the row, as the demo writes it under the markup. */
export function besideCss(panel: string): string {
  return `<style>
  .watch { display: grid; grid-template-columns: minmax(0, 1fr) 20em; }
  /* The video gives the row its height, and the panel fills it. */
  .watch > ${panel} { height: 0; min-height: 100%; }
</style>`;
}

/**
 * Moves the panel `tag` of `watch` into the player while the player is in
 * fullscreen, and back beside it after. `for` stays on the panel: inside
 * the player it names, the panel is one of the player's own.
 */
export function followFullscreen(watch: HTMLElement, tag: string): void {
  const move = (): void => {
    const player = watch.querySelector('mattebox-player');
    const panel = watch.querySelector(`${tag}[for]`);
    if (player === null || panel === null) return;
    const home = player.matches(':fullscreen') ? player : watch;
    if (panel.parentElement !== home) home.append(panel);
  };
  document.addEventListener('fullscreenchange', move);
}
