/*
 * Deterministic stand-in for https://www.youtube.com/iframe_api, used ONLY by the automated browser tests.
 * It implements the subset of the IFrame Player API that Vocalis uses, with a simulated playback clock,
 * and records every call in window.__yt.calls so tests can check seeks, loops and pauses.
 * It produces no audio and does not pretend to be a real video.
 *
 * Special video IDs:  EMBEDBLOCK1 -> onError(150)   GONEVIDEO11 -> onError(100)
 */
(function () {
  var calls = [];
  window.__yt = { calls: calls, players: [] };
  function Player(el, opts) {
    var self = this, state = -1, base = 0, startedAt = 0, rate = 1, duration = 240;
    var box = document.createElement('div');
    box.className = 'fake-yt';
    box.setAttribute('data-video', opts.videoId);
    box.style.cssText = 'position:absolute;inset:0;display:grid;place-items:center;background:#222;color:#eee;font:14px sans-serif';
    box.textContent = 'Simulated YouTube player (automated test) — ' + opts.videoId;
    el.replaceWith(box);
    function now() { return state === 1 ? Math.min(duration, base + ((performance.now() - startedAt) / 1000) * rate) : base; }
    function fire(s) { state = s; calls.push(['state', s]); if (opts.events && opts.events.onStateChange) opts.events.onStateChange({ data: s, target: self }); }
    this.playVideo = function () { calls.push(['play', now()]); base = now(); startedAt = performance.now(); fire(1); };
    this.pauseVideo = function () { calls.push(['pause', now()]); base = now(); fire(2); };
    this.seekTo = function (t) { calls.push(['seek', t]); base = t; startedAt = performance.now(); };
    this.getCurrentTime = function () { return now(); };
    this.getDuration = function () { return duration; };
    this.getPlayerState = function () { return state; };
    this.setPlaybackRate = function (r) { calls.push(['rate', r]); base = now(); startedAt = performance.now(); rate = r; };
    this.getAvailablePlaybackRates = function () { return [0.5, 0.75, 1, 1.25, 1.5]; };
    this.destroy = function () { calls.push(['destroy']); box.remove(); };
    calls.push(['create', opts.videoId, JSON.stringify(opts.playerVars || {}), opts.host || '']);
    window.__yt.players.push(this);
    setTimeout(function () {
      if (opts.videoId === 'EMBEDBLOCK1') { if (opts.events.onError) opts.events.onError({ data: 150 }); return; }
      if (opts.videoId === 'GONEVIDEO11') { if (opts.events.onError) opts.events.onError({ data: 100 }); return; }
      if (opts.events && opts.events.onReady) opts.events.onReady({ target: self });
    }, 60);
  }
  window.YT = { Player: Player, PlayerState: { UNSTARTED: -1, ENDED: 0, PLAYING: 1, PAUSED: 2, BUFFERING: 3, CUED: 5 } };
  setTimeout(function () { if (window.onYouTubeIframeAPIReady) window.onYouTubeIframeAPIReady(); }, 30);
})();
