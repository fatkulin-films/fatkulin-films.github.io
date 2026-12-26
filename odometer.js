(() => {
  'use strict';
  const group = document.querySelector('#experience');
  if (!group || !window.IntersectionObserver || !Element.prototype.animate || !window.matchMedia) return;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  if (reduced.matches) return;
  const strips = [], effects = [];
  let entered = false, complete = false, observer;
  const finish = () => {
    if (complete) return;
    complete = true;
    observer?.disconnect();
    document.removeEventListener('scrollend', passed);
    window.removeEventListener('scroll', passed);
    document.removeEventListener('visibilitychange', hidden);
    window.removeEventListener('pagehide', finish);
    reduced.removeEventListener?.('change', finish);
    effects.forEach(a => a.cancel());
    group.querySelectorAll('.rolling').forEach(el => el.remove());
    group.dataset.phase = 'done';
  };
  function passed() { if (group.getBoundingClientRect().bottom <= 0) finish(); }
  function hidden() { if (document.hidden && entered) finish(); }
  function spin() {
    entered = true;
    group.dataset.phase = 'rolling';
    try {
      for (const {node, length, ms, delay} of strips) {
        const plus = !length;
        const frames = plus ? [{opacity:0},{opacity:1}] :
          [{transform:'translateY(0)'},{transform:'translateY(' + (100/length-100) + '%)'}];
        const animation = node.animate(frames, {
          duration:ms, delay, easing:plus ? 'ease-out' : 'cubic-bezier(.27,.055,.16,1)', fill:'both'
        });
        effects.push(animation);
      }
      Promise.all(effects.map(a => a.finished)).then(finish, finish);
    } catch { finish(); }
  }
  function span(name, parent) {
    const cell = document.createElement('span');
    cell.className = name;
    parent.append(cell);
    return cell;
  }
  try {
    const timing = [[1120],[1060,1160,1290],[630],[510]];
    group.querySelectorAll('dt').forEach((term, i) => {
      const layer = span('rolling', term);
      layer.setAttribute('aria-hidden','true');
      term.prepend(layer);
      Array.from(term.querySelector('.reading').textContent).forEach((ch,j) => {
        if (ch === '+') {
          strips.push({node:span('plus',layer), ms:235, delay:i*95+timing[i].at(-1)-215});
          return;
        }
        const wheel = span('wheel',span('slot',layer));
        const count = (Number(ch)||10)+1;
        for (let d=0; d<count; d++) {
          const digit = span('',wheel);
          digit.textContent = i===1 && j<2 && !d ? '\u00a0' : String(d%10);
        }
        strips.push({node:wheel, length:count, ms:timing[i][j], delay:i*95+(i===1?(2-j)*45:0)});
      });
    });
    observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (complete) return;
        if (entry.boundingClientRect.bottom <= 0 || (entered && !entry.isIntersecting)) return finish();
        if (!entered && entry.intersectionRatio >= .379) {
          if (document.hidden) return finish();
          spin();
        }
      }
    }, {threshold:[0,.38]});
    group.dataset.phase = 'ready';
    observer.observe(group);
    // An instant jump can skip every threshold between two observer samples.
    if ('onscrollend' in document) document.addEventListener('scrollend',passed);
    else window.addEventListener('scroll',passed,{passive:true});
    document.addEventListener('visibilitychange',hidden);
    window.addEventListener('pagehide',finish);
    reduced.addEventListener?.('change',finish);
  } catch { finish(); }
})();
