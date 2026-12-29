// The paper stack and the negative strip share the same drag / swipe controls.
// Layout is calculated in card units so resizing never loses the current item.
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const mod=(value,n)=>((value%n)+n)%n;
const clamp=(min,n,max)=>Math.max(min,Math.min(max,n));
const pad=n=>String(n).padStart(2,'0');
const arrow=`<svg width="25" height="18" viewBox="0 0 25 18" aria-hidden="true"><path d="M2 9h20m-7-7 7 7-7 7" stroke="currentColor" stroke-width="1.55" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const arrows=(field,contents)=>`<div class="gallery-controls">
  <button data-step="-1" aria-label="上一个${field}">${arrow}</button>
  ${contents}
  <button data-step="1" aria-label="下一个${field}">${arrow}</button>
</div>`;
function gestures(scene,options){
  const ac=new AbortController(), signal=ac.signal;
  const stage=scene.querySelector('.gallery-stage');
  let contact=null,suppress=false,wheelEnd;
  const blocked=()=>!!scene.querySelector('dialog[open]');
  stage.addEventListener('pointerdown',e=>{
    if(e.button!==0||contact||!e.isPrimary||blocked())return;
    suppress=false;
    contact={x:e.clientX,t:e.timeStamp,v:0,id:e.pointerId,begin:e.clientX};
  },{signal});
  stage.addEventListener('pointermove',e=>{
    if(!contact||contact.id!==e.pointerId)return;
    if(!suppress&&Math.abs(e.clientX-contact.begin)<5)return;
    if(!suppress){
      stage.setPointerCapture(e.pointerId);
      stage.classList.add('dragging');
      options.start();suppress=true;
    }
    const dx=(contact.x-e.clientX)/options.unit();
    contact.v=dx/Math.max(7,e.timeStamp-contact.t);
    contact.x=e.clientX;contact.t=e.timeStamp;
    options.move(dx);
  },{signal});
  function up(e){
    if(contact?.id!==e.pointerId)return;
    if(suppress){
      stage.classList.remove('dragging');
      options.end(e.timeStamp-contact.t<90?clamp(-1.4,contact.v*160,1.4):0);
    }
    contact=null;
  }
  for(const type of ['pointerup','pointercancel','lostpointercapture'])stage.addEventListener(type,up,{signal});
  stage.addEventListener('click',e=>{
    if(suppress&&e.detail){e.stopPropagation();e.preventDefault();suppress=false}
  },{signal,capture:true});
  stage.addEventListener('dragstart',e=>e.preventDefault(),{signal});
  stage.addEventListener('wheel',e=>{
    if(e.ctrlKey||e.metaKey||blocked())return;
    const horizontal=Math.abs(e.deltaX)>Math.abs(e.deltaY);
    let delta=(horizontal?e.deltaX:e.deltaY)*(e.deltaMode===1?18:1);
    if(Math.abs(delta)<.2)return;
    e.preventDefault();
    if(options.zoom&&!horizontal){options.zoom(-delta*.0012);return}
    if(!wheelEnd)options.start();
    options.move(clamp(-.82,delta/(options.unit()*.67),.82));
    clearTimeout(wheelEnd);
    wheelEnd=setTimeout(()=>{wheelEnd=0;options.end(0)},145);
  },{passive:false,signal});
  scene.querySelectorAll('[data-step]').forEach(btn=>btn.onclick=()=>options.step(+btn.dataset.step));
  window.addEventListener('keydown',e=>{
    if(e.altKey||e.metaKey||e.ctrlKey||e.defaultPrevented||blocked())return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      e.preventDefault();options.step(e.key==='ArrowLeft'?-1:1);
    }else if(e.key==='Enter'&&[document.body,stage].includes(e.target)){
      e.preventDefault();options.enter();
    }
  },{signal});
  return ()=>{ac.abort();clearTimeout(wheelEnd)};
}

export function openPosters(root,items,state,play,restoring=false){
  const count=items.length;
  const start=Math.max(0,items.findIndex(p=>p.id===state.lastProject));
  root.innerHTML=`<section class="poster-scene" aria-label="Vibe Coding">
    <div class="poster-mast"><span class="edition"><b>${pad(start+1)}</b> / ${pad(count)}</span>
      <h1>VIBE CODING</h1></div>
    <div class="gallery-stage poster-stage" role="group" aria-label="横向拖动或用方向键选择作品">
      ${items.map((p,i)=>`<button type="button" class="poster-card" data-index="${i}" tabindex="-1">
         <span class="poster-print"><img draggable="false" alt="" decoding="async"></span></button>`).join('')}
    </div>
    <footer class="paper-controls">${arrows('作品','<button class="poster-topic" aria-live="polite"><strong></strong><small></small></button>')}
      <p>左右拖动选作品 &nbsp; · &nbsp; 点击海报体验</p></footer>
  </section>`;
  const scene=root.firstElementChild;
  const cards=[...scene.querySelectorAll('.poster-card')];
  const heading=scene.querySelector('.poster-topic');
  const counter=scene.querySelector('.edition b');
  let width,raf,focus=-1,goal=start,pos=start,held=false;
  let opening=!reduced.matches&&!restoring;
  let spread=opening?0:1,spin=opening?1.46:0;
  let at=performance.now(),last=at;
  const link=i=>{
    state.lastProject=items[mod(i,count)].id;
    play();location.hash='project='+encodeURIComponent(state.lastProject);
  };
  cards.forEach((card,i)=>{
    const p=items[i];
    card.querySelector('img').src=p.coverUrl||'./assets/'+p.id+'.webp';
    card.setAttribute('aria-label','打开'+p.title);
    card.title=p.title;
    card.onclick=()=>link(i);
  });
  function caption(i){
    if(i===focus)return;
    focus=i;
    const item=items[focus];
    counter.textContent=pad(i+1);
    heading.querySelector('strong').textContent=item.title+' ↗';
    heading.querySelector('small').textContent=item.kind;
    state.lastProject=item.id;
    cards.forEach((b,k)=>{b.tabIndex=k===i?0:-1;b.setAttribute('aria-current',String(k===i))});
  }
  function draw(){
    const current=pos+spin;
    caption(mod(Math.round(pos),count));
    const angle=scene.clientWidth<680?.255:.314;
    const radius=width*(scene.clientWidth<680?1.19:1.33)/Math.sin(angle);
    for(let i=0;i<count;i++){
      const d=mod(i-current+count/2,count)-count/2;
      const dist=Math.abs(d);
      const card=cards[i];
      if(dist>3.75){card.hidden=true;continue}
      card.hidden=false;
      const theta=d*angle;
      const fanX=radius*Math.sin(theta),fanY=radius*(1-Math.cos(theta));
      const x=fanX*spread;
      const y=fanY*spread;
      const scale=.46+.54*spread;
      const deg=theta*57.296*spread+(1-spread)*((i%3-1)*17+Math.sin(i*3)*5);
      const opacity=clamp(0,3.75-dist,1);
      card.style.zIndex=String(100-Math.round(dist*12));
      card.style.opacity=opacity;
      card.style.transform=`translate3d(${x}px,${y}px,0) rotate(${deg}deg) scale(${scale})`;
    }
  }
  function size(){width=cards[focus<0?start:focus].offsetWidth||240;draw()}
  function tick(t){
    raf=0;
    const dt=Math.min(60,t-last);
    last=t;
    if(opening){
      const elapsed=t-at;
      // A short scatter, a hand-sized stack, then the full paper fan.
      if(elapsed<530){
        const u=clamp(0,elapsed/530,1);
        spread=.87*(1-u)**2;spin=1.46-.46*u;
      }else{
        const u=clamp(0,(elapsed-665)/1020,1);
        spread=1-(1-u)**3;
        spin=(1-u)**3;
        if(u>=1)opening=false;
      }
    }else if(!held){
      pos+=(goal-pos)*(reduced.matches?1:1-Math.exp(-dt/107));
      if(Math.abs(goal-pos)<.0006)pos=goal;
    }
    draw();
    if(opening||(!held&&pos!==goal))request();
  }
  function request(){if(!raf)raf=requestAnimationFrame(tick)}
  function skip(){opening=false;spin=0;spread=1}
  function step(delta){
    skip();held=false;goal=Math.round(goal)+delta;play();request();
  }
  heading.onclick=()=>link(focus);
  const release=gestures(scene,{
    unit:()=>width*1.26,step,enter:()=>link(focus),
    start(){skip();held=true},move(d){pos+=d;goal=pos;draw()},
    end(v){goal=Math.round(pos+v);held=false;request()}
  });
  const ro=new ResizeObserver(size);ro.observe(scene);
  size();request();
  return ()=>{cancelAnimationFrame(raf);ro.disconnect();release()};
}

const frames=[
  ['桃花源','taoyuan',0],
  ['画皮','painted-skin',0],
  ['午夜舞会','cinderella',0],
  ['白骨岭','white-bone',0],
  ['桃源深处','taoyuan',2],
  ['钟声之后','cinderella',2],
];
function samples(){
  return frames.map(([title,chapter,panel])=>({title,panel,src:'./demos/story-without-you-demo/art/'+chapter+'-world.png'}));
}

export const cameraSrc='./assets/instant-camera-aero.webp';

export function openFilms(root,from,play){
  root.innerHTML=`<section class="film-scene" aria-label="AIGC 影视">
    <header class="film-mast"><h1>AIGC FILMS</h1><p>AIGC 影视 &nbsp; / &nbsp; 分镜示例</p></header>
    <div class="gallery-stage film-stage" aria-label="拖动旋转胶片，点击查看" role="group"><div class="film-wheel"></div></div>
    <footer class="reel-controls">
      ${arrows('画面','<button class="toggle-spin" aria-label="暂停旋转"><span></span></button>')}
      <p class="film-help">拖动旋转　滚轮缩放　点击查看</p>
    </footer>
    <button class="film-upload" type="button">＋ &nbsp; 预览本机视频</button><input type="file" accept="video/*" multiple hidden>
    <dialog class="film-view"><div class="still"></div>
      <div class="still-title"></div><button class="dismiss" aria-label="关闭预览">×</button>
      <button class="still-prev" aria-label="上一张">${arrow}</button><button class="still-next" aria-label="下一张">${arrow}</button>
    </dialog>
    <div class="camera-zoom" aria-hidden="true"><img alt="" src="${cameraSrc}"><span class="camera-glow"></span></div>
  </section>`;
  document.body.classList.add('dark');
  const scene=root.firstElementChild;
  const find=s=>scene.querySelector(s);
  const stage=find('.film-stage'),wheel=find('.film-wheel'),toggle=find('.toggle-spin');
  const dialog=find('dialog'),still=find('.still'),input=find('input');
  let clips=samples(),cards=[],count,ang,cardWidth,radius;
  let position=.5,target=.5,paused=reduced.matches,holding=false,scale=1,selected=0;
  let last=performance.now(),raf=0,zoomUntil=last+1350,pauseAt=0;
  let galleryHover=false;
  const urls=[];
  const camera=find('.camera-zoom');
  if(reduced.matches){camera.remove();zoomUntil=0}
  else{
    const bounds=scene.getBoundingClientRect();
    const start=from?`translate(${from.left+from.width/2-bounds.width/2}px,${from.top+from.height/2-bounds.height/2}px) scale(${from.width/330}) rotate(7deg)`:'scale(.48)';
    const size=Math.min(.94,bounds.height/620,bounds.width/456);
    const zoom=camera.animate([
      {transform:start,offset:0},
      {transform:`scale(${size})`,offset:.36},
      {transform:`scale(${size*1.04})`,offset:.53,opacity:1},
      {transform:`scale(${Math.max(bounds.width/140,bounds.height/93)})`,offset:1,opacity:0}
    ],{duration:1250,easing:'cubic-bezier(.5,.02,.35,.98)',fill:'both'});
    const flash=find('.camera-glow');
    flash.animate([{opacity:0,transform:'scale(.5)'},{opacity:1,transform:'scale(2.6)',offset:.3},{opacity:0,transform:'scale(8)'}],{duration:440,delay:585,easing:'ease-out',fill:'both'});
    zoom.onfinish=()=>camera.remove();
    for(const part of [stage,find('.film-mast'),find('.reel-controls'),find('.film-upload')]){
      part.animate([{opacity:0,transform:'scale(.54)'},{opacity:1,transform:'scale(1)'}],{duration:780,delay:840,easing:'cubic-bezier(.13,.82,.2,1)',fill:'backwards'});
    }
  }
  function visual(clip,full=false){
    const el=document.createElement(clip.video?'video':'img');
    el.draggable=false;
    if(clip.video){
      el.playsInline=true;el.preload='metadata';el.controls=full;
      el.muted=!full;el.autoplay=full;
      if(!full)el.onloadedmetadata=()=>{if(Number.isFinite(el.duration))el.currentTime=Math.min(1,el.duration*.2)};
      el.onerror=()=>{if(full)find('.still-title').textContent='当前浏览器无法播放这段视频，请换用 MP4 格式。'};
    }else{
      el.alt=clip.title+' · 分镜示例';
      el.style.setProperty('--frame',clip.panel);
    }
    el.src=clip.src;
    return el;
  }
  function render(){
    wheel.innerHTML='';
    count=clips.length;
    ang=2*Math.PI/count;
    cards=clips.map((clip,i)=>{
      const card=document.createElement('button');
      card.className='negative';
      card.setAttribute('aria-label','查看'+clip.title);
      card.innerHTML=`<div class="film-stock"><div class="aperture"></div>
        <span class="reel-index">${pad(i+1)} A</span><span class="reel-name"></span></div>`;
      card.querySelector('.reel-name').textContent=clip.title;
      card.querySelector('.aperture').append(visual(clip));
      card.onclick=()=>show(i);
      card.onmouseenter=()=>galleryHover=true;
      card.onmouseleave=()=>galleryHover=false;
      wheel.append(card);return card;
    });
    size();
  }
  function size(){
    const portrait=stage.clientWidth<660;
    cardWidth=Math.min(stage.clientWidth*(portrait?.554:.313),stage.clientHeight*(portrait?.81:.84),540);
    radius=cardWidth*(.55/Math.tan(Math.PI/count));
    wheel.style.width=cardWidth+'px';
    stage.style.perspective=Math.max(stage.clientWidth*.87,cardWidth*2.6)+'px';
    draw();
  }
  function draw(){
    const tilt=stage.clientWidth<660?-7:-5;
    const depth=radius*Math.cos(ang/2);
    wheel.style.transform=`scale(${scale}) translateZ(${-depth}px) rotateX(${tilt}deg)`;
    cards.forEach((card,i)=>{
      const phase=(i-position)*ang;
      const front=Math.cos(phase);
      const lit=clamp(.165,.48+front*.65,1);
      card.style.transform=`rotateY(${phase}rad) translateZ(${radius}px)`;
      card.style.setProperty('--light',lit);
      card.tabIndex=front>.4?0:-1;
      card.style.pointerEvents=front>0?'auto':'none';
    });
  }
  function tick(now){
    raf=0;
    const dt=clamp(1,now-last,54);last=now;
    if(!holding&&!dialog.open){
      if(!paused&&!galleryHover&&now>pauseAt&&now>zoomUntil)target+=dt*.00026;
      position+=(target-position)*(reduced.matches?1:1-Math.exp(-dt/130));
      if(Math.abs(target-position)<.0004)position=target;
      draw();
    }
    if(!dialog.open&&(!paused||Math.abs(position-target)>.0001))request();
  }
  function request(){if(!raf)raf=requestAnimationFrame(tick)}
  function turn(dir){
    pauseAt=performance.now()+3200;
    target=Math.round(target-.5)+.5+dir;
    play();request();
  }
  function show(i){
    selected=mod(i,count);
    const clip=clips[selected];
    const index=pad(selected+1)+' / '+pad(count);
    find('.still-title').textContent=index+'　 '+clip.title+(clip.video?'　 /　本机预览':'　 /　《故事里没有你》场景示例');
    still.replaceChildren(visual(clip,true));
    if(!dialog.open){play();dialog.showModal()}
  }
  function updateSwitch(){
    toggle.setAttribute('aria-label',paused?'开始旋转':'暂停旋转');
    toggle.classList.toggle('paused',paused);
  }
  toggle.onclick=()=>{paused=!paused;pauseAt=0;updateSwitch();request()};
  dialog.onclose=()=>{still.replaceChildren();pauseAt=performance.now()+1100;request()};
  find('.dismiss').onclick=()=>dialog.close();
  dialog.onclick=e=>{if(e.target===dialog)dialog.close()};
  dialog.onkeydown=e=>{
    if(e.target.tagName==='VIDEO')return;
    if(e.key==='ArrowRight'||e.key==='ArrowLeft'){e.preventDefault();show(selected+(e.key==='ArrowLeft'?-1:1))}
  };
  find('.still-prev').onclick=()=>show(selected-1);
  find('.still-next').onclick=()=>show(selected+1);
  find('.film-upload').onclick=()=>input.click();
  input.onchange=()=>{
    const files=Array.from(input.files).filter(f=>f.type.startsWith('video/'));
    if(!files.length)return;
    urls.splice(0).forEach(u=>URL.revokeObjectURL(u));
    const local=files.map(file=>{
      const src=URL.createObjectURL(file);urls.push(src);
      return {video:true,src,title:file.name.replace(/\.[^.]+$/,'')};
    });
    clips=[...local,...samples().slice(0,Math.max(0,6-local.length))];
    find('.film-mast p').textContent='本机预览　 /　'+local.length+' 段视频'+(local.length<6?' · 其余为示例':'');
    position=target=0;pauseAt=performance.now()+3000;scale=1;galleryHover=false;
    render();input.value='';
  };
  const release=gestures(scene,{
    unit:()=>cardWidth*.93,step:turn,enter:()=>show(Math.round(position)),
    start(){holding=true},move(d){position+=d;target=position;draw()},
    end(v){target=Math.round(position+v);holding=false;pauseAt=performance.now()+2700;request()},
    zoom(d){scale=clamp(.58,scale+d,1.4);draw()}
  });
  updateSwitch();render();request();
  const ro=new ResizeObserver(size);ro.observe(stage);
  return ()=>{
    cancelAnimationFrame(raf);release();ro.disconnect();
    urls.forEach(u=>URL.revokeObjectURL(u));
    document.body.classList.remove('dark');
  };
}
