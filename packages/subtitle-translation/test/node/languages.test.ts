import { describe, expect, it } from 'vitest';
import { CANDIDATES, normalize, primary, translatable } from '../../src/languages.js';

describe('normalize', () => {
  it('turns a stream tag into its canonical form', () => {
    expect(normalize('deu')).toBe('de');
    expect(normalize(' DE_ch ')).toBe('de-CH');
  });

  it('names no language for an empty, undetermined or malformed tag', () => {
    for (const tag of ['', 'und', 'zxx', 'mul', 'mis', 'not a tag', null, undefined]) {
      expect(normalize(tag)).toBe('');
    }
  });
});

describe('primary', () => {
  it('reads the language of a tag', () => {
    expect(primary('de-CH')).toBe('de');
    expect(primary('zh-Hant')).toBe('zh');
  });
});

describe('translatable', () => {
  it('gives the language alone', () => {
    expect(translatable('de-CH')).toBe('de');
    expect(translatable('fre-CA')).toBe('fr');
    expect(translatable('pt_BR')).toBe('pt');
  });

  it('keeps the traditional script of Chinese, written or implied by the region', () => {
    expect(translatable('zh')).toBe('zh');
    expect(translatable('zh-CN')).toBe('zh');
    expect(translatable('zh-Hant')).toBe('zh-Hant');
    expect(translatable('zh-TW')).toBe('zh-Hant');
    expect(translatable('zh-Hant-HK')).toBe('zh-Hant');
  });

  it("names Norwegian Bokmål as Chrome's list does", () => {
    expect(translatable('nb')).toBe('no');
    expect(translatable('nob')).toBe('no');
  });

  it('gives nothing for a tag that names no language', () => {
    expect(translatable('und')).toBe('');
    expect(translatable(null)).toBe('');
  });

  it('leaves every candidate as it is', () => {
    for (const tag of CANDIDATES) expect(translatable(tag)).toBe(tag);
  });
});
