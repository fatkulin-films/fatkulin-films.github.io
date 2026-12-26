/* FATKULIN FILMS local-first event collector (classic script, no dependencies). */
(function (w, d) {
  "use strict";
  if (w.FFMetrics) return;
  var cfg = w.FF_COUNTER_CONFIG || {};
  var events = [], currentId = null, video = null, detach = [];
  var sessionStart = Date.now(), sessionClosed = false, currentType = "reel";
  var selected = Object.create(null), primaryConsumed = Object.create(null), attempt = null, consent = false, lastClosed = null;
  var attached = false, metrikaLoading = false, metrikaReady = false, pendingExternal = [];
  var ID_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;
  var CONTACT_CODES = { telegram: true, vk: true, youtube: true, instagram: true, channel: true, email: true, phone: true, website: true };
  var PROGRESS = [25, 50, 75];
  function now() { return Date.now(); }
  function safeId(id) { return typeof id === "string" && ID_RE.test(id) ? id : null; }
  function safeContact(code) { return typeof code === "string" && CONTACT_CODES[code.toLowerCase()] ? code.toLowerCase() : null; }
  function round2(n) { return Math.round(n * 100) / 100; }
  function emit(name, data) {
    var item = { name: name, at: now() };
    if (data) Object.keys(data).forEach(function (k) {
      var v = data[k];
      if (v !== undefined && v !== null && (typeof v === "string" || typeof v === "number" || typeof v === "boolean")) item[k] = v;
    });
    if (name.indexOf("reel_") === 0) {
      var eventType = data && data.media_type === "film" ? "film" : currentType;
      item.name = eventType === "film" ? name.replace(/^reel_/, "film_") : name;
      item.media_type = eventType;
      if (item.reel_id) {
        if (eventType === "film") { item.film_id = item.reel_id; delete item.reel_id; }
        else item.media_id = item.reel_id;
      }
      if (item.from_reel_id) {
        var fromType = data && data.from_media_type === "film" ? "film" : "reel";
        if (fromType === "film") { item.from_film_id = item.from_reel_id; delete item.from_reel_id; }
        else item.from_media_id = item.from_reel_id;
      }
    }
    events.push(item); sendExternal(item); return item;
  }
  function visible() { return !d.hidden; }
  function itemKey(type, id) { return (type || "reel") + ":" + id; }
  function cleanAttempt(id) {
    var consumed = !!(id && primaryConsumed[itemKey(currentType, id)]);
    return { armed: false, active: false, started: false, engaged: false,
      watched: 0, cycleWatched: 0, lastMedia: null, lastWall: null, progress: Object.create(null),
      firstComplete: false, loops: 0, pendingLoopSeek: false, manualSeekAt: 0,
      startedByLoop: false, primaryPassClosed: consumed, primaryPassEligible: !consumed };
  }
  function addOnce(set, id) { if (!set[id]) { set[id] = true; return true; } return false; }
  function duration() { var n = video && Number(video.duration); return Number.isFinite(n) && n > 0 ? n : 0; }
  function consumePrimary(id, state) {
    if (id && state && state.started && !state.primaryPassClosed) {
      state.primaryPassClosed = true; state.primaryPassEligible = false; primaryConsumed[itemKey(currentType, id)] = true;
    }
  }
  function flushSummary(reason) {
    if (sessionClosed) return; sessionClosed = true;
    emit("session_summary", { reason: reason || "close", distinct_reels: Object.keys(selected).filter(function (key) { return key.indexOf("reel:") === 0; }).length, distinct_films: Object.keys(selected).filter(function (key) { return key.indexOf("film:") === 0; }).length,
      session_seconds: round2(Math.max(0, (now() - sessionStart) / 1000)) });
  }
  function setBaseline() {
    if (attempt && attempt.active && visible() && video) { attempt.lastMedia = Number(video.currentTime) || 0; attempt.lastWall = now(); }
    else if (attempt) { attempt.lastMedia = null; attempt.lastWall = null; }
  }
  function maybeProgress() {
    var dur = duration(); if (!attempt || !dur) return;
    if (!attempt.primaryPassClosed && attempt.primaryPassEligible) {
      var pct = Math.floor(attempt.cycleWatched / dur * 100);
      PROGRESS.forEach(function (threshold) {
        if (pct >= threshold && !attempt.progress[threshold]) {
          attempt.progress[threshold] = true;
          emit("reel_progress", { reel_id: currentId, percent: threshold, watched_seconds: round2(attempt.watched) });
        }
      });
    }
    if (!attempt.engaged && attempt.watched >= 2) {
      attempt.engaged = true;
      if (addOnce(selected, itemKey(currentType, currentId))) emit("reel_engaged", { reel_id: currentId, watched_seconds: round2(attempt.watched) });
    }
  }
  function completeCycle() {
    var dur = duration();
    if (!attempt || !dur) return false;
    var isAutomatic = attempt.startedByLoop;
    attempt.startedByLoop = !!(video && video.loop);
    var qualifies = attempt.cycleWatched + 0.02 >= dur * 0.9;
    if (!attempt.primaryPassClosed) {
      attempt.primaryPassClosed = true;
      attempt.primaryPassEligible = false;
      if (currentId) primaryConsumed[itemKey(currentType, currentId)] = true;
      if (qualifies) {
        attempt.firstComplete = true; attempt.progress[100] = true;
        emit("reel_progress", { reel_id: currentId, percent: 100, watched_seconds: round2(attempt.watched) });
        emit("reel_complete", { reel_id: currentId, watched_seconds: round2(attempt.watched), first_attempt: true });
      }
      attempt.cycleWatched = 0;
      return qualifies;
    }
    if (qualifies && isAutomatic) { attempt.loops += 1; emit("reel_loop_repeat", { reel_id: currentId, repeat: attempt.loops }); }
    attempt.cycleWatched = 0;
    return qualifies;
  }
  function onPlay() {
    if (!attempt || !currentId || !attempt.armed || !visible() || video.paused) return; // preview never counts
    attempt.armed = false; attempt.active = true;
    if (!attempt.started) { attempt.started = true; emit("reel_play_start", { reel_id: currentId }); }
    else emit("reel_resume", { reel_id: currentId, watched_seconds: round2(attempt.watched) });
    setBaseline();
  }
  function onPause() {
    if (!attempt) return;
    if (attempt.active && currentId && !video.ended && visible())
      emit("reel_pause", { reel_id: currentId, watched_seconds: round2(attempt.watched) });
    attempt.active = false; attempt.armed = false; setBaseline();
  }
  function onSeeking() {
    if (!attempt) return;
    var dur = duration(), from = attempt.lastMedia, manual = attempt.manualSeekAt && now() - attempt.manualSeekAt <= 1500;
    attempt.manualSeekAt = 0;
    // A native rewind can follow a stalled or late timeupdate. Do not lose a
    // fully watched lap when its final 600 ms were not sampled. A slider seek
    // always wins. The seeked handler still requires landing at the start.
    var nearEnd = from !== null && from > dur - 0.6;
    var sampled = attempt.cycleWatched + 0.02 >= dur * 0.9;
    attempt.pendingLoopSeek = !!(!manual && attempt.active && visible() && video && video.loop && dur && (nearEnd || sampled));
    attempt.lastMedia = null; attempt.lastWall = null;
    if (!attempt.pendingLoopSeek) { attempt.startedByLoop = false; attempt.cycleWatched = 0; consumePrimary(currentId, attempt); }
  }
  function onSeeked() {
    if (attempt && attempt.pendingLoopSeek) {
      if (video && video.loop && Number(video.currentTime) < 0.6) completeCycle();
      else attempt.cycleWatched = 0;
    }
    if (attempt) attempt.pendingLoopSeek = false;
    setBaseline();
  }
  function onStall() { if (attempt) { attempt.lastMedia = null; attempt.lastWall = null; } }
  function onTick() {
    if (!attempt || !attempt.active || !visible() || !video) { setBaseline(); return; }
    var media = Number(video.currentTime), wall = now(), dur = duration();
    if (!Number.isFinite(media)) return;
    if (attempt.lastMedia === null || attempt.lastWall === null) { attempt.lastMedia = media; attempt.lastWall = wall; return; }
    var md = media - attempt.lastMedia, wd = Math.max(0, (wall - attempt.lastWall) / 1000), rate = Number(video.playbackRate) || 1;
    var plausible = md > 0 && wd > 0 && wd <= 2.5 && md <= wd * Math.max(1.25, rate * 1.35) + 0.08;
    if (plausible) { attempt.watched += md; attempt.cycleWatched += md; maybeProgress(); }
    if (dur && attempt.lastMedia > dur - 0.6 && media < 0.6) completeCycle();
    attempt.lastMedia = media; attempt.lastWall = wall;
  }
  function onEnded() {
    var dur = duration();
    if (attempt && dur && Number(video.currentTime) >= dur - 0.3) completeCycle();
    if (attempt) { attempt.active = false; setBaseline(); }
  }
  function listen(target, type, fn) { target.addEventListener(type, fn); detach.push(function () { target.removeEventListener(type, fn); }); }
  function bind(v) {
    if (!v || typeof v.addEventListener !== "function") return false;
    detach.forEach(function (f) { f(); }); detach = []; video = v; attempt = cleanAttempt();
    listen(v, "playing", onPlay); listen(v, "pause", onPause);
    listen(v, "seeking", onSeeking); listen(v, "seeked", onSeeked);
    ["waiting", "stalled", "emptied"].forEach(function (t) { listen(v, t, onStall); });
    listen(v, "timeupdate", onTick); listen(v, "ended", onEnded); attached = true; return true;
  }
  function select(id, type) {
    type = type === "film" ? "film" : "reel";
    id = safeId(id); if (!id) return false;
    var prev = currentId, priorWatch = attempt ? attempt.watched : 0;
    if (!prev && lastClosed) { prev = lastClosed.id; priorWatch = lastClosed.watched; lastClosed = null; }
    if (prev && (prev !== id || currentType !== type)) {
      consumePrimary(prev, attempt);
      emit("reel_switch", { from_reel_id: prev, reel_id: id, from_watched_seconds: round2(priorWatch), media_type: type, from_media_type: currentType });
    }
    var sameCurrent = currentId === id && currentType === type; currentId = id; currentType = type;
    if (!sameCurrent || !attempt) attempt = cleanAttempt(id);
    emit("reel_select", { reel_id: id }); return true;
  }
  function intent() {
    if (!currentId || !attached) return false;
    if (!attempt) attempt = cleanAttempt();
    if (!attempt.active) attempt.armed = true;
    return true;
  }
  function seek() { if (!currentId || !video || !attempt) return false; attempt.manualSeekAt = now(); return true; }
  function close() {
    if (currentId) {
      var watched = attempt ? round2(attempt.watched) : 0;
      consumePrimary(currentId, attempt);
      emit("reel_close", { reel_id: currentId, watched_seconds: watched });
      lastClosed = { id: currentId, watched: watched };
    }
    currentId = null; attempt = cleanAttempt(); return true;
  }
  function contact(code) { code = safeContact(code); if (!code) return false; emit("contact_click", { contact_code: code }); return true; }
  function log() { return events.map(function (e) { return Object.assign({}, e); }); }
  function safePageAndReferrer() {
    try {
      var page = new URL(w.location.href);
      if (page.protocol !== "https:" && page.protocol !== "http:") return null;
      var ref = "";
      if (d.referrer) { try { var parsedRef = new URL(d.referrer); if (parsedRef.protocol === "https:" || parsedRef.protocol === "http:") ref = parsedRef.origin; } catch (_) {} }
      return { url: page.origin + page.pathname, referer: ref };
    } catch (_) { return null; }
  }
  function eligible() {
    if (!cfg.enabled || !consent || !/^\d+$/.test(String(cfg.counterId || ""))) return false;
    var origin = w.location && w.location.origin;
    return origin && origin !== "null" && Array.isArray(cfg.allowedOrigins) && cfg.allowedOrigins.indexOf(origin) !== -1;
  }
  function sendExternal(item) {
    if (!eligible()) return;
    if (!metrikaReady || typeof w.ym !== "function") { if (pendingExternal.length < 100) pendingExternal.push(item); return; }
    try { w.ym(Number(cfg.counterId), "reachGoal", cfg.goalName || "ff_event", { event_name: item.name,
      reel_id: item.reel_id, from_reel_id: item.from_reel_id, percent: item.percent,
      watched_seconds: item.watched_seconds, from_watched_seconds: item.from_watched_seconds,
      repeat: item.repeat, distinct_reels: item.distinct_reels, distinct_films: item.distinct_films, media_type: item.media_type, media_id: item.media_id, film_id: item.film_id, from_media_id: item.from_media_id, from_film_id: item.from_film_id, contact_code: item.contact_code }); } catch (_) {}
  }
  function loadMetrika() {
    if (!eligible() || metrikaLoading || metrikaReady) return; metrikaLoading = true;
    try {
      var safe = safePageAndReferrer(); if (!safe) { metrikaLoading = false; return; }
      var id = Number(cfg.counterId), ym = w.ym;
      if (typeof ym !== "function") { ym = function () { (ym.a = ym.a || []).push(arguments); }; ym.l = 1 * new Date(); w.ym = ym; }
      var options = Object.assign({ defer: true, sendTitle: false, clickmap: false, trackLinks: false, accurateTrackBounce: false, webvisor: false, trackHash: false }, cfg.metrikaOptions || {});
      options.defer = true; options.sendTitle = false; options.webvisor = false; options.clickmap = false; options.trackLinks = false;
      ym(id, "init", options);
      var s = d.createElement("script"); s.async = true; s.referrerPolicy = "origin"; s.src = "https://mc.yandex.ru/metrika/tag.js?id=" + encodeURIComponent(String(id));
      s.onload = function () {
        if (!eligible()) { pendingExternal = []; return; }
        metrikaReady = true;
        try { w.ym(id, "hit", safe.url, { referer: safe.referer }); } catch (_) {}
        var queued = pendingExternal; pendingExternal = []; queued.forEach(sendExternal);
      };
      s.onerror = function () { metrikaLoading = false; pendingExternal = []; };
      (d.head || d.documentElement).appendChild(s);
    } catch (_) { metrikaLoading = false; pendingExternal = []; }
  }
  function setConsent(granted) { consent = granted === true; if (!consent) pendingExternal = []; if (consent) loadMetrika(); return consent; }
  d.addEventListener("visibilitychange", function () { if (!visible()) { if (attempt) { attempt.lastMedia = null; attempt.lastWall = null; } } else setBaseline(); });
  w.addEventListener("pagehide", function () { flushSummary("pagehide"); });
  emit("session_start", { source: "page_load" });
  w.FFMetrics = { bind: bind, select: select, intent: intent, seek: seek, close: close, contact: contact, log: log, setConsent: setConsent };
})(window, document);
