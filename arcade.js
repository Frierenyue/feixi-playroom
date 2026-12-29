// Open the original case study for each item in this collection.
export function openArcade(root,from,games,state,play,restore=false){
  const reduced=matchMedia('(prefers-reduced-motion:reduce)').matches;
  document.body.classList.add('dark');
  root.innerHTML=`<section class="game-shelf" aria-label="纯做着玩">
    <div class="pixel-horizon" aria-hidden="true"></div>
    <div class="game-heading">
      <h1>纯做着玩</h1>
      <span><i></i> SELECT GAME <i></i></span>
    </div>
    <div class="game-pair" role="group" aria-label="选择作品">
      ${games.map((game,i)=>`<button type="button" class="game-cart" aria-label="打开作品">
        <span class="cart-body">
          <span class="cart-top"><i></i> HKC &nbsp;·&nbsp; 0${i+1} <i></i></span>
          <span class="cart-label">
            <img alt="" src="${game.wideCoverUrl}" draggable="false">
            <span class="cart-caption"><b></b><small></small></span>
          </span>
          <span class="cart-ribs"></span>
          <span class="cart-start"><i></i> START</span>
        </span>
      </button>`).join('')}
    </div>
    <p class="arcade-help">选择一张卡带，开始体验</p>
    <div class="cabinet-entry" aria-hidden="true"><img src="./assets/arcade-pixel.webp" alt=""></div>
  </section>`;
  const scene=root.firstElementChild;
  const carts=[...scene.querySelectorAll('.game-cart')];
  carts.forEach((card,i)=>{
    const game=games[i];
    card.setAttribute('aria-label','打开 '+game.title);
    card.querySelector('.cart-caption b').textContent=game.title;
    const caption=card.querySelector('.cart-caption small');
    for(const part of game.kind.split(/(?=（)/u)){
      const span=document.createElement('span');
      span.textContent=part;
      caption.append(span);
    }
  });
  const cabinet=scene.querySelector('.cabinet-entry');
  const selected=Math.max(0,games.findIndex(g=>g.id===state.lastGame));
  if(!reduced&&!restore){
    const w=scene.clientWidth,h=scene.clientHeight;
    const start=from?`translate(${from.left+from.width/2-w/2}px,${from.top+from.height/2-h/2}px) scale(${from.width/330}) rotate(15deg)`:'scale(.48)';
    const scale=Math.min(.92,h/600,w/450);
    const a=cabinet.animate([
      {transform:start,offset:0},
      {transform:`scale(${scale})`,offset:.39},
      {transform:`scale(${scale*1.06})`,offset:.57,opacity:1},
      {transform:`translate(8%,10%) scale(${Math.max(w/168,h/120)})`,offset:1,opacity:0}
    ],{duration:1100,easing:'cubic-bezier(.46,.03,.28,.95)',fill:'both'});
    a.onfinish=()=>cabinet.remove();
    for(const item of scene.querySelectorAll('.game-heading,.arcade-help')){
      item.animate([{opacity:0,transform:'translateY(10px)'},{opacity:1,transform:'none'}],{delay:840,duration:400,fill:'backwards'});
    }
    carts.forEach((card,i)=>{
      const dir=Math.sign(i-(games.length-1)/2);
      card.animate([{opacity:0,transform:`translateX(${-dir*56}%) scale(.32) rotateY(${dir*85}deg)`},
        {opacity:1,transform:`translateX(${dir*3}%) scale(1.04) rotateY(${-dir*10}deg)`,offset:.79},
        {opacity:1,transform:'none'}],{duration:700,delay:725+i*85,fill:'backwards',easing:'cubic-bezier(.17,.67,.28,1)'});
    });
  }else cabinet.remove();
  const open=i=>{
    const game=games[i];state.lastGame=game.id;play('open');
    location.hash='project='+encodeURIComponent(game.id)+'&from=fun';
  };
  carts.forEach((cart,i)=>cart.onclick=()=>open(i));
  const handleKey=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.defaultPrevented)return;
    const k=carts.indexOf(document.activeElement);
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){
      const t=k<0?(e.key==='ArrowLeft'?0:carts.length-1):(k+(e.key==='ArrowLeft'?-1:1)+carts.length)%carts.length;
      e.preventDefault();carts[t].focus({preventScroll:true});
    }else if(e.key==='Enter'&&e.target===document.body){e.preventDefault();open(selected)}
  };
  if(restore)carts[selected]?.focus({preventScroll:true});
  window.addEventListener('keydown',handleKey);
  return ()=>{window.removeEventListener('keydown',handleKey);document.body.classList.remove('dark')};
}
