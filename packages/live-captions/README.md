<h1>
  <img src="https://raw.githubusercontent.com/jboix/mattebox-player/main/docs/logo.svg" width="44" height="44" align="absmiddle" alt="">
  @mattebox/player-live-captions
</h1>

Live captions for the
[Mattebox player](https://github.com/jboix/mattebox-player). It generates
captions from the video's audio with the browser's speech recognition
(Web Speech API) and draws them over the video.

- The captions are roll-up captions: two lines at most, five words per line.
- Recognition runs on the device. The browser sends the audio to a server only when you set `cloud`.
- The viewer turns live captions on in the subtitles menu. The item has a badge, "Generated automatically from speech".
- `subtitle-size` and `subtitle-background` on the player apply.
- Chrome is the only browser that recognizes speech from a media track today. In other browsers the menu has no item.

```sh
npm install @mattebox/player-live-captions @mattebox/player mattebox
```

```html
<mattebox-player src="https://example.com/vod/master.m3u8" controls="custom">
  <mbx-live-captions></mbx-live-captions>
  <mbx-control-bar>
    <mbx-play-button></mbx-play-button>
    <mbx-subtitles-menu>
      <mbx-live-captions-item></mbx-live-captions-item>
    </mbx-subtitles-menu>
  </mbx-control-bar>
</mattebox-player>

<script type="module">
  import '@mattebox/player';
  import '@mattebox/player-live-captions';
</script>
```

The [guide chapter](https://github.com/jboix/mattebox-player/blob/main/docs/guide/15-live-captions.md)
lists the attributes, the events and the limits.
