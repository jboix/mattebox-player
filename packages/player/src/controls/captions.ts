/**
 * Captions: text an owner draws over the picture, such as the words of
 * `@mattebox/player-live-captions` or the subtitles `<mbx-360>` writes
 * over its view. Each owner gives its own, as for the spots, so one owner
 * never replaces another's. The owner clears its captions when they no
 * longer apply.
 *
 * The player draws them in one layer in its shadow root, so the size, the
 * background and the place above the bar are written once. They agree
 * with the native cues: the same sizes from `subtitle-size`, the same
 * backgrounds from `subtitle-background`, and the same rest, above the
 * bar while it shows and one line off the picture's edge while it is
 * hidden.
 *
 * The stream's own subtitles are not drawn here. They stay native cues,
 * which also show in an iPhone's fullscreen, in Picture-in-Picture and
 * over AirPlay, where no element of the page does.
 */
import { CUE_SIZE, LINE_HEIGHT, restLines, SCALES } from './cues.js';

/**
 * One block of text over the picture. The fields are named after
 * `VTTCue`, so a cue's `line`, `position` and `align` can join as optional
 * fields later.
 */
export interface Caption {
  /** The words, as plain text. A line break starts a new line. */
  readonly text: string;
  /** The words are the owner's own, such as why it stopped, and not the programme's. They show in italics. */
  readonly notice?: boolean;
}

export interface Captions {
  /** Every owner's captions, in the order they show, from the top. */
  readonly list: readonly Caption[];
  /**
   * Sets the captions of `owner`. An empty list removes them, and a
   * caption without text is left out. An owner that starts to write goes
   * above the owners that show already, so the text on screen does not
   * move.
   */
  set(owner: string, captions: readonly Caption[]): void;
}

/** The layer: the captions, and the node that draws them. */
export interface CaptionLayer {
  readonly captions: Captions;
  /** The node, for the player's stage. */
  readonly root: HTMLElement;
  /** Follows the picture's size, the bar and the look from now on. Returns the function that stops. */
  watch(): () => void;
}

/** The layer's part in the player's shadow root. */
const LAYER = 'captions';

/** The bar, read for what it covers. Its tag is not imported: the bar is an entry of its own. */
const BAR = 'mbx-control-bar';

/** What the layer reads of the bar. A bar that is not defined yet has no method. */
interface Bar extends HTMLElement {
  covered?(): { readonly top: number; readonly bottom: number };
}

/** The player's attributes that change the size of the text or its place. */
const WATCHED = ['subtitle-size', 'idle', 'layout', 'controls'];

function same(a: readonly Caption[], b: readonly Caption[]): boolean {
  return (
    a.length === b.length &&
    a.every((caption, i) => caption.text === b[i]?.text && !caption.notice === !b[i]?.notice)
  );
}

/**
 * The height of the text the layer of `host` shows, in pixels, or 0 with
 * none. The cue lift reads it, so a native cue rests above the text.
 */
export function captionsHeight(host: HTMLElement): number {
  const layer = host.shadowRoot?.querySelector(`[part~="${LAYER}"]`);
  return layer == null ? 0 : layer.getBoundingClientRect().height;
}

/** The layer of `host`, over `video`; `emit` reports each change as `captionschange`, with the list. */
export function captionLayer(
  host: HTMLElement,
  video: HTMLVideoElement,
  emit: (list: readonly Caption[]) => void,
): CaptionLayer {
  const owners = new Map<string, readonly Caption[]>();
  let list: readonly Caption[] = [];
  const root = document.createElement('div');
  root.setAttribute('part', LAYER);
  // A picture of words the viewer hears, or reads in the cues: a screen reader would say them twice.
  root.setAttribute('aria-hidden', 'true');
  root.hidden = true;

  /** Sizes the text from the picture's height, and rests it above the bar or off the edge, as the cues. */
  function place(): void {
    if (root.hidden) return;
    const box = video.getBoundingClientRect();
    // Not laid out, or no picture: the stylesheet's own size and rest apply.
    if (box.height === 0) return;
    const scale = SCALES[host.getAttribute('subtitle-size') ?? ''] ?? 1;
    const font = box.height * CUE_SIZE * scale;
    const unit = font * LINE_HEIGHT;
    const bar = host.querySelector<Bar>(BAR);
    const span = bar?.covered?.();
    const on = bar != null && span !== undefined && !bar.hasAttribute('idle');
    const lines = restLines(unit, box.height, span === undefined ? 0 : span.bottom - span.top, on);
    // From the stage's bottom edge, which is under the video's when the page gives the player more height.
    const stage = (root.parentElement ?? host).getBoundingClientRect();
    root.style.setProperty('--mbx-captions-size', `${Math.round(font)}px`);
    root.style.setProperty(
      '--mbx-captions-lift',
      `${Math.round(stage.bottom - box.bottom + lines * unit)}px`,
    );
  }

  /** One paragraph per caption, reused, so a caption whose words did not change is left alone. */
  function draw(): void {
    const blocks = root.children;
    while (blocks.length > list.length) blocks[blocks.length - 1]?.remove();
    while (blocks.length < list.length) {
      // The words sit in a span inside the paragraph, and stay inline, where a background can follow each line.
      const block = document.createElement('p');
      const text = document.createElement('span');
      text.setAttribute('part', 'caption-text');
      block.append(text);
      root.append(block);
    }
    list.forEach((caption, i) => {
      const block = blocks[i];
      const text = block?.firstElementChild;
      if (block == null || text == null) return;
      const part = caption.notice === true ? 'caption notice' : 'caption';
      if (block.getAttribute('part') !== part) block.setAttribute('part', part);
      if (text.textContent !== caption.text) text.textContent = caption.text;
    });
    root.hidden = list.length === 0;
    place();
  }

  return {
    captions: {
      get list() {
        return list;
      },
      set(owner, captions) {
        // A copy, so a list the owner changes later is told from this one. A caption without words is left out.
        const next = captions
          .filter((caption) => caption.text !== '')
          .map(({ text, notice }) => (notice === true ? { text, notice } : { text }));
        // The same words again: nothing to draw, and no event.
        if (same(owners.get(owner) ?? [], next)) return;
        if (next.length === 0) owners.delete(owner);
        else owners.set(owner, next);
        // The first owner sits lowest, so the newest is first from the top.
        list = [...owners.values()].reverse().flat();
        draw();
        emit(list);
      },
    },
    root,
    watch() {
      const attributes = new MutationObserver(place);
      attributes.observe(host, { attributes: true, attributeFilter: WATCHED });
      // The picture's box follows the page, fullscreen and the source's own ratio.
      const sizes = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(place);
      sizes?.observe(video);
      place();
      return () => {
        attributes.disconnect();
        sizes?.disconnect();
      };
    },
  };
}
