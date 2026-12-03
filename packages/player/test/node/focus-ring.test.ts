/**
 * Every focus ring of the workspace takes `--mbx-focus`, so one token on
 * the player moves them all. Read from the stylesheets themselves: a ring
 * in a package's shadow root shows only under focus, in that package's own
 * browser tests.
 */
import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('the focus rings', () => {
  it('take --mbx-focus in every stylesheet, and the accent without it', () => {
    const root = new URL('../../../../', import.meta.url).pathname;
    const sheets = globSync('packages/*/src/**/*.css', { cwd: root });
    expect(sheets.length).toBeGreaterThan(20);
    const rings: string[] = [];
    const wrong: string[] = [];
    for (const sheet of sheets) {
      const lines = readFileSync(`${root}${sheet}`, 'utf8').split('\n');
      for (const line of lines) {
        // A ring that is drawn: `outline: none` and `outline: 0` draw none.
        if (!/^\s*outline:.*\bsolid\b/.test(line)) continue;
        rings.push(sheet);
        if (!/var\(--mbx-focus, var\(--mbx-accent(, #e0543c)?\)\)/.test(line)) {
          wrong.push(`${sheet}: ${line.trim()}`);
        }
      }
    }
    expect(wrong).toEqual([]);
    // The player, and each package that draws a control of its own.
    expect(rings.length).toBeGreaterThanOrEqual(20);
  });
});
