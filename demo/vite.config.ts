import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';
import { engineStreams } from './engine-streams.js';
import { signedUrl } from './signed-url.js';

// The demo imports the workspace packages by name and gets their sources, so
// HMR works against source and no build is needed first. Pass `--base` for
// the subpath the hosted build is served from.
export default defineConfig({
  plugins: [signedUrl(), engineStreams()],
  resolve: {
    // Each package's languages first: the package names below would match
    // their subpaths too.
    alias: [
      {
        find: /^@mattebox\/player-diagnostics\/locales\/(.+)$/,
        replacement: fileURLToPath(
          new URL('../packages/diagnostics/src/locales/$1.ts', import.meta.url),
        ),
      },
      {
        find: /^@mattebox\/player-cast\/locales\/(.+)$/,
        replacement: fileURLToPath(new URL('../packages/cast/src/locales/$1.ts', import.meta.url)),
      },
      {
        find: /^@mattebox\/player-live-captions\/locales\/(.+)$/,
        replacement: fileURLToPath(
          new URL('../packages/live-captions/src/locales/$1.ts', import.meta.url),
        ),
      },
      {
        find: /^@mattebox\/player-playlist\/locales\/(.+)$/,
        replacement: fileURLToPath(
          new URL('../packages/playlist/src/locales/$1.ts', import.meta.url),
        ),
      },
      {
        find: /^@mattebox\/player-transcript\/locales\/(.+)$/,
        replacement: fileURLToPath(
          new URL('../packages/transcript/src/locales/$1.ts', import.meta.url),
        ),
      },
      {
        find: /^@mattebox\/player-subtitle-translation\/locales\/(.+)$/,
        replacement: fileURLToPath(
          new URL('../packages/subtitle-translation/src/locales/$1.ts', import.meta.url),
        ),
      },
      {
        find: /^@mattebox\/player\/locales\/(.+)$/,
        replacement: fileURLToPath(
          new URL('../packages/player/src/locales/$1.ts', import.meta.url),
        ),
      },
      {
        find: '@mattebox/player-core',
        replacement: fileURLToPath(new URL('../packages/core/src/index.ts', import.meta.url)),
      },
      {
        find: '@mattebox/player-diagnostics',
        replacement: fileURLToPath(
          new URL('../packages/diagnostics/src/index.ts', import.meta.url),
        ),
      },
      {
        find: '@mattebox/player-cast',
        replacement: fileURLToPath(new URL('../packages/cast/src/index.ts', import.meta.url)),
      },
      {
        // Before the package name, which would match the subpath too.
        find: '@mattebox/player-spatial-nav/gamepad',
        replacement: fileURLToPath(
          new URL('../packages/spatial-nav/src/gamepad-index.ts', import.meta.url),
        ),
      },
      {
        find: '@mattebox/player-spatial-nav',
        replacement: fileURLToPath(
          new URL('../packages/spatial-nav/src/index.ts', import.meta.url),
        ),
      },
      {
        find: '@mattebox/player-ads',
        replacement: fileURLToPath(new URL('../packages/ads/src/index.ts', import.meta.url)),
      },
      {
        find: '@mattebox/player-live-captions',
        replacement: fileURLToPath(
          new URL('../packages/live-captions/src/index.ts', import.meta.url),
        ),
      },
      {
        find: '@mattebox/player-360',
        replacement: fileURLToPath(new URL('../packages/360/src/index.ts', import.meta.url)),
      },
      {
        find: '@mattebox/player-preferences',
        replacement: fileURLToPath(
          new URL('../packages/preferences/src/index.ts', import.meta.url),
        ),
      },
      {
        find: '@mattebox/player-playlist',
        replacement: fileURLToPath(new URL('../packages/playlist/src/index.ts', import.meta.url)),
      },
      {
        find: '@mattebox/player-transcript',
        replacement: fileURLToPath(new URL('../packages/transcript/src/index.ts', import.meta.url)),
      },
      {
        find: '@mattebox/player-subtitle-translation',
        replacement: fileURLToPath(
          new URL('../packages/subtitle-translation/src/index.ts', import.meta.url),
        ),
      },
      {
        find: '@mattebox/player',
        replacement: fileURLToPath(new URL('../packages/player/src/index.ts', import.meta.url)),
      },
    ],
  },
  // The logo is imported from docs/, outside the demo root.
  server: {
    fs: { allow: ['..'] },
  },
  build: {
    // The hosted demo is lowered to the same target as the packages' default
    // build, so a deployment exercises what users ship.
    target: 'es2015',
    // One entry per page, in the order of the tabs.
    rollupOptions: {
      input: {
        main: fileURLToPath(new URL('index.html', import.meta.url)),
        playlist: fileURLToPath(new URL('playlist.html', import.meta.url)),
        reels: fileURLToPath(new URL('reels.html', import.meta.url)),
        ads: fileURLToPath(new URL('ads.html', import.meta.url)),
        view360: fileURLToPath(new URL('360.html', import.meta.url)),
        tv: fileURLToPath(new URL('tv.html', import.meta.url)),
      },
    },
  },
});
