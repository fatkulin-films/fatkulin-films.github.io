/* Three independent decorative orbits. A new picture boards at the far side. */
(() => {
  'use strict';
  const stages = [...document.querySelectorAll('.case-art[data-strip]')];
  if (!stages.length) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const still = () => reduced.matches || !Element.prototype.animate || !window.IntersectionObserver;
  const turn = 2 * Math.PI;
  const eye = 925;
  let away = false;

  // One third of a closed path. Perspective changes the plane size, while yaw
  // turns the trailing faces towards the viewer. Keep the 16:9 image intact.
  function pose(slot, t) {
    const progress = t - .93 * Math.sin(turn * t) / turn;
    const theta = (slot - progress) * turn / 3;
    const c = Math.cos(theta), s = Math.sin(theta);
    const depth = (1 + c) / 2;
    const scale = .615 + .385 * Math.pow(depth, 3.15);
    const x = .288 * s * (1 - .204 * c + .432 * c * c);
    const y = -.074 + .15 * c;
    const z = eye * (1 - 1 / scale);
    const pct = n => (n * 100 / .66 - 50).toFixed(4) + '%';
    const transform = `translate3d(${pct(x)},${pct(y)},0) perspective(${eye}px) translateZ(${z.toFixed(3)}px) rotateZ(${(s*3.1).toFixed(3)}deg) rotateY(${(s*34).toFixed(3)}deg)`;
    return {transform, shade:.225 * (1 - Math.pow(depth, 2))};
  }
  const paths = [-1,0,1].map(slot => {
    const states = Array.from({length:73}, (_,i) => pose(slot,i/72));
    return {
      move: states.map(p => ({transform:p.transform})),
      light: states.map(p => ({opacity:p.shade}))
    };
  });

  function orbit(stage, index) {
    const pattern = stage.querySelector('img[data-case]').dataset.case;
    const count = +stage.dataset.strip;
    const duration = [6070, 6640, 7180][index] || 6300;
    let delay = [0, 1340, 2670][index] || 0;
    let visible = false, active = false, loading = false, broken = false;
    let tiles = [], flights = [], queued = null, ticket = 0;
    const failed = new Set();
    function url(n) {
      return n ? pattern.replace(/\.webp$/, '-' + String(n).padStart(2,'0') + '.webp') : pattern;
    }
    async function picture(start, step, used) {
      for (let k=0; k<count; k++) {
        const n = (start + k * step + count) % count;
        if (used.has(n) || failed.has(n)) continue;
        const img = new Image(1152,648);
        img.alt = '';
        img.draggable = false;
        img.decoding = 'async';
        img.dataset.frame = n;
        try {
          img.src = url(n);
          await img.decode();
          if (img.naturalWidth) return img;
        } catch { /* Leave the present planes intact and skip a missing still. */ }
        failed.add(n);
      }
      return null;
    }
    function make(img) {
      const plane = document.createElement('span'), shade = document.createElement('span');
      plane.className = 'orbit-tile';
      shade.className = 'orbit-shade';
      plane.append(img,shade);
      return {plane,shade,img};
    }
    function place() {
      tiles.forEach(({plane,shade},i) => {
        plane.style.transform = paths[i].move[0].transform;
        shade.style.opacity = paths[i].light[0].opacity;
        plane.style.zIndex = i === 1 ? '3' : '1';
      });
      stage.dataset.frame = tiles[1].img.dataset.frame;
    }
    function settle(advance) {
      ++ticket;
      const prev = flights;
      flights = [];
      if (advance) {
        const rear = tiles.shift();
        rear.img.remove();
        rear.img = queued;
        queued = null;
        tiles.push(rear);
      } else if (queued) queued.remove();
      place();
      for (const fx of prev) fx.cancel();
    }
    function rotate() {
      if (!active || still() || flights.length || !queued || broken) return;
      const serial = ++ticket;
      const opts = {duration,delay,fill:'both',easing:'linear'};
      const [rear,front,right] = tiles;
      rear.plane.insertBefore(queued,rear.shade);
      function animate(node, keys) { flights.push(node.animate(keys,opts)); }
      try {
        for (let i=0; i<3; i++) {
          animate(tiles[i].plane,paths[i].move);
          animate(tiles[i].shade,paths[i].light);
        }
        // The two near planes pass at equal depth, clear of each other's edges.
        animate(front.plane,[{zIndex:3,offset:0},{zIndex:3,offset:.4999},{zIndex:2,offset:.5},{zIndex:2,offset:1}]);
        animate(right.plane,[{zIndex:2,offset:0},{zIndex:2,offset:.4999},{zIndex:3,offset:.5},{zIndex:3,offset:1}]);
        animate(queued,[{opacity:0,offset:0},{opacity:0,offset:.438},{opacity:1,offset:.562},{opacity:1,offset:1}]);
        delay = 0;
        Promise.all(flights.map(a=>a.finished)).then(() => {
          if (serial !== ticket) return;
          settle(true);
          refresh();
        }, () => {});
      } catch {
        broken = true;
        settle(false);
      }
    }
    async function prepare() {
      if (loading || !active || flights.length || broken) return;
      loading = true;
      if (!tiles.length) {
        const set = await Promise.all([picture(count-1,-1,new Set([0,1])),picture(0,1,new Set()),picture(1,1,new Set([0]))]);
        const used = new Set();
        for (const i of [1,2,0]) {
          if (set[i] && used.has(+set[i].dataset.frame)) set[i] = await picture(i===0?count-1:1,i===0?-1:1,used);
          if (set[i]) used.add(+set[i].dataset.frame);
        }
        if (used.size<3) {
          const fallback = set.find(Boolean);
          if (fallback) stage.replaceChildren(fallback);
          broken = true;
          return;
        }
        tiles = set.map(make);
        stage.classList.add('orbit');
        place();
        stage.replaceChildren(...tiles.map(t=>t.plane));
      }
      if (!queued && active && !still()) {
        const used = new Set(tiles.map(t=>+t.img.dataset.frame));
        queued = await picture(+tiles[2].img.dataset.frame+1, 1, used);
        if (!queued) broken = true;
      }
      loading = false;
      rotate();
    }
    function refresh() {
      active = visible && !document.hidden && !away && !document.querySelector('dialog[open]');
      if (still() && flights.length) settle((flights[0].effect.getComputedTiming().progress || 0) >= .5);
      if (!active || still()) {
        for (const a of flights) if (a.playState==='running') a.pause();
        if (active && !tiles.length) prepare();
      } else if (flights.length) {
        for (const a of flights) if (a.playState==='paused') a.play();
      } else {
        prepare();
      }
    }
    if (window.IntersectionObserver) {
      const observer = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting && entry.intersectionRatio>0;
        refresh();
      },{threshold:[0,.001]});
      observer.observe(stage);
    } else { visible = true; refresh(); }
    return refresh;
  }
  const controllers = stages.map(orbit);
  const refresh = () => controllers.forEach(update => update());
  for (const dialog of document.querySelectorAll('dialog')) {
    new MutationObserver(refresh).observe(dialog,{attributes:true,attributeFilter:['open']});
  }
  document.addEventListener('visibilitychange',refresh);
  window.addEventListener('pagehide',()=>{away=true;refresh()});
  window.addEventListener('pageshow',()=>{away=false;refresh()});
  reduced.addEventListener?.('change',refresh);
})();
