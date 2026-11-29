<h1>
  <img src="https://raw.githubusercontent.com/jboix/mattebox-player/main/docs/logo.svg" width="44" height="44" align="absmiddle" alt="">
  @mattebox/player-subtitle-translation
</h1>

Subtitle translation for the
[Mattebox player](https://github.com/jboix/mattebox-player). It translates
the subtitle track that shows into another language with the browser's
Translator API.

- The translation runs on the device. The page sends no subtitle text to a server.
- The subtitles menu gets one row for the showing track, such as "Translate from English". The bar gets no button.
- The row shows only while a translatable track shows. That track stays checked.
- A notice over the video says that the browser translated the subtitles automatically.
- The cues are translated in place, so `subtitle-size` and `subtitle-background` still apply.
- Chrome 138 and Edge 148 have the Translator API, on desktop only. In other browsers the menu has no row.

```sh
npm install @mattebox/player-subtitle-translation @mattebox/player mattebox
```

```html
<mattebox-player src="https://example.com/vod/master.m3u8" controls="custom">
  <mbx-subtitle-translation></mbx-subtitle-translation>
  <mbx-control-bar>
    <mbx-play-button></mbx-play-button>
    <mbx-subtitles-menu>
      <mbx-subtitle-translation-items></mbx-subtitle-translation-items>
    </mbx-subtitles-menu>
  </mbx-control-bar>
</mattebox-player>

<script type="module">
  import '@mattebox/player';
  import '@mattebox/player-subtitle-translation';
</script>
```

The [guide chapter](https://github.com/jboix/mattebox-player/blob/main/docs/guide/18-subtitle-translation.md)
lists the attributes, the target languages and the limits.
