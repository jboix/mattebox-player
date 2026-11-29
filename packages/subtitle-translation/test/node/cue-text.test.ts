import { describe, expect, it } from 'vitest';
import { compose, source } from '../../src/cue-text.js';

describe('source', () => {
  it('gives the words of a cue without its tags', () => {
    expect(source('<v Anna>The <c.yellow>first</c> train leaves.')?.parts).toEqual([
      'The first train leaves.',
    ]);
  });

  it('reads the character references', () => {
    expect(source('Salt &amp; pepper, 1 &lt; 2&nbsp;!')?.parts).toEqual(['Salt & pepper, 1 < 2 !']);
  });

  it('joins the lines of one sentence', () => {
    const from = source('The ferry leaves\nat dawn.');
    expect(from?.parts).toEqual(['The ferry leaves at dawn.']);
    expect(from?.lines).toBe(2);
  });

  it('keeps the speakers of a dialogue apart', () => {
    expect(source('- Are you coming?\n- Not today.')?.parts).toEqual([
      '- Are you coming?',
      '- Not today.',
    ]);
  });

  it('says when the whole cue is in italics', () => {
    expect(source('<i>Meanwhile, at sea.</i>')?.italic).toBe(true);
    expect(source('A <i>café</i> by the station.')?.italic).toBe(false);
  });

  it('gives nothing for a cue with no words', () => {
    for (const text of ['', '   ', '<i></i>', '♪', '♪ ♫ ♪', '- …', '[...]']) {
      expect(source(text)).toBeNull();
    }
  });
});

describe('compose', () => {
  it('writes a short translation on one line', () => {
    const from = source('The ferry\nleaves.');
    expect(from && compose(from, ['Die Fähre legt ab.'])).toBe('Die Fähre legt ab.');
  });

  it('breaks a long translation of two lines near its middle', () => {
    const from = source('The ferry leaves at dawn,\nand the bus waits on the other shore.');
    expect(
      from && compose(from, ['Die Fähre legt bei Tagesanbruch ab, und der Bus wartet drüben.']),
    ).toBe('Die Fähre legt bei Tagesanbruch\nab, und der Bus wartet drüben.');
  });

  it('keeps a translation of one line on one line', () => {
    const from = source('The ferry leaves at dawn and the bus waits.');
    const long = 'Die Fähre legt bei Tagesanbruch ab und der Bus wartet.';
    expect(from && compose(from, [long])).toBe(long);
  });

  it('leaves a long translation without a space on one line', () => {
    const from = source('The ferry leaves at dawn,\nand the bus waits on the other shore.');
    const words =
      'フェリーは夜明けに出発し、バスは向こう岸で待っています。フェリーは夜明けに出発します。';
    expect(from && compose(from, [words])).toBe(words);
  });

  it('writes a dialogue one speaker per line', () => {
    const from = source('- Are you coming?\n- Not today.');
    expect(from && compose(from, ['- Kommst du?', '- Heute nicht.'])).toBe(
      '- Kommst du?\n- Heute nicht.',
    );
  });

  it('writes `&` and `<` as references, so no word reads as a tag', () => {
    const from = source('Salt &amp; pepper.');
    expect(from && compose(from, ['Salz & Pfeffer, 1 < 2.'])).toBe('Salz &amp; Pfeffer, 1 &lt; 2.');
  });

  it('puts the italics back around a cue that was all in them', () => {
    const from = source('<i>Meanwhile, at sea.</i>');
    expect(from && compose(from, ['Währenddessen auf See.'])).toBe('<i>Währenddessen auf See.</i>');
  });
});
