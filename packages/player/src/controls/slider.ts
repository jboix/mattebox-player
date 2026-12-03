/**
 * The slider primitive the seek bar and the volume share: a `div` with
 * `role="slider"`, pointer capture for the drag, and the arrow keys. It
 * owns geometry only. What the value means and what happens on change is
 * the caller's, through `onInput`.
 *
 * Not `<input type="range">`: a range input cannot carry layers such as
 * buffered ranges, its geometry is not readable for a preview anchor, and
 * it renders differently per browser. The track is exposed so a caller can
 * lay its own layers on it.
 *
 * The track and the thumb sit on a rail inset from the root's edges by half
 * a thumb, so the thumb at either end is whole and not clipped, and every
 * fraction is measured against the rail.
 *
 * The steps are read on every key, so an element can take them from its
 * attributes as they change.
 *
 * A vertical slider is the same slider on the other axis: the pointer is
 * read from the foot of the rail, and the fill grows from there. The keys
 * do not change with it. Right and Up raise the value, Left and Down lower
 * it, as the WAI-ARIA slider pattern has them for either orientation.
 * Nothing follows the direction of the text, so a right-to-left page does
 * not flip it.
 *
 * A drag ends on `pointerup`, and also on a move that reports no button
 * held: the button went up where no `pointerup` reached the slider, such
 * as outside the window, and the thumb must not stay on the pointer. A
 * lost capture ends it too.
 */
import { el } from '../dom.js';

export interface SliderOptions {
  /** What an arrow key moves the value by. */
  readonly step: () => number;
  /** What Page Up and Page Down move it by. */
  readonly page: () => number;
  /** The value the pointer or a key asked for, clamped to the range, and whether a key asked. */
  readonly onInput: (value: number, key: boolean) => void;
  /** A pointer took the thumb, or let it go. The element carries it as `dragging`. */
  readonly onDrag: (on: boolean) => void;
}

export interface Slider {
  readonly root: HTMLElement;
  /** The accessible name. */
  label(text: string): void;
  /** The bar the fill sits on. A caller lays extra layers on it. */
  readonly track: HTMLElement;
  /** What fractions are measured against: the track's extent, inset from the root. */
  readonly rail: HTMLElement;
  /** Whether a pointer holds the thumb. A caller keeps its own reads off the thumb meanwhile. */
  dragging(): boolean;
  /** The range the value maps onto. */
  range(min: number, max: number): void;
  /** Where the thumb sits, and what a screen reader hears. */
  set(value: number, text: string): void;
  /** Turns the slider on its vertical axis, or back. It then carries `aria-orientation`. */
  vertical(on: boolean): void;
  dispose(): void;
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function slider(options: SliderOptions): Slider {
  const { onInput } = options;
  const root = el('div', 'slider');
  root.setAttribute('role', 'slider');
  root.tabIndex = 0;
  const rail = el('div', 'rail');
  const track = el('div', 'track');
  const fill = el('div', 'fill');
  const thumb = el('div', 'thumb');
  track.append(fill);
  rail.append(track, thumb);
  root.append(rail);

  let min = 0;
  let max = 1;
  let value = 0;
  let held = false;
  let upright = false;

  /** The whole inline style each time, so a change of axis leaves nothing of the other one. */
  function paint(): void {
    const fraction = max > min ? (value - min) / (max - min) : 0;
    const percent = `:${fraction * 100}%`;
    fill.style.cssText = (upright ? 'height' : 'width') + percent;
    thumb.style.cssText = (upright ? 'bottom' : 'left') + percent;
  }

  /** The value under the pointer: along the rail from its left, or from its foot when vertical. */
  function at(event: PointerEvent): number {
    const rect = rail.getBoundingClientRect();
    const size = upright ? rect.height : rect.width;
    if (size === 0) return min;
    const along = upright ? rect.bottom - event.clientY : event.clientX - rect.left;
    return min + clamp(along / size, 0, 1) * (max - min);
  }

  function hold(on: boolean): void {
    held = on;
    options.onDrag(on);
  }

  function down(event: PointerEvent): void {
    if (event.button !== 0) return;
    event.preventDefault();
    hold(true);
    // A synthetic event carries no active pointer, and capture throws on it.
    try {
      root.setPointerCapture(event.pointerId);
    } catch {
      // Nothing to capture; the drag still follows moves over the root.
    }
    onInput(at(event), false);
  }

  function move(event: PointerEvent): void {
    if (!held) return;
    // A mouse that moves with no button down has let go; a touch or a pen
    // in contact reports one.
    if (event.buttons === 0) {
      up(event);
      return;
    }
    onInput(at(event), false);
  }

  function up(event: PointerEvent): void {
    if (!held) return;
    hold(false);
    onInput(at(event), false);
  }

  function cancel(): void {
    if (held) hold(false);
  }

  function key(event: KeyboardEvent): void {
    // Handled already, by a handler that decides first, such as a spatial
    // navigation listening on the player in the capture phase.
    if (event.defaultPrevented) return;
    let next: number;
    switch (event.key) {
      case 'ArrowRight':
      case 'ArrowUp':
        next = value + options.step();
        break;
      case 'ArrowLeft':
      case 'ArrowDown':
        next = value - options.step();
        break;
      case 'PageUp':
        next = value + options.page();
        break;
      case 'PageDown':
        next = value - options.page();
        break;
      case 'Home':
        next = min;
        break;
      case 'End':
        next = max;
        break;
      default:
        return;
    }
    event.preventDefault();
    onInput(clamp(next, min, max), true);
  }

  root.addEventListener('pointerdown', down);
  root.addEventListener('pointermove', move);
  root.addEventListener('pointerup', up);
  root.addEventListener('pointercancel', cancel);
  root.addEventListener('lostpointercapture', cancel);
  root.addEventListener('keydown', key);

  return {
    root,
    track,
    rail,
    label(text: string): void {
      root.setAttribute('aria-label', text);
    },
    dragging(): boolean {
      return held;
    },
    range(low: number, high: number): void {
      min = low;
      max = high;
      root.setAttribute('aria-valuemin', String(low));
      root.setAttribute('aria-valuemax', String(high));
      paint();
    },
    set(next: number, text: string): void {
      value = clamp(next, min, max);
      root.setAttribute('aria-valuenow', String(value));
      root.setAttribute('aria-valuetext', text);
      paint();
    },
    vertical(on: boolean): void {
      upright = on;
      // Horizontal is the role's default, so it is not said.
      if (on) root.setAttribute('aria-orientation', 'vertical');
      else root.removeAttribute('aria-orientation');
      paint();
    },
    dispose(): void {
      root.removeEventListener('pointerdown', down);
      root.removeEventListener('pointermove', move);
      root.removeEventListener('pointerup', up);
      root.removeEventListener('pointercancel', cancel);
      root.removeEventListener('lostpointercapture', cancel);
      root.removeEventListener('keydown', key);
    },
  };
}
