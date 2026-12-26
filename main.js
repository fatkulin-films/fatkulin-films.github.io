(()=>{
'use strict';
const $=s=>document.querySelector(s),all=s=>[...document.querySelectorAll(s)],by=id=>document.getElementById(id);
const R=window.REELS,n=R.length,pad=k=>String(k).padStart(2,'0'),clock=t=>Math.floor(t/60)+':'+pad(Math.floor(t%60)),length=t=>clock(Math.round(t));
const modal=by('viewer'),shelf=by('catalog'),arc=by('arc'),v=by('player'),slider=by('seek'),retry=by('retry'),frame=$('.frame'),box=$('.playerbox');
const fullscreenStage=document.createElement('div');fullscreenStage.className='ff-fullscreen-stage';while(box.firstChild)fullscreenStage.append(box.firstChild);box.append(fullscreenStage);
const reduced=matchMedia('(prefers-reduced-motion: reduce)'),small=matchMedia('(max-width:940px)'),ico=id=>`<svg class="icon" aria-hidden="true"><use href="#i-${id}"/></svg>`;
const ids=R.map(r=>r.id),index=x=>((x%n)+n)%n,esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function metric(k,...a){try{return window.FFMetrics?.[k]?.(...a)}catch{}}
metric('bind',v);
let focus=0,which=-1,kind='',source='',secs=0,gen=0,muted=false,returnTo=null,origin=null,waitTimer,toastTimer,swallow=false;
let presentation=null,controlTimer=0;
const fullscreenActive=()=>!!presentation;

function info(t,ms=2400){clearTimeout(toastTimer);by('toast').toggleAttribute('data-copy',/^(https?|file):/.test(t));by('toast').textContent=t;if(t)toastTimer=setTimeout(()=>by('toast').textContent='',ms)}
all('[data-link]').forEach(a=>{a.href=a.dataset.link;a.addEventListener('click',e=>{if(e.isTrusted)metric('contact',a.dataset.contact)})});
function thumb(r){return `<img alt="" draggable="false" src="${esc(r.poster)}" width="360" height="640">`}
function tile(r){
 const name=esc(r.title),desc=r.description?'<span class="synopsis">'+esc(r.description)+'</span>':''
 return '<button type="button" class="shelf-tile" data-id="'+esc(r.id)+'" aria-label="Смотреть '+name+' · '+length(r.duration)+'">'+thumb(r)+'<span class="shelf-name">'+name+'</span>'+desc+'</button>'
}
function button(id,icon,label){let el=by(id);if(el.dataset.icon!==icon){el.innerHTML=ico(icon);el.dataset.icon=icon}el.setAttribute('aria-label',label);el.title=label}
function sync(){
 const paused=v.paused||v.ended;button('play',paused?'play':'pause',paused?'Воспроизвести':'Пауза');
 button('audio',v.muted?'mute':'sound',v.muted?'Включить звук':'Выключить звук');
 by('screen').setAttribute('aria-label',paused?'Воспроизвести':'Пауза');
 const full=fullscreenActive();button('full',full?'shrink':'full',full?'Обычный размер':'Во весь экран');
 const dur=Number.isFinite(v.duration)&&v.duration>0?v.duration:secs;
 const time=v.currentTime||0;
 by('now').textContent=clock(time);by('duration').textContent=dur?length(dur):'–:––';
 slider.max=dur||1;slider.value=time;slider.setAttribute('aria-valuetext',clock(time)+' из '+length(dur||0));slider.style.setProperty('--fill',100*time/(dur||1)+'%');
}
function wait(loading){
 clearTimeout(waitTimer);by('waiting').hidden=true;
 if(loading)waitTimer=setTimeout(()=>{if(modal.open&&!v.paused&&!v.error&&retry.hidden)by('waiting').hidden=false},550)
}
function fallback(error){
 wait(false);retry.hidden=false;retry.textContent=error?'Повторить загрузку':'▶  Запустить';retry.dataset.error=error?'yes':'no';
 if(error)info('Видео недоступно. Проверьте соединение и повторите.',4200);
 sync()
}
function run(reload=false){
 if(closing)return;
 const token=++gen;if(document.activeElement===retry)by('play').focus({preventScroll:true});retry.hidden=true;v.muted=muted;
 if(reload||v.error||!v.getAttribute('src')){v.src=source;v.load()}
 metric('intent');
 wait(true);
 const task=v.play();if(task)task.catch(err=>{if(token!==gen||!modal.open||err.name==='AbortError')return;fallback(!!v.error||err.name==='NotSupportedError')});
 sync()
}
function pause(){gen++;v.pause();wait(false);sync()}
function toggle(){if(!modal.open||closing)return;if(v.paused||v.ended)run(!!v.error);else pause()}
by('play').onclick=toggle;by('screen').onclick=()=>{if(!swallow)toggle()};retry.onclick=()=>run(retry.dataset.error==='yes');
by('audio').onclick=()=>{muted=!muted;v.muted=muted;sync()};
slider.addEventListener('input',()=>{
 metric('seek');
 if(!v.getAttribute('src')){v.preload='metadata';v.src=source}
 try{v.currentTime=+slider.value}catch{}sync()
});
['play','pause','timeupdate','durationchange','volumechange','loadedmetadata','seeked','ended'].forEach(ev=>v.addEventListener(ev,sync));
['play','pause','ended'].forEach(ev=>v.addEventListener(ev,()=>{if(fullscreenActive())wakeFullscreenControls()}));
v.onwaiting=()=>wait(true);v.onplaying=()=>{if(document.hidden||!modal.open){pause();return}wait(false);retry.hidden=true;revealVideo();sync()};
v.onerror=()=>{if(modal.open&&source&&v.getAttribute('src')&&v.error)fallback(true)};

const html=document.documentElement,gallery=$('.gallery'),auto=by('auto'),ambient=$('.ambient'),world=$('.world'),works=all('[data-video]'),F=window.FILMS,nav=by('nav'),still=by('still');
const glassOK=matchMedia('(prefers-reduced-transparency: reduce)'),precise=matchMedia('(hover:hover) and (pointer:fine)');
const tokens={open:590,close:435,delay:660,drift:8900,preview:185,glide:465,ease:'cubic-bezier(.2,.8,.16,1)'};
let speed=0,holdPointer=false,flights=[],closing=false,flightId=0,sourceEl=null,selectedStart=-1,fromGrid=false,lastGrid=0,initialY=0,section='',low=false;
html.dataset.motion='A';html.dataset.ambient='F3'
function surface(){
 low=!!((navigator.deviceMemory&&navigator.deviceMemory<=2)||navigator.connection?.saveData);
 html.dataset.glass=(low||glassOK.matches||!(CSS.supports('backdrop-filter','blur(1px)')||CSS.supports('-webkit-backdrop-filter','blur(1px)')))?'G0':'G1';
 html.classList.toggle('low',low)
}
surface();glassOK.addEventListener('change',surface);
document.addEventListener('pointermove',ev=>{
 if(ev.pointerType!=='mouse'||modal.open&&closing)return;
 if(holdPointer&&!modal.open){holdPointer=false;let r=ev.target.closest('.reel,.cover');if(r)offer(r)}
 const el=ev.target.closest('.material');if(!el||reduced.matches||html.dataset.glass==='G0')return;
 let r=el.getBoundingClientRect();el.style.setProperty('--glint',Math.round((ev.clientX-r.left)*100/r.width)+'%')
},{passive:true})

const plate=new Map(),edges=new Map();
let width=0,step=0,position=0,room=0,thin=false,land=false,ready=false,hover=false,keyhold=false,drag=null,stopped=false,inView=true,last=0,
 raf=0,timer=0,resumeAt=0,tween=null;
const clamp=(x,a,b)=>Math.max(a,Math.min(x,b)),tNow=()=>performance.now()
function makeReel(i,ghost=false){
 let el=document.createElement('button'),r=R[i];el.type='button';el.className='reel';el.dataset.id=r.id;
 el.setAttribute('aria-label','Смотреть '+r.title+' · '+r.category+' · '+length(r.duration));
 el.innerHTML=`<span class="imageplane">${thumb(r)}<span class="hoverplay material">${ico('play')}</span></span><span class="caption"><span>${esc(r.title)}</span><time>${length(r.duration)}</time><span class="genre">${esc(r.category||'Рилс')}</span></span>`;
 if(!ghost)el.id='card-'+r.id;
 if(ghost){el.setAttribute('aria-hidden','true');el.tabIndex=-1;el.dataset.edge='1'}
 el.hidden=true;el.querySelector('img').onerror=()=>{el.classList.add('missing')};arc.append(el);return el
}
function display(el,d,i,ghost){
 const u=Math.abs(d),x=d*step*(1-Math.min(2.6,u)*.019),z=thin?1-.12*Math.min(u,1.9):1-.054*u-.009*u*u;
 const angle=(thin?10.7:5.7)*d,alpha=clamp((3.01-u)/.48,0,1);
 if(Math.abs(x)>room/2+width*.62||u>=3||(!n)){if(!el.hidden){el.hidden=true;el.classList.remove("center");el.setAttribute("aria-current","false")}return}
 if(el.hidden)el.hidden=false;
 const mid=!ghost&&i===focus;
 el.style.transform=`translate3d(calc(-50% + ${x.toFixed(2)}px),calc(-50% - ${land?14:thin?28:31}px),0) perspective(1350px) rotateY(${(-angle).toFixed(2)}deg) scale(${z.toFixed(5)})`;
 el.style.opacity=alpha<1?String(alpha):'';let active=mid?'true':'false';
 if(el.getAttribute('aria-current')!==active){el.classList.toggle('center',mid);el.setAttribute('aria-current',active)}
 if(!ghost)el.tabIndex=Math.abs(x)<room/2-9?0:-1;
}
function paint(){
 if(!n)return;
 let prev=focus;focus=index(Math.round(position));
 
 const seen=new Set(),extra=new Set(),lim=thin?2:3;
 for(let k=Math.floor(position)-lim;k<=Math.ceil(position)+lim;k++){
  let d=k-position,i=index(k),u=Math.abs(d);
  if(u>=3||u>lim+.001||Math.abs(d*step)>room/2+width*.79)continue;
  if(n<5&&u>n/2+.001)continue;
  let ghost=k!==i+n*Math.round((position-i)/n)
  if(ghost&&n<5)continue;
  const map=ghost?edges:plate;let el=map.get(i);if(!el){el=makeReel(i,ghost);map.set(i,el)}
  display(el,d,i,ghost);(ghost?extra:seen).add(i)
 }
 for(let [i,e] of plate)if(!seen.has(i)&&!e.hidden){e.hidden=true;e.classList.remove('center');e.setAttribute('aria-current','false')}
 for(let [i,e] of edges)if(!extra.has(i))e.hidden=true
 ready=true
}
function size(){
 room=arc.clientWidth;const h=arc.clientHeight;land=innerHeight<=570&&innerWidth>innerHeight;thin=!land&&(innerWidth<=900||innerWidth/innerHeight<.96);
 let mx=thin?(room<600?.731:.49):room>=1600?.202:.197;
 width=Math.max(68,Math.min(room*mx,(h-(land?42:thin?72:80))*.5625,thin?440:605))
 step=thin?width*1.065:Math.min(room*.205,width*(room/width>5.55?1.18:1.04));
 arc.style.setProperty('--cw',width+'px');
 paint()
}
// The playhead is independent of the selected media id. Velocities are fractions of one step per drift interval.
function canRun(){return n>1&&inView&&!document.hidden&&!drag&&!shelf.open&&!closing&&!reduced.matches&&!document.fullscreenElement&&!box.classList.contains('theatre')&&(!modal.open||kind==='reel'&&!low)}
function rate(t){return stopped?0:modal.open?.40:hover||keyhold||t<resumeAt?0:1}
function resume(ms=tokens.delay){resumeAt=tNow()+ms;wake()}
function wake(){
 cancelAnimationFrame(raf);clearTimeout(timer);last=0;
 if(!canRun()){speed=0;return}
 if(stopped&&!tween){speed=0;return}
 const t=tNow();
 if(tween||speed||rate(t))raf=requestAnimationFrame(tick);
 else if(t<resumeAt&&!hover&&!keyhold)timer=setTimeout(wake,resumeAt-t+5)
}
function tick(t){
 if(!canRun()){speed=0;return}
 const dt=last?clamp(t-last,0,66):0;last=t;
 if(tween){
   const f=tween,u=Math.min(1,(f.time+=dt)/f.ms);speed=0;position=f.from+(f.to-f.from)*(1-(1-u)**3)
   if(u===1){tween=null;resumeAt=t+tokens.delay}
 }else{
   const target=rate(t);
   speed+=(target-speed)*(1-Math.exp(-dt/(target===0?36:target===.4?165:225)));
   if(Math.abs(speed-target)<.002)speed=target;
   if(!speed&&!target){wake();return}
   position+=dt*speed/tokens.drift
 }
 paint();raf=requestAnimationFrame(tick)
}

function moveBy(d,ms=345){
 if(!n)return;stopPreview(true)
 let to=(tween?.manual?tween.to:Math.round(position))+d;
 glide(to,ms)
}
function glide(to,ms){
 if(reduced.matches||Math.abs(to-position)<.002||!inView){position=to;tween=null;paint()}
 else tween={manual:true,from:position,to,ms,time:0};
 resume()
}
function reflect(){
 auto.disabled=reduced.matches||n<2;button('auto',stopped||reduced.matches?'play':'pause',reduced.matches?'Движение отключено в системе':stopped?'Продолжить движение':'Остановить карусель');auto.setAttribute('aria-pressed',String(stopped));auto.title=auto.getAttribute('aria-label')
}
auto.onclick=()=>{stopped=!stopped;reflect();if(!stopped){resume(90)}else wake()};
by('left').onclick=()=>moveBy(-1);by('right').onclick=()=>moveBy(1);
gallery.addEventListener('pointerenter',e=>{if(!modal.open&&e.pointerType==='mouse'&&precise.matches){hover=true;wake()}})
gallery.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse'){hover=false;resume()}})
gallery.addEventListener('focusin',e=>{keyhold=e.target.matches(':focus-visible');wake()})
gallery.addEventListener('focusout',()=>{keyhold=false;resume()})
gallery.addEventListener('keydown',()=>{keyhold=true;wake()})
function resetDrag(){drag=null;arc.classList.remove('dragging')}
arc.addEventListener('pointerdown',e=>{
 if(!e.isPrimary||e.button!==0||n<2)return;
 swallow=false;stopPreview(true);tween=null;
 speed=0;drag={x:e.clientX,y:e.clientY,last:e.clientX,at:tNow(),v:0,pos:position,id:e.pointerId,el:e.target.closest('.reel')||arc}
 wake()
})
arc.addEventListener('pointermove',e=>{
 let g=drag;if(!g||g.id!==e.pointerId)return;let dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.active&&Math.abs(dy)>7&&Math.abs(dy)>Math.abs(dx)){resetDrag();resume();return}
 if(!g.active&&Math.abs(dx)>7&&Math.abs(dx)>Math.abs(dy)*1.12){g.active=true;g.el.setPointerCapture?.(g.id);swallow=true;arc.classList.add('dragging')}
 if(!g.active)return;
 const t=tNow();g.v=g.v*.42+.58*(e.clientX-g.last)/Math.max(8,t-g.at);g.last=e.clientX;g.at=t;
 position=g.pos-dx/step;paint()
})
function release(e){
 let g=drag;if(!g||e.pointerId!==g.id)return;resetDrag();
 if(g.active){
  let vel=tNow()-g.at>95?0:clamp(-g.v*118/step,-1.12,1.12),dist=position-g.pos
  let to=Math.round(position+vel)
  if(Math.abs(dist)>.19&&Math.abs(to-g.pos)<.5)to=Math.round(g.pos)+Math.sign(dist);
  glide(to,tokens.glide);setTimeout(()=>swallow=false,120)
 }else resume()
}
for(let t of ['pointerup','pointercancel'])window.addEventListener(t,release)
arc.onclick=e=>{let b=e.target.closest('.reel');if(!b||swallow)return;openReel(ids.indexOf(b.dataset.id),b)}
if(!n){arc.innerHTML='<p class="empty">Скоро здесь появятся новые рилсы.</p>';$('.controls').hidden=true}
if(n<2)for(let e of [auto,by('left'),by('right')])e.hidden=true
// One detached silent decoder. An old request can never replace a new poster.
const previewPool=document.createElement('video');let frameTicket=0;
let hoverTimer,fadeTimer,previewToken=0,hoverEl=null,cardVideo=null,previewObs;
function discardVideo(){
 if(!cardVideo)return;cardVideo.onerror=cardVideo.onplaying=null;
 if(frameTicket)cardVideo.cancelVideoFrameCallback?.(frameTicket);frameTicket=0;
 cardVideo.pause();cardVideo.removeAttribute('src');cardVideo.load();cardVideo.remove();cardVideo=null
}
function stopPreview(immediate=false){
 clearTimeout(hoverTimer);clearTimeout(fadeTimer);++previewToken;previewObs?.disconnect();previewObs=null;hoverEl?.classList.remove('is-playing');hoverEl=null;
 if(cardVideo){cardVideo.pause();cardVideo.classList.remove('ready');if(immediate||reduced.matches)discardVideo();else fadeTimer=setTimeout(discardVideo,220)}
}
function offer(el){
 if(!window.IntersectionObserver||holdPointer||hoverEl===el||reduced.matches||!precise.matches||document.hidden||shelf.open||modal.open||drag||navigator.connection?.saveData)return;
 const id=el.dataset.id||el.dataset.video,entry=el.dataset.preview?{preview:el.dataset.preview}:R.find(r=>r.id===id)||F.find(r=>r.id===id);
 if(!entry?.preview)return;stopPreview(true);hoverEl=el;const token=previewToken;
 hoverTimer=setTimeout(()=>{
  let r=el.getBoundingClientRect();
  if(token!==previewToken||r.bottom<0||r.top>innerHeight||!el.matches(':hover')||el.hidden||document.hidden||modal.open||shelf.open)return;
  let video=cardVideo=previewPool;video.muted=video.defaultMuted=video.loop=video.playsInline=true;video.preload='none';video.className='preview';video.setAttribute('aria-hidden','true');video.tabIndex=-1;
  let parent=el.querySelector('.imageplane')||el;parent.querySelector('img').after(video)
  let fail=()=>{if(token===previewToken)stopPreview(true)},show=()=>{if(token===previewToken&&!video.paused){video.classList.add('ready');el.classList.add('is-playing')}};
  previewObs=new IntersectionObserver(x=>{if(!x[0].isIntersecting)fail()});previewObs.observe(el);
  video.onerror=fail;video.onplaying=()=>{if(video.requestVideoFrameCallback)frameTicket=video.requestVideoFrameCallback(show);else requestAnimationFrame(show)};
  video.src=entry.preview;video.play()?.catch(fail)
 },tokens.preview)
}
document.addEventListener('pointerover',e=>{let b=e.target.closest('.reel,.cover,[data-preview]');if(b&&e.pointerType==='mouse')offer(b)})
document.addEventListener('pointerout',e=>{if(hoverEl&&!hoverEl.contains(e.relatedTarget))stopPreview()})
const chapters=all('#reels,.chapter'),deep=$('.deep'),near=$('.near'),warm=$('.warm'),cool=$('.cool');
function view(){
 const y=scrollY,limit=Math.max(1,html.scrollHeight-innerHeight),p=clamp(y/limit,0,1);
 let active=chapters.filter(x=>x.offsetTop<=y+innerHeight*.34).at(-1)||chapters[0];
 if(y>=limit-2)active=chapters.at(-1);
 if(active.id!==section){section=active.id;for(let a of nav.querySelectorAll('a')){if(a.hash==='#'+section)a.setAttribute('aria-current','location');else a.removeAttribute('aria-current')}marker()}
 const t=(reduced.matches||low)?0:p*Math.PI*2;
 // Wide slow arcs, closer reflections travel farther. No per-section style jumps.
 const place=(el,x,y,k)=>{el.style.transform='translate3d('+x.toFixed(2)+'vw,'+y.toFixed(2)+'vh,0) rotate('+k.toFixed(2)+'deg)'};
 place(deep,11*Math.sin(t*.85),-t*3.1,-23+7*Math.sin(t*.8));
 place(near,-17*Math.sin(t*.78),t*4.8,25-3*t);
 place(cool,-27*(1-Math.cos(t*.98)),12*Math.sin(t*1.04),0);
 place(warm,25*(1-Math.cos(t*.85)),21*Math.sin(t*.92),0);
 warm.style.opacity=(.66+.23*Math.sin(t*1.6)).toFixed(3);
 cool.style.opacity=(.67+.26*Math.cos(t*1.28)).toFixed(3)
}

function marker(){let a=nav.querySelector('[aria-current]');if(!a)return;let b=$('.marker');b.style.width=a.offsetWidth+'px';b.style.transform='translateX('+(a.offsetLeft-1)+'px)'}
let scrollRaf=0;window.addEventListener('scroll',()=>{if(!scrollRaf)scrollRaf=requestAnimationFrame(()=>{view();scrollRaf=0})},{passive:true})
document.fonts.ready.then(marker)
// Native lazy heuristics fetched both large film covers before the first scroll.
function loadArt(img){if(!img?.dataset.deferred)return;img.src=img.dataset.deferred;delete img.dataset.deferred;}
if(window.IntersectionObserver){
const art=new IntersectionObserver(entries=>entries.forEach(e=>{if(e.isIntersecting){loadArt(e.target);art.unobserve(e.target)}}),{rootMargin:'390px 0px'});
all('[data-deferred]').forEach(img=>art.observe(img));
nav.addEventListener('click',e=>{let a=e.target.closest('a');if(a&&['#work','#cinema','#personal'].includes(a.hash))all(a.hash+' [data-deferred]').forEach(loadArt)})
const watchArc=new IntersectionObserver(([x])=>{inView=x.isIntersecting&&x.intersectionRatio>.08;if(!inView){if(hoverEl&&arc.contains(hoverEl))stopPreview(true);wake()}else resume(250)},{threshold:[0,.08,.2]});watchArc.observe(arc)
const reveal=new IntersectionObserver(xs=>xs.forEach(x=>{
 if(!x.isIntersecting)return;reveal.unobserve(x.target);if(reduced.matches||!Element.prototype.animate)return;
 const nodes=[...x.target.querySelectorAll('.project,.channels article,.contact')];
 nodes.forEach((child,i)=>{const shift=child.matches('.project')?'scale(.977) translateY(9px)':'translateY(12px)';
 child.animate([{opacity:.63,transform:shift},{opacity:1,transform:'none'}],{duration:480,delay:Math.min(i*49,190),easing:tokens.ease,fill:'backwards'})})
}),{rootMargin:'0px 0px -12% 0px'})
all('.chapter').forEach(x=>reveal.observe(x))
} else {
 inView=false;
 all('[data-deferred]').forEach(img=>{img.src=img.dataset.deferred;delete img.dataset.deferred});
}
function revealVideo(){
 const id=gen,show=()=>{if(id===gen&&modal.open&&!closing&&v.readyState>=2)still.classList.add('hide')};
 if(v.requestVideoFrameCallback)v.requestVideoFrameCallback(show);else requestAnimationFrame(show)
}
function rectOf(el){
 if(!el||el.hidden||!el.isConnected)return null;
 let plane=el.querySelector('.imageplane')||el,r=plane.getBoundingClientRect();
 let tilt=+(el.style.transform.match(/rotateY\(([-.0-9]+)/)?.[1]||0)
 return r.width>4&&r.right>0&&r.left<innerWidth?{x:r.x,y:r.y,width:r.width,height:r.height,tilt}:null
}
function flyTransform(r,to){
 if(!r)return 'none';
 let scale=Math.min(r.width/to.width,r.height/to.height);
 return `translate3d(${(r.x+r.width*.5)-(to.x+to.width*.5)}px,${r.y+r.height*.5-to.y-to.height*.5}px,0) perspective(1350px) rotateY(${r.tilt||0}deg) scale(${scale})`
}
function cancelFlight(){
 flightId++;flights.forEach(a=>a.cancel());flights=[];all('.transferring').forEach(el=>el.classList.remove('transferring'));
 if(closing)finishClose()
}
function fly(el,keys,ms,delay=0,ease=tokens.ease){
 let anim=el.animate(keys,{duration:ms,delay,easing:ease,fill:'both'});flights.push(anim);return anim
}
function route(url,replace=false){
 if(!replace)history.replaceState({...history.state,ffScroll:scrollY},'',location.href);
 history[replace?'replaceState':'pushState']({ff:true,base:origin},'',url)
}
function openReel(i,b,rect){
 if(i<0||i>=n||modal.open)return;
 returnTo=b;sourceEl=b;origin=location.href;initialY=scrollY;selectedStart=i;fromGrid=b===by('all');tween=null;
 if(fromGrid&&!stopped){position=i;paint()}
 const from=rect||rectOf(b);route('#reel/'+R[i].id);setWork(R[i],i,true,from)
}
function showCatalog(){
 if(!n)return;stopPreview(true);by('shelf').innerHTML=R.map(tile).join('');shelf.showModal();shelf.scrollTop=lastGrid;by('shelfclose').focus({preventScroll:true});wake()
}
by('all').onclick=showCatalog;by('shelfclose').onclick=()=>shelf.close()
shelf.addEventListener('close',()=>resume())
shelf.addEventListener('scroll',()=>lastGrid=shelf.scrollTop)
shelf.addEventListener('click',e=>{
 let b=e.target.closest('.shelf-tile')
 if(b){let i=ids.indexOf(b.dataset.id),rect=rectOf(b.querySelector('img'));lastGrid=shelf.scrollTop;shelf.close();openReel(i,by('all'),rect)}
 else if(e.target===shelf){let r=shelf.getBoundingClientRect();if(e.clientX<r.x||e.clientX>r.right||e.clientY<r.y||e.clientY>r.bottom)shelf.close()}
})
for(let a of works)a.onclick=e=>{
 if(e.ctrlKey||e.shiftKey||e.altKey||e.metaKey)return;e.preventDefault()
 let item=F.find(x=>x.id===a.dataset.video);if(!item)return;
 loadArt(a.querySelector('img'));returnTo=sourceEl=a;origin=location.href;initialY=scrollY;fromGrid=false;selectedStart=-1;
 route('#film/'+item.id);setWork(item,-1,true,rectOf(a))
}
const chrome=[by('back'),$('.console')],volume=by('volume');
function loudness(){
 volume.value=v.muted?0:v.volume;volume.style.setProperty('--fill',volume.value*100+'%');
 volume.setAttribute('aria-valuetext',Math.round(volume.value*100)+'%')
}
volume.oninput=()=>{try{v.volume=+volume.value}catch{}v.muted=muted=+volume.value===0;loudness();sync()};
by('audio').onclick=()=>{if(v.muted&&!v.volume)v.volume=.7;v.muted=muted=!v.muted;loudness();sync()};
v.addEventListener('volumechange',loudness);loudness();
function mediaOrientation(){
 if(!v.videoWidth||!v.videoHeight)return kind==='film'?'landscape':'portrait';
 return v.videoWidth>v.videoHeight?'landscape':'portrait'
}
function fitScreen(){
 const s=presentation;if(!s||s.mode==='native')return;
 const wide=s.orientation==='landscape';
 const rotate=s.mobile&&(innerWidth>innerHeight)!==wide;
 fullscreenStage.classList.toggle('ff-rotate',rotate);
 fullscreenStage.classList.toggle('ff-landscape-fallback',rotate&&wide);
 fullscreenStage.classList.toggle('ff-portrait-fallback',rotate&&!wide);
 frame.classList.toggle('ff-landscape-fallback',rotate&&wide)
}
function describeMedia(){
 const orientation=mediaOrientation(),wide=orientation==='landscape';
 frame.classList.toggle('ff-landscape',wide);frame.classList.toggle('ff-portrait',!wide);
 if(v.videoWidth&&v.videoHeight)box.style.setProperty('--ratio',v.videoWidth/v.videoHeight);
 if(!presentation)return;
 const changed=orientation!==presentation.orientation;
 presentation.orientation=orientation;
 modal.classList.toggle('is-landscape-fullscreen',wide);modal.classList.toggle('is-portrait-fullscreen',!wide);
 fitScreen();if(changed)lockScreen(presentation)
}
v.addEventListener('loadedmetadata',describeMedia);
v.addEventListener('resize',()=>{if(v.videoWidth)describeMedia()});
v.addEventListener('seeked',()=>{if(modal.open&&v.readyState>=2)still.classList.add('hide')});
function adapt(){cancelFlight();size();view();marker();wake()}
function lockScreen(s){
 if(!s.mobile||s.mode!=='api'||!screen.orientation?.lock)return;
 // Some browsers fulfil lock() even while rotation is disabled. Layout follows
 // the actual viewport, including when a resize arrives after the promise.
 try{
  s.requested=true;
  Promise.resolve(screen.orientation.lock(s.orientation)).then(()=>{
   if(s===presentation)fitScreen();
   else if(!presentation?.requested){try{screen.orientation.unlock()}catch{}}
  },()=>{if(s===presentation)fitScreen()})
 }catch{fitScreen()}
}
function wakeFullscreenControls(){
 const s=presentation;if(!s)return;
 clearTimeout(controlTimer);box.classList.remove('ff-controls-hidden');
 if(v.paused||v.ended||s.mode==='native')return;
 controlTimer=setTimeout(()=>{
  if(presentation!==s||v.paused||v.ended||s.holding||s.keyboard)return;
  box.classList.add('ff-controls-hidden')
 },3100)
}
function leaveFullscreen(fromHistory=false,nativeEnded=false){
 const s=presentation;if(!s)return;
 presentation=null;clearTimeout(controlTimer);
 if(s.mode==='native'&&!nativeEnded){try{v.webkitExitFullscreen?.()}catch{}}
 if(s.requested){try{screen.orientation.unlock()}catch{}}
 if(document.fullscreenElement===box)document.exitFullscreen().catch(()=>{});
 if(s.mode==='native')v.controls=s.oldControls;
 fullscreenStage.classList.remove('ff-rotate','ff-portrait-fallback','ff-landscape-fallback');
 frame.classList.remove('ff-landscape-fallback');
 box.classList.remove('ff-native','theatre','ff-controls-hidden');
 modal.classList.remove('is-fullscreen','is-landscape-fullscreen','is-portrait-fullscreen');
 if(!fromHistory&&s.marker&&history.state?.ffLandscape===s.marker)history.back();
 by('back').setAttribute('aria-label','Закрыть');by('back').title='Закрыть (Esc)';
 sync();wake();
 const restorePosition=()=>{
  if(presentation||closing||!modal.open||s.source!==source)return;
  if(Math.abs(scrollY-s.y)>1)scrollTo({top:s.y,behavior:'instant'})
 };
 restorePosition();requestAnimationFrame(restorePosition);setTimeout(restorePosition,420)
}
function showScreen(s,mode){
 if(presentation!==s)return;
 s.mode=mode;modal.classList.add('is-fullscreen');
 box.classList.toggle('ff-native',mode==='native');box.classList.toggle('theatre',mode==='fallback');
 by('back').setAttribute('aria-label','Выйти из полноэкранного режима');by('back').title='Выйти из полноэкранного режима';
 describeMedia();wakeFullscreenControls();sync();wake()
}
async function enterFullscreen(){
 if(closing||!modal.open)return;
 if(presentation){leaveFullscreen();return}
 cancelFlight();
 const mobile=(matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0)&&Math.min(innerWidth,innerHeight)<1100;
 const s=presentation={mode:'entering',mobile,y:scrollY,source,orientation:mediaOrientation(),oldControls:v.controls};
 const ios=/iPhone|iPad|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 if(ios&&typeof v.webkitEnterFullscreen==='function'&&v.readyState>=1){
  try{
   showScreen(s,'native');v.controls=true;v.webkitEnterFullscreen();
   setTimeout(()=>{if(s===presentation&&s.mode==='native'&&!s.began&&!v.webkitDisplayingFullscreen){v.controls=s.oldControls;softwareScreen(s)}},1000);
   return
  }catch{v.controls=s.oldControls;s.mode='entering'}
 }
 if(document.fullscreenEnabled&&box.requestFullscreen){
  try{
   await box.requestFullscreen({navigationUI:'hide'});
   if(s!==presentation){if(!presentation&&document.fullscreenElement===box)document.exitFullscreen().catch(()=>{});return}
   if(document.fullscreenElement===box){showScreen(s,'api');lockScreen(s);return}
  }catch{/* Embedded views may deny fullscreen even when the API is present. */}
 }
 softwareScreen(s)
}
function softwareScreen(s){
 if(s!==presentation)return;
 // Browser fullscreen owns its Back action. Only a software surface needs a history entry.
 try{s.marker='ff-'+Date.now();history.pushState({...history.state,ffLandscape:s.marker},'',location.href)}catch{s.marker=null}
 showScreen(s,'fallback')
}
document.addEventListener('fullscreenchange',()=>{
 if(presentation?.mode==='api'&&document.fullscreenElement!==box)leaveFullscreen();
 else fitScreen()
});
v.addEventListener('webkitbeginfullscreen',()=>{if(presentation)presentNative()});
function presentNative(){presentation.began=true;showScreen(presentation,'native')}
v.addEventListener('webkitendfullscreen',()=>{if(presentation?.mode==='native')leaveFullscreen(false,true)});
window.addEventListener('popstate',e=>{
 const s=presentation;if(s?.marker&&s.marker!==e.state?.ffLandscape)leaveFullscreen(true)
});
window.addEventListener('resize',fitScreen,{passive:true});
window.visualViewport?.addEventListener('resize',fitScreen,{passive:true});
screen.orientation?.addEventListener?.('change',fitScreen);
by('full').onclick=enterFullscreen;
box.addEventListener('pointerdown',e=>{
 const s=presentation;if(!s)return;
 s.keyboard=false;s.holding=true;s.reveal=box.classList.contains('ff-controls-hidden')&&e.pointerType!=='mouse';
 wakeFullscreenControls()
},true);
box.addEventListener('click',e=>{
 if(presentation?.reveal){presentation.reveal=false;e.preventDefault();e.stopImmediatePropagation()}
},true);
for(const event of ['pointerup','pointercancel'])window.addEventListener(event,()=>{
 if(!presentation?.holding)return;
 presentation.holding=false;wakeFullscreenControls()
},true);
box.addEventListener('pointermove',e=>{if(presentation&&e.pointerType==='mouse'){presentation.keyboard=false;wakeFullscreenControls()}},{passive:true});
box.addEventListener('keydown',()=>{if(presentation){presentation.keyboard=true;presentation.reveal=false;wakeFullscreenControls()}},true);
function appear(from){
 if(reduced.matches||!frame.animate)return;
 const dur=from?tokens.open:220,epoch=++flightId,initial=from?flyTransform(from,frame.getBoundingClientRect()):'scale(.965)';
 if(from&&!fromGrid&&sourceEl){
   const poster=sourceEl.querySelector('.imageplane')||sourceEl;
   fly(poster,[{opacity:0},{opacity:0,offset:.46},{opacity:1}],dur)
 }
 const end=fly(frame,[{transform:initial,opacity:from?1:.7},{transform:'none',opacity:1}],dur)
 fly(ambient,[{opacity:0},{opacity:1}],dur*.91,0,'ease-out')
 for(let el of chrome)fly(el,[{opacity:0,translate:'0 6px'},{opacity:1,translate:'0 0'}],dur*.53,dur*.32)
 end.onfinish=()=>{if(epoch===flightId)cancelFlight()}
}
function setWork(item,i,autoplay,from){
 if(presentation)leaveFullscreen(true);
 const opened=modal.open;closing=false;cancelFlight();stopPreview(true);gen++;v.pause();wait(false);info('');retry.hidden=true;
 which=i;kind=i>=0?'reel':'film';metric('select',item.id,kind);
 speed=stopped?0:speed;swallow=false;holdPointer=true;keyhold=hover=false;
 source=item.src;secs=item.duration||0;modal.classList.toggle('wide',i<0);
 box.style.setProperty('--ratio',i>=0?9/16:item.id==='drift-edit-2021'?1920/1014:16/9);
 by('title').textContent=item.title;v.setAttribute('aria-label',item.title);
 v.setAttribute('aria-description',[item.description,item.role,item.tools?.join(' · ')].filter(Boolean).join(' '));
 v.removeAttribute('src');v.preload='none';v.poster=item.poster;v.muted=muted;v.loop=i>=0;
 still.classList.remove('hide');still.src=item.poster;v.load();
 if(!opened){modal.showModal();by('play').focus({preventScroll:true})}
 if(autoplay)run();else{fallback(false);retry.focus({preventScroll:true})}
 if(!opened)appear(from);sync();wake()
}
function target(){return kind==='film'?returnTo:plate.get(which)}
function validRect(el){
 let r=rectOf(el);if(!r)return null;
 const a=Math.max(0,Math.min(innerWidth,r.x+r.width)-Math.max(0,r.x)),b=Math.max(0,Math.min(innerHeight,r.y+r.height)-Math.max(0,r.y));
 return a>.70*r.width&&b>.65*r.height?r:null
}
function recenter(){
 if(kind==='reel'&&!stopped&&!validRect(target())){position=which;paint()}
}
function finishClose(){
 if(!modal.open)return;
 if(fullscreenActive())leaveFullscreen(true);
 closing=false;gen++;v.pause();v.removeAttribute('src');v.removeAttribute('poster');still.removeAttribute('src');v.load();source='';wait(false);info('');
 recenter();let dest=fromGrid?by('all'):target();
 if(!rectOf(dest))dest=by('all');
 which=-1;kind='';box.classList.remove('theatre');modal.close();
 if(Math.abs(scrollY-initialY)>1)scrollTo({top:initialY,behavior:'instant'});
 dest.focus({preventScroll:true});
 keyhold=gallery.contains(dest)&&dest.matches(':focus-visible');hover=gallery.matches(':hover')&&precise.matches;
 returnTo=sourceEl=null;resume()
}
function dismiss(){
 if(!modal.open||closing)return;
 if(presentation)leaveFullscreen(true);
 let matrix=getComputedStyle(frame).transform,dim=getComputedStyle(ambient).opacity;
 cancelFlight();closing=true;speed=0;pause();metric('close');wake();
 if(document.fullscreenElement)document.exitFullscreen().catch(()=>{});
 if(reduced.matches||!frame.animate||document.hidden){finishClose();return}
 let r=validRect(target()),ms=r?tokens.close:345,epoch=++flightId;
 if(r)target().classList.add('transferring');
 const end=fly(frame,[{transform:matrix,opacity:1},{transform:r?flyTransform(r,frame.getBoundingClientRect()):'scale(.93)',opacity:r?1:0}],ms,0,'cubic-bezier(.36,.03,.17,1)');
 if(!r){
   let cover=fly(ambient,[{opacity:dim},{opacity:1,backgroundColor:'#08090c'}],115,0,'linear');
   cover.onfinish=()=>{if(epoch===flightId)recenter()};
   fly(ambient,[{opacity:1,backgroundColor:'#08090c'},{opacity:0,backgroundColor:'#08090c'}],ms-115,115,'ease-out').effect.updateTiming({fill:'forwards'})
 }else fly(ambient,[{opacity:dim},{opacity:0}],ms,0,'ease-in-out')
 for(let el of chrome)fly(el,[{opacity:1},{opacity:0}],ms*.40)
 fly(still,[{opacity:Number(getComputedStyle(still).opacity)},{opacity:1}],ms*.28,ms*.12)
 end.onfinish=()=>{if(epoch===flightId){finishClose();cancelFlight()}}
}
function back(){
 if(fullscreenActive()){leaveFullscreen();return}
 if(closing)return;
 let ff=history.state?.ff&&history.state.base,anchor=kind==='film'?'#'+returnTo.closest('.chapter').id:'#reels';
 dismiss();if(ff)history.back();else history.replaceState(null,'',location.pathname+location.search+anchor)
}
modal.addEventListener('cancel',e=>{e.preventDefault();if(fullscreenActive())leaveFullscreen();else back()});
by('back').onclick=()=>fullscreenActive()?leaveFullscreen():back();
let outside=false;
const free=e=>[modal,box,ambient].includes(e.target);
modal.addEventListener('pointerdown',e=>outside=free(e));
modal.addEventListener('click',e=>{if(outside&&free(e)&&!fullscreenActive()&&!box.classList.contains('theatre'))back();outside=false});
function restore(){
 const [key,id]=location.hash.slice(1).split('/');
 if(!closing&&modal.open&&((key==='reel'&&id===R[which]?.id)||(key==='film'&&source.endsWith('/'+id+'.mp4'))))return;
 let i=ids.indexOf(id),a=works.find(a=>a.dataset.video===id);
 if(key==='reel'&&i>=0){
  origin=history.state?.base||null;returnTo=by('all');sourceEl=null;scrollTo({top:0,behavior:'instant'});initialY=0;selectedStart=i;fromGrid=false;tween=null;
  if(!stopped){position=i;paint()}setWork(R[i],i,false)
 }else if(key==='film'&&a){
  origin=history.state?.base||null;returnTo=sourceEl=a;loadArt(a.querySelector('img'));
  if(!validRect(a))a.scrollIntoView({block:'center',behavior:'instant'});
  initialY=scrollY;selectedStart=-1;fromGrid=false;setWork(F.find(x=>x.id===id),-1,false)
 }else dismiss()
}
window.addEventListener('popstate',restore);window.addEventListener('hashchange',restore);
function suspend(){stopPreview(true);if(modal.open&&presentation?.mode!=='native'){pause();cancelFlight();if(document.fullscreenElement)document.exitFullscreen().catch(()=>{})}wake()}
document.addEventListener('visibilitychange',()=>{html.classList.toggle('sleep',document.hidden);if(document.hidden)suspend();else resume()});
window.addEventListener('pagehide',suspend);window.addEventListener('pageshow',wake);
document.addEventListener('keydown',e=>{
 if(e.ctrlKey||e.metaKey||e.altKey||e.target.matches('input')||shelf.open)return
 if(modal.open){if(e.code==='Space'&&!e.repeat&&!e.target.matches('button')){e.preventDefault();toggle()}return}
 if(!inView||n<2||!['ArrowLeft','ArrowRight'].includes(e.key))return;
 e.preventDefault();let had=arc.contains(document.activeElement);moveBy(e.key==='ArrowRight'?1:-1,275);
 if(had){let k=index(tween?.to??Math.round(position));plate.get(k)?.focus({preventScroll:true})}
})
reduced.addEventListener('change',()=>{stopPreview(true);tween=null;reflect();adapt()});
window.addEventListener('resize',adapt);new ResizeObserver(()=>{size();view();marker()}).observe(arc);
navigator.connection?.addEventListener('change',()=>{surface();if(low)stopPreview(true);wake();view()});
// Fit the final complete row and contact area when a viewport has room for both.
const lastProject=$('#personal .project:last-child'),footer=by('about');
function alignEnd(){
 const gap=footer.getBoundingClientRect().top-lastProject.getBoundingClientRect().top;
 const available=innerHeight-gap-parseFloat(getComputedStyle(html).scrollPaddingTop);
 footer.style.setProperty('--end',Math.min(innerHeight*.57,Math.max(0,available))+'px')
}
new ResizeObserver(alignEnd).observe(by('personal'));window.addEventListener('resize',alignEnd);document.fonts.ready.then(alignEnd);
size();reflect();alignEnd();view();restore();wake()

})();
