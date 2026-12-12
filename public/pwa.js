'use strict';
if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/sw.js', {scope: '/'})
      .catch(() => { /* Online play remains available if install support is unavailable. */ });
  }, {once:true});
}
