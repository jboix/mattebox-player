<h1>
  <img src="https://raw.githubusercontent.com/jboix/mattebox-player/main/docs/logo.svg" width="44" height="44" align="absmiddle" alt="">
  @mattebox/player-subtitle-translation
</h1>

Subtitle translation for the
[Mattebox player](https://github.com/jboix/mattebox-player): the browser
translates the subtitles into a language the stream does not have.

- The translation runs on the device, with the browser's Translator API. No text leaves it.
- The subtitles menu gains one row, named after the track that shows: "Translate from English". The bar gains no button.
- The row is there only while a track that can be translated shows, and that track stays checked.
- A notice over the picture says a machine translated the words.
- The subtitles stay the browser's own cues, in the size and background chosen in the menu.
- Chrome 138 and Edge 148 have the API, on a desktop. Elsewhere the menu shows no row.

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
lists the attributes, the languages and the limits.
