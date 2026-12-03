function e(e){return`<style>
  .watch { display: grid; grid-template-columns: minmax(0, 1fr) 20em; }
  /* The video gives the row its height, and the panel fills it. */
  .watch > ${e} { height: 0; min-height: 100%; }
</style>`}function t(e,t){document.addEventListener(`fullscreenchange`,()=>{let n=e.querySelector(`mattebox-player`),r=e.querySelector(`${t}[for]`);if(n===null||r===null)return;let i=n.matches(`:fullscreen`)?n:e;r.parentElement!==i&&i.append(r)})}export{t as n,e as t};