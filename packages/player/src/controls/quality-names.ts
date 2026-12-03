/**
 * The words the quality menu shows for each rendition, best first. Pure,
 * node-tested.
 *
 * A row is a name and marks. The name is the height. The marks are the
 * definition (HD, 4K, 8K), the frame rate above 30, and HDR or Dolby
 * Vision. The name grows only as far as it must to tell rows apart: the
 * bitrate where two rows carry the same name and marks, then the codec
 * where they still do. Rows that read the same after that are one choice
 * for a viewer, and show once.
 *
 * The text is the row on one line, `1080p60 HDR`, for the places that
 * draw no mark.
 */
import type { Rendition } from 'mattebox';

/** The codec families a viewer may recognise, by their RFC 6381 prefix. */
const CODECS: ReadonlyArray<readonly [RegExp, string]> = [
  [/^av(c1|c3)/, 'H.264'],
  [/^h(vc1|ev1)/, 'HEVC'],
  [/^vp0?9/, 'VP9'],
  [/^av01/, 'AV1'],
];

/** Dolby Vision, in the codec itself or as a layer over it. */
function dolbyVision(rendition: Rendition): boolean {
  const codecs = `${rendition.codecs ?? ''},${rendition.supplementalCodecs ?? ''}`;
  return /(^|[,/])\s*(dvh1|dvhe|dav1|dva1)/.test(codecs);
}

/** 0 for SDR, 1 for HDR, 2 for Dolby Vision: the sort order and the word. */
function range(rendition: Rendition): number {
  if (dolbyVision(rendition)) return 2;
  return rendition.videoRange === 'PQ' || rendition.videoRange === 'HLG' ? 1 : 0;
}

function rate(rendition: Rendition): number {
  return Math.round(rendition.frameRate ?? 0);
}

/** The average bitrate where the manifest gives one: closer to what plays. */
function bitrate(rendition: Rendition): string {
  const bps = rendition.averageBitrate ?? rendition.bitrate;
  return bps < 1e6 ? `${Math.round(bps / 1000)} kbps` : `${(bps / 1e6).toFixed(1)} Mbps`;
}

function codec(rendition: Rendition): string | undefined {
  const codecs = rendition.codecs ?? '';
  return CODECS.find(([pattern]) => pattern.test(codecs))?.[1];
}

/** The mark of a height: HD from 720p, 4K from 2160p, 8K from 4320p. */
export function definition(height: number | undefined): string | undefined {
  if (height === undefined || height < 720) return undefined;
  if (height < 2160) return 'HD';
  return height < 4320 ? '4K' : '8K';
}

/** A rendition's id, the name of its row, the marks after the name, and the row as one line of text. */
export type QualityLabel = readonly [
  id: string,
  name: string,
  marks: readonly string[],
  text: string,
];

const RANGES = ['', 'HDR', 'Dolby Vision'] as const;

/** The label of every rendition, best first, twins included. */
export function qualityLabels(renditions: readonly Rendition[]): QualityLabel[] {
  const sorted = [...renditions].sort(
    (a, b) =>
      (b.height ?? 0) - (a.height ?? 0) ||
      rate(b) - rate(a) ||
      range(b) - range(a) ||
      (b.averageBitrate ?? b.bitrate) - (a.averageBitrate ?? a.bitrate),
  );
  const rows = sorted.map((r) => {
    const name = r.height === undefined ? bitrate(r) : `${r.height}p`;
    const fps = rate(r) > 30 ? String(rate(r)) : '';
    const wide = RANGES[range(r)] as string;
    const marks = [definition(r.height), fps, wide].filter((mark): mark is string => !!mark);
    return [name, marks, `${name}${fps}${wide && ` ${wide}`}`] as const;
  });
  // Two rows that differ by a mark are told apart already.
  const bases = rows.map(([, , base]) => base);
  // Each step adds its part only to the entries that still share a label.
  let labels = bases;
  for (const part of [bitrate, codec]) {
    labels = labels.map((label, i) => {
      const twin = labels.some((other, j) => j !== i && other === label);
      const extra = part(sorted[i] as Rendition);
      return twin && extra !== undefined && !label.endsWith(extra) ? `${label} · ${extra}` : label;
    });
  }
  // Where nothing told a group apart (one stream on two CDNs), the parts
  // added are noise: the group keeps its base label.
  labels = labels.map((label, i) =>
    bases.every((base, j) => base !== bases[i] || labels[j] === label)
      ? (bases[i] as string)
      : label,
  );
  return sorted.map((r, i) => {
    const [name, marks, base] = rows[i] as (typeof rows)[number];
    const text = labels[i] as string;
    // What the steps added to the line goes after the name too.
    return [r.id, `${name}${text.slice(base.length)}`, marks, text] as const;
  });
}

/** The label of each rendition, best first, one entry per distinct row. */
export function qualityNames(renditions: readonly Rendition[]): QualityLabel[] {
  const seen = new Set<string>();
  return qualityLabels(renditions).filter(([, , , text]) => {
    if (seen.has(text)) return false;
    seen.add(text);
    return true;
  });
}
