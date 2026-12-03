import { httpsUrl, platforms } from './video.js';

const userAgent = navigator.userAgent;
const android = navigator.userAgentData?.platform === 'Android' || /Android/i.test(userAgent);
const ios = /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && navigator.maxTouchPoints > 1);
const androidIntent = android && /(?:Chrome|YaBrowser)\//i.test(userAgent);

function prepareYoutubeLink(link) {
  if ((!android && !ios) || link.hasAttribute('download')) return;
  const url = httpsUrl(link.href);
  if (!url || url.port || !/^(?:(?:www\.|m\.)?youtube\.com|youtu\.be)$/.test(url.hostname)) return;

  // Set the destination before the tap so the browser can open the app directly.
  link.target = '_self';
  if (androidIntent) {
    link.href = 'intent:' + url.href.slice('https:'.length) +
      '#Intent;action=android.intent.action.VIEW;scheme=https;package=com.google.android.youtube;S.browser_fallback_url=' +
      encodeURIComponent(url.href) + ';end';
  }
}

if (android || ios) document.querySelectorAll('a[href]').forEach(prepareYoutubeLink);

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const hero = document.querySelector('[data-hero-videos], [data-hero-mobile-videos]');
let syncHero;
if (hero) {
  const desktopPlaylist = JSON.parse(hero.dataset.heroVideos ?? '[]');
  const mobilePlaylist = JSON.parse(hero.dataset.heroMobileVideos ?? '[]');
  const mobile = matchMedia('(max-width: 680px)');
  const activePlaylist = () => mobile.matches && mobilePlaylist.length ? mobilePlaylist : desktopPlaylist;
  let playlist = activePlaylist();
  const data = navigator.connection;
  const video = document.createElement('video');
  const visual = hero.querySelector('.hero-visual');
  const toggle = hero.querySelector('.hero-toggle');
  const [playIcon, pauseIcon] = toggle.children;
  let clip = 0;
  let inView = false;
  let pausedByUser = false;
  video.defaultMuted = true;
  video.muted = true;
  video.playsInline = true;
  video.preload = 'metadata';
  video.addEventListener('playing', () => {
    video.classList.add('is-playing');
    playIcon.hidden = true;
    pauseIcon.hidden = false;
    toggle.setAttribute('aria-label', 'Приостановить фоновое видео');
  });
  video.addEventListener('pause', () => {
    playIcon.hidden = false;
    pauseIcon.hidden = true;
    toggle.setAttribute('aria-label', 'Включить фоновое видео');
  });
  function removeVideo() {
    if (!video.isConnected) return;
    video.pause();
    video.remove();
    video.removeAttribute('src');
    video.load();
    video.classList.remove('is-playing');
  }
  syncHero = () => {
    toggle.hidden = !playlist.length || motion.matches || Boolean(data?.saveData);
    if (toggle.hidden) {
      removeVideo();
      return;
    }
    if (!pausedByUser && inView && !document.hidden && !dialog.open) {
      if (!video.isConnected) {
        video.loop = playlist.length === 1;
        video.src = playlist[clip];
        visual.append(video);
      }
      video.play().catch(() => {});
    } else {
      video.pause();
    }
  };
  video.addEventListener('ended', () => {
    if (!video.isConnected || !playlist.length) return;
    clip = (clip + 1) % playlist.length;
    video.src = playlist[clip];
    syncHero();
  });
  toggle.addEventListener('click', () => {
    pausedByUser = !video.paused;
    syncHero();
  });
  new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    syncHero();
  }).observe(hero);
  mobile.addEventListener('change', () => {
    const next = activePlaylist();
    if (playlist === next) return;
    playlist = next;
    clip = 0;
    removeVideo();
    syncHero();
  });
  motion.addEventListener('change', syncHero);
  document.addEventListener('visibilitychange', syncHero);
}

function countUp(counter) {
  const finalValue = counter.textContent.trim();
  const match = /^(\d+)([+%]?)$/.exec(finalValue);
  if (!match || motion.matches) return;
  const [, digits, suffix] = match;
  const total = Number(digits);
  if (!Number.isSafeInteger(total) || total === 0) return;

  const duration = 2400;
  let started;
  let shown = 0;
  counter.textContent = '0' + suffix;
  counter.style.setProperty('--count-progress', '0%');
  function tick(now) {
    started ??= now;
    const progress = Math.min((now - started) / duration, 1);
    if (progress === 1 || motion.matches) {
      counter.textContent = finalValue;
      counter.style.removeProperty('--count-progress');
      return;
    }
    const eased = progress * progress * (3 - 2 * progress);
    const amount = total * eased;
    const value = Math.floor(amount);
    if (value !== shown) {
      shown = value;
      counter.textContent = value + suffix;
    }
    const colorProgress = Math.max(0, (amount - 1) / Math.max(1, total - 1));
    counter.style.setProperty('--count-progress', (colorProgress * 100) + '%');
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

const counters = document.querySelectorAll('.production-stats strong');
if (counters.length && !motion.matches) {
  const observer = new IntersectionObserver((entries, current) => {
    for (const { target, isIntersecting, intersectionRatio } of entries) {
      if (!isIntersecting || intersectionRatio < .5) continue;
      current.unobserve(target);
      countUp(target);
    }
  }, { threshold: .5 });
  for (const counter of counters) observer.observe(counter);
}

const projects = new Map(JSON.parse(document.querySelector('#player-data').textContent).map(p => [p.id, p]));
const dialog = document.querySelector('#player-dialog');
const title = document.querySelector('#player-title');
const options = document.querySelector('#player-sources');
const view = document.querySelector('#player-view');
const close = document.querySelector('#player-close');
const original = document.querySelector('#player-original');
const status = document.querySelector('#player-status');
const full = document.querySelector('#player-fullscreen');
const footer = document.querySelector('.player-footer');
const canExpand = Boolean(view.requestFullscreen || document.createElement('video').webkitEnterFullscreen);
const managedAndroidFullscreen = android && document.fullscreenEnabled && Boolean(view.requestFullscreen);
let project;
let opener;
let scrollPosition;
let fullscreenSession;
let fullscreenExit = -Infinity;

function fitDialog() {
  if (!dialog.open) return;
  const viewport = window.visualViewport;
  if (viewport) {
    const { width, height, offsetLeft, offsetTop } = viewport;
    dialog.style.setProperty('--viewport-width', width + 'px');
    dialog.style.setProperty('--viewport-height', height + 'px');
    dialog.style.setProperty('--viewport-left', offsetLeft + 'px');
    dialog.style.setProperty('--viewport-top', offsetTop + 'px');
    dialog.style.setProperty('--viewport-right', Math.max(0, innerWidth - width - offsetLeft) + 'px');
    dialog.style.setProperty('--viewport-bottom', Math.max(0, innerHeight - height - offsetTop) + 'px');
  }
  if (!fullscreenSession && scrollPosition && (scrollX !== scrollPosition.left || scrollY !== scrollPosition.top)) {
    window.scrollTo(scrollPosition);
  }
}

function updateFullscreen(active) {
  if (!dialog.open) return;
  if (active && !fullscreenSession) {
    const video = view.querySelector('video');
    fullscreenSession = { video, playing: Boolean(video && !video.paused && !video.ended) };
  } else if (!active && fullscreenSession) {
    const { video, playing } = fullscreenSession;
    fullscreenSession = undefined;
    fullscreenExit = performance.now();
    requestAnimationFrame(() => {
      fitDialog();
      if (playing && dialog.open && !document.hidden && !fullscreenSession && video.isConnected && video.paused && !video.ended) {
        video.play().catch(() => {});
      }
    });
  }
  fitDialog();
}

document.addEventListener('fullscreenchange', () => updateFullscreen(Boolean(view.contains(document.fullscreenElement))));
window.addEventListener('resize', fitDialog);
window.addEventListener('scroll', fitDialog, { passive: true });
window.addEventListener('orientationchange', fitDialog);
window.visualViewport?.addEventListener('resize', fitDialog);
window.visualViewport?.addEventListener('scroll', fitDialog);

function stopPlayback() {
  view.querySelector('video')?.pause();
  view.replaceChildren();
}

function chooseSource(index) {
  const source = project.sources[index];
  const localAi = project.category === 'ai' && source.platform === 'file';
  stopPlayback();
  for (const button of options.children) button.setAttribute('aria-pressed', String(Number(button.dataset.source) === index));
  view.style.setProperty('--video-ratio', project.ratio.replace(':', '/'));
  view.style.setProperty('--video-aspect', String(project.ratio.split(':').reduce((width, height) => Number(width) / Number(height))));
  view.classList.toggle('external', source.kind === 'frame');
  footer.hidden = localAi;
  const headerFullscreen = managedAndroidFullscreen && localAi;
  if (headerFullscreen) close.before(full);
  else footer.append(full);
  original.hidden = localAi;
  full.hidden = (localAi && !headerFullscreen) || !canExpand;
  original.target = '_blank';
  original.href = source.platform === 'file' ? './media/' + source.original : source.original;
  prepareYoutubeLink(original);
  status.textContent = source.kind === 'frame'
    ? 'Если плеер недоступен, ' + (project.sources.length > 1 ? 'смените источник или ' : '') + 'откройте оригинал.'
    : '';
  if (source.kind === 'frame') {
    const frame = document.createElement('iframe');
    frame.title = project.title + ' · ' + (source.label || platforms[source.platform]);
    frame.referrerPolicy = 'strict-origin-when-cross-origin';
    frame.allow = 'fullscreen; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    frame.src = source.src;
    view.append(frame);
    return;
  }
  const video = document.createElement('video');
  video.controls = true;
  video.playsInline = true;
  if (managedAndroidFullscreen) video.controlsList?.add('nofullscreen');
  video.addEventListener('webkitbeginfullscreen', () => updateFullscreen(true));
  video.addEventListener('webkitendfullscreen', () => updateFullscreen(false));
  for (const event of ['play', 'pause']) video.addEventListener(event, () => {
    if (fullscreenSession?.video === video && (view.contains(document.fullscreenElement) || video.webkitDisplayingFullscreen)) {
      fullscreenSession.playing = !video.paused;
    }
  });
  video.preload = 'metadata';
  if (project.preview) video.poster = './media/' + project.preview;
  video.addEventListener('error', () => {
    if (!video.isConnected) return;
    footer.hidden = false;
    status.textContent = localAi ? 'Видео не загрузилось.' : 'Видео не загрузилось. Попробуйте другой источник или откройте оригинал.';
  });
  video.src = source.platform === 'file' ? './media/' + source.src : source.src;
  view.append(video);
  if (managedAndroidFullscreen) {
    const exit = close.cloneNode(true);
    exit.removeAttribute('id');
    exit.removeAttribute('autofocus');
    exit.classList.add('fullscreen-exit');
    exit.setAttribute('aria-label', 'Выйти из полноэкранного режима');
    exit.addEventListener('click', () => document.exitFullscreen().catch(() => {}));
    view.append(exit);
  }
}

document.addEventListener('click', event => {
  const trigger = event.target.closest('[data-play]');
  if (!trigger || !projects.has(trigger.dataset.play)) return;
  project = projects.get(trigger.dataset.play);
  opener = trigger;
  title.textContent = project.title;
  const names = project.sources.length > 1 ? project.sources.map(source => source.label || platforms[source.platform]) : [];
  options.hidden = !names.length;
  options.replaceChildren(...names.map((name, index) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.source = index;
    button.textContent = names.filter(label => label === name).length > 1 ? name + ' · ' + (index + 1) : name;
    return button;
  }));
  scrollPosition = { left: scrollX, top: scrollY, behavior: 'instant' };
  fullscreenExit = -Infinity;
  dialog.showModal();
  fitDialog();
  syncHero?.();
  chooseSource(0);
});

options.addEventListener('click', event => {
  const trigger = event.target.closest('[data-source]');
  if (trigger && trigger.getAttribute('aria-pressed') !== 'true') chooseSource(Number(trigger.dataset.source));
});
close.addEventListener('click', () => dialog.close());
dialog.addEventListener('click', event => {
  if (event.target === dialog && !fullscreenSession && performance.now() - fullscreenExit > 300) dialog.close();
});
dialog.addEventListener('cancel', event => {
  if (view.contains(document.fullscreenElement) || fullscreenSession || performance.now() - fullscreenExit < 300) {
    event.preventDefault();
    if (view.contains(document.fullscreenElement)) document.exitFullscreen().catch(() => {});
  }
});
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && view.contains(document.fullscreenElement)) {
    event.preventDefault();
    document.exitFullscreen().catch(() => {});
  }
});
dialog.addEventListener('close', () => {
  if (view.contains(document.fullscreenElement)) document.exitFullscreen().catch(() => {});
  fullscreenSession = undefined;
  stopPlayback();
  opener?.focus({ preventScroll: true });
  if (scrollPosition) window.scrollTo(scrollPosition);
  scrollPosition = undefined;
  syncHero?.();
});
full.addEventListener('click', async () => {
  try {
    if (document.fullscreenElement === view) await document.exitFullscreen();
    else if (view.requestFullscreen) await view.requestFullscreen();
    else view.querySelector('video')?.webkitEnterFullscreen();
  } catch {
    status.textContent = 'Полноэкранный режим доступен в самом плеере или на площадке.';
  }
});
