/* Editorial pictures only. No inputs, player events, gesture listeners or perpetual frame loop. */
(() => {
  'use strict';
  const frames = Array.from(document.querySelectorAll('.case-art[data-strip]'));
  if (!frames.length) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || !Element.prototype.animate || !window.IntersectionObserver;
  const clock = () => performance.now();
  const duration = 940;
  let nextOpening = 0, away = false;

  function strip(frame, index) {
    const poster = frame.querySelector('img');
    const base = poster.dataset.case;
    const length = Number(frame.dataset.strip);
    const interval = [4780, 4950, 5110][index];
    let remaining = [2680, 4290, 5900][index];
    let active = false, inView = false, current = null, next = null, pending = false;
    let timer = 0, due = 0, failures = 0, animations = [], startedAt = 0;
    const running = () => active && !still() && length > 1;
    const src = i => i ? base.replace(/\.webp$/, '-' + String(i).padStart(2,'0') + '.webp') : base;
    function wait(ms) {
      remaining = ms;
      if (!running() || !next || animations.length) return;
      clearTimeout(timer);
      due = clock()+ms;
      timer = setTimeout(advance, ms);
    }
    function finish() {
      if (!next || !animations.length) return;
      const done = animations;
      animations = [];
      current.remove();
      current = next;
      next = null;
      done.forEach(a => a.cancel());
      current.removeAttribute('style');
      frame.dataset.frame = current.dataset.frame;
      remaining = Math.max(1300, interval - (clock()-startedAt));
      if (running()) prepare((+current.dataset.frame+1)%length);
    }
    function advance() {
      timer = 0;
      if (!running() || !current || !next || animations.length) return;
      const t = clock();
      // Keep neighbouring cuts apart, including after a slow decode or a return to the tab.
      if (t < nextOpening) { wait(nextOpening-t+8); return; }
      nextOpening = t + duration+120;
      startedAt = t;
      frame.append(next);
      const opts = {duration,fill:'both',easing:'cubic-bezier(.58,.035,.23,1)'};
      next.style.maskImage = 'linear-gradient(to right,transparent,#000 12%)';
      next.style.maskSize = '116% 100%';
      try {
        animations.push(current.animate([{transform:'none'},{transform:'none',offset:.17},{transform:'translateX(-22%) scale(1.035)'}],opts));
        animations.push(next.animate([
          {transform:'translateX(100%)',maskPosition:'0% 0%'},
          {transform:'translateX(0%)',maskPosition:'100% 0%'}
        ],opts));
        Promise.all(animations.map(a=>a.finished)).then(finish,finish);
      } catch {
        if (!animations.length) animations = [{cancel(){}}];
        finish();
      }
    }
    async function prepare(i) {
      if (pending || next || (current && !running()) || failures >= length) return;
      if (current && +current.dataset.frame === i) { failures = length; return; }
      pending = true;
      const pic = new Image(1152,648);
      pic.decoding = 'async';
      pic.alt = '';
      pic.draggable = false;
      pic.dataset.frame = i;
      try {
        pic.src = src(i);
        await pic.decode();
        if (!pic.naturalWidth) throw Error();
      } catch {
        pending = false;
        failures++;
        if (active && failures < length) prepare((i+1)%length);
        return;
      }
      pending = false;
      failures = 0;
      if (!current) {
        current = pic;
        poster.replaceWith(pic);
        frame.dataset.frame = i;
        if (running()) prepare((i+1)%length);
      } else {
        next = pic;
        if (running()) wait(remaining);
      }
    }
    function refresh() {
      active = inView && !document.hidden && !away && !document.querySelector('dialog[open]');
      if (!running()) {
        if (timer) { clearTimeout(timer); timer=0; remaining=Math.max(350,due-clock()); }
        if (animations.length) {
          if (still()) finish();
          else animations.forEach(a => a.pause());
        }
        if (active && !current) prepare(0);
        return;
      }
      if (!current) prepare(0);
      else if (animations.length) {
        if (animations[0].playState === 'paused') {
          startedAt = clock() - (animations[0].currentTime||0);
          nextOpening = Math.max(nextOpening,startedAt+duration+120);
          animations.forEach(a => a.play());
        }
      } else if (!next) prepare((+current.dataset.frame+1)%length);
      else if (!timer) wait(remaining);
    }
    if (window.IntersectionObserver) {
      const observer = new IntersectionObserver(([entry]) => {
        inView = entry.isIntersecting && entry.intersectionRatio>0;
        refresh();
      },{threshold:[0,.001]});
      observer.observe(frame);
    } else { inView=true; refresh(); }
    return refresh;
  }
  const controllers = frames.map(strip);
  const refresh = () => controllers.forEach(update => update());
  for (const dialog of document.querySelectorAll('dialog')) {
    new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',()=>{away=true;refresh()});
  window.addEventListener('pageshow',()=>{away=false;refresh()});
  reduced.addEventListener?.('change',refresh);
})();
