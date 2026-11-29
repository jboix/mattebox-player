/**
 * The browser's Translator API: `Translator.availability()`,
 * `Translator.create()` and `translate()`, which translate on the device.
 * It is experimental. Chrome 138 and Edge 148 have it, on a desktop alone,
 * so every member is detected before use.
 *
 * `create()` downloads the language the first time, and that needs a
 * user's gesture. The browser reports every pair it has as `downloadable`
 * until the page created a translator for it, so a page cannot read which
 * languages a device holds.
 */

export type Availability = 'unavailable' | 'downloadable' | 'downloading' | 'available';

interface Pair {
  readonly sourceLanguage: string;
  readonly targetLanguage: string;
}

interface CreateOptions extends Pair {
  /** Called once with the target that fires `downloadprogress` while the language downloads. */
  readonly monitor?: (monitor: EventTarget) => void;
}

/** The members this package uses, which the DOM types of TypeScript do not have yet. */
interface Instance {
  translate(input: string): Promise<string>;
  destroy(): void;
}

interface TranslatorClass {
  availability(options: Pair): Promise<Availability | null>;
  create(options: CreateOptions): Promise<Instance>;
}

/** Why a translation could not start, for the words the element shows. */
export type Failure = 'language' | 'download' | 'error';

/** A translator for one pair of languages. */
export interface Translation {
  /** `text` in the target language. Calls are answered one after the other. */
  translate(text: string): Promise<string>;
  /** Frees the translator. A call still running is rejected. */
  destroy(): void;
}

/** The browser's class, or null without one. */
function translatorClass(): TranslatorClass | null {
  const found = (globalThis as { Translator?: Partial<TranslatorClass> }).Translator;
  return found !== undefined &&
    typeof found.availability === 'function' &&
    typeof found.create === 'function'
    ? (found as TranslatorClass)
    : null;
}

/** Whether the browser has the Translator API. */
export function supported(): boolean {
  return translatorClass() !== null;
}

/** Whether a pair is one the browser translates, by pair. It does not change while the page lives. */
const known = new Map<string, Promise<boolean>>();

/**
 * Whether the browser translates from `source` to `target`, with or
 * without a download first. Asked once per pair.
 */
export function translates(source: string, target: string): Promise<boolean> {
  const key = `${source}>${target}`;
  let answer = known.get(key);
  if (answer === undefined) {
    const Class = translatorClass();
    answer =
      Class === null
        ? Promise.resolve(false)
        : Class.availability({ sourceLanguage: source, targetLanguage: target }).then(
            (status) => status !== null && status !== 'unavailable',
            // A tag the browser cannot parse.
            () => false,
          );
    known.set(key, answer);
  }
  return answer;
}

/**
 * A translator from `source` to `target`, or why there is none. The first
 * one for a pair downloads the language, which needs a user's gesture, so
 * this runs in the handler of the click that chose the language.
 * `progress` takes the download's percentage while it runs.
 */
export function create(
  source: string,
  target: string,
  progress: (percent: number) => void,
): Promise<Translation | Failure> {
  const Class = translatorClass();
  if (Class === null) return Promise.resolve('error');
  let made: Promise<Instance>;
  try {
    made = Class.create({
      sourceLanguage: source,
      targetLanguage: target,
      monitor: (monitor) => {
        monitor.addEventListener('downloadprogress', (event) => {
          // `loaded` is the part downloaded, from 0 to 1.
          const loaded = (event as Event & { loaded?: number }).loaded ?? 0;
          progress(Math.max(0, Math.min(100, Math.floor(loaded * 100))));
        });
      },
    });
  } catch {
    return Promise.resolve('error');
  }
  return made.then(
    (instance): Translation => ({
      translate: (text) => instance.translate(text),
      destroy: () => {
        instance.destroy();
      },
    }),
    (error: unknown): Failure => {
      const name = (error as { name?: unknown } | null)?.name;
      // No model for the pair, or a tag the browser does not take.
      if (name === 'NotSupportedError') return 'language';
      // No network, a download the viewer or a policy refused, or no gesture to start it.
      if (name === 'NetworkError' || name === 'NotAllowedError') return 'download';
      return 'error';
    },
  );
}
