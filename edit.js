import {browserDrafts,forPublication} from './drafts.js?v=desk1';
import {sendChanges,rememberRelease,pendingRelease} from './sync.js?v=sync1';
let notebook, releaseTimer, release='';

const $=id=>document.getElementById(id);
const el=(tag,cls,text)=>{const n=document.createElement(tag); if(cls)n.className=cls; if(text!=null)n.textContent=text;return n};
const icons={
  search:'M20 20l-4.2-4.2 M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 1 1 15 0',
  history:'M3 3v6h6 M4 8a9 9 0 1 1-1 7 M12 7v5l3 2',
  external:'M14 4h6v6 M20 4L10 14 M10 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-5',
  expand:'M4 9V4h5 M15 4h5v5 M20 15v5h-5 M4 15v5h5',
  close:'M6 6l12 12M18 6L6 18',menu:'M3 6h18M3 12h18M3 18h18',
  back:'M10 7l5 5-5 5',undo:'M8 5L3 10l5 5 M4 10h10a6 6 0 0 1 0 12',
  ok:'M21.5 12a9.5 9.5 0 1 1-19 0 9.5 9.5 0 1 1 19 0 M8 12l2.6 2.8L16 9',
  upload:'M6.5 9L12 3.5 17.5 9M12 4v11M4 14.5v4.25c0 .9.8 1.75 1.8 1.75h12.4c1 0 1.8-.85 1.8-1.75V14.5',
};
function icon(name){
  const ns="http://www.w3.org/2000/svg",svg=document.createElementNS(ns,"svg"),path=document.createElementNS(ns,"path");
  for(const [k,v] of Object.entries({viewBox:'0 0 24 24',fill:'none',stroke:'currentColor','stroke-linecap':'round','stroke-linejoin':'round','aria-hidden':'true'}))svg.setAttribute(k,v);
  svg.classList.add('ic-'+name);path.setAttribute("d",icons[name]);svg.append(path);return svg;
}
function button(text,run,cls="",symbol=""){
  const b=el("button",cls,text);b.type="button";b.onclick=run;
  if(symbol)b.prepend(icon(symbol));
  return b;
}
document.querySelectorAll('[data-icon]').forEach(b=>b.prepend(icon(b.dataset.icon)));
const social='hongkou-creator';
let state, works, id,mode,part,edits={},pending=0,stored=0,queue=Promise.resolve(),timer,toastTimer,locked=false;
const keys=()=>Object.keys(edits),edited=k=>Object.hasOwn(edits,k);
const text=k=>edits[k]??state.base[k]??"", value=path=>text(id+'.'+path);
const current=()=>works.get(id);
const subkey=(item)=>item==='about'?'settings.name':'title';
const nameOf=item=>text(item+'.'+subkey(item))||'未命名';
const isFun=item=>state.fun.includes(item);
function picture(url,cls=""){
  const img=el("img",cls);img.src=url.replace(/^\/api\/images\//,'./media/');img.alt="";return img;
}
function thumb(w,wide=false){
  if(w.id===social)return el('i','chick');
  const src=w.id==='about'?'./assets/folder-kraft.svg':w.id==='film'?'./assets/instant-camera-crystal.webp':
    (wide?w.wideCoverUrl:w.coverUrl)||w.wideCoverUrl||'./assets/'+w.id+'.webp';
  return picture(src,w.id==='film'?'clear':'');
}
function coverName(item){return item==='about'?'个人信息':item==='film'?'AIGC 影视':nameOf(item)}
function groups(){
  return [
    ['Vibe Coding',state.doc.projects.filter(p=>!isFun(p.id)&&p.id!==social).map(p=>p.id)],
    ['纯做着玩',state.fun],
    ['自媒体增长',[social]],
    ['其他页面',['about','film']]
  ];
}
function showMenu(on){
  document.body.classList.toggle('showMenu',on);
  $('menu').setAttribute('aria-expanded',String(on));
}
function nav(){
  const box=$('contents'),query=$('search').value.toLowerCase().trim(),list=document.createDocumentFragment();
  for(const [group,items] of groups()){
    const shown=items.filter(k=>works.has(k)&&(!query||[k,group,coverName(k),nameOf(k),text(k+'.kind'),text(k+'.subtitle')].join(" ").toLowerCase().includes(query)));
    if(!shown.length)continue;
    const cap=el('div','grouphead',group);cap.append(el('b','',String(shown.length)));list.append(cap);
    for(const k of shown){
      const b=button("",()=>select(k),'navItem');
      b.dataset.id=k;b.setAttribute("aria-current",String(k===id));
      b.append(thumb(works.get(k)),el("em","",coverName(k)));b.title=coverName(k);
      list.append(b);
    }
  }
  box.replaceChildren(list.children.length?list:el('p','empty','没有找到相关作品'));
  mark();
}
function mark(){
  const changed=new Set(keys().map(k=>k.split('.')[0]));
  document.querySelectorAll('.navItem').forEach(b=>{
    b.classList.toggle('dirty',changed.has(b.dataset.id));
    b.querySelector('em').textContent=b.title=coverName(b.dataset.id);
  });
  document.querySelectorAll('.tab').forEach(b=>b.classList.toggle("dirty",current().tabs.find(t=>t.key===b.dataset.key)?.items.some(f=>f.path&&edited(id+'.'+f.path))));
  $('undo').hidden=!changed.has(id);
  $('publish').title=keys().length?'直接同步 '+keys().length+' 处修改到 GitHub':'没有待同步的修改';
  $('publish').disabled=!keys().length||locked;
  $('title').textContent=coverName(id);
}
function schema(p){
  const tabs=[];
  let slot,section="";
  const tab=(key,label)=>{slot={key,label,items:[]};tabs.push(slot);section=""};
  const heading=(title,index,img)=>{section=title;slot.items.push({heading:title,index,img})};
  const field=(path,label,lines=1,hint='')=>{
    if(!Object.hasOwn(state.base,p.id+'.'+path))return;
    slot.items.push({path,label,lines,hint,section});
  };
  if(p.id==='about'){
    tab('main','个人档案');
    field("settings.name","英文署名");field("settings.personalName","姓名或昵称");
    field('cards.0.body','个人简介',3,'档案纸展示前 86 个字，阅读资料里保留全文。');
    field('cards.1.body','教育经历',2);field('cards.2.body','实习经历',3);
    field('cards.3.tags','个人技能',2,'用逗号分隔，纸质档案最多展示 6 个。');
    tab('labels','档案栏目');field('settings.title','档案标题');field('settings.education','教育栏目');field('settings.internship','经历栏目');field('settings.skills','技能栏目');
    return tabs;
  }
  if(p.id==='film'){
    tab('main','基本信息');
    field('title','影视页标题');field('subtitle','影视页副标题');field('source','画面来源说明',2);
    tab('frames','分镜标题');
    state.doc.films.frames.forEach((_,i)=>field('frames.'+i+'.title','第 '+(i+1)+' 张分镜'));
    return tabs;
  }
  const creator=p.id===social,cart=isFun(p.id);
  function mediaFields(){
    if(p.images.length||p.caseStudy.sources.length){
      if(cart)slot.items.push({media:true});
      else tab("images",creator?'精选笔记':'相册与来源');
      p.images.forEach((im,i)=>{
        heading(creator?(im.topic?'笔记 '+(i+1):'纪念卡'):'图片 '+(i+1),i,im.url);
        field("images."+i+".caption",creator?"标题":"图片说明",2);
        for(const [k,l] of [['topic','笔记分类'],['likes','点赞数'],['saves','收藏数'],['comments','评论数']])field("images."+i+"."+k,l);
      });
      if(p.caseStudy.sources.length)heading('来源链接');
      p.caseStudy.sources.forEach((_,i)=>field("caseStudy.sources."+i+".label","来源 "+(i+1)+" 的显示文字"));
    }
  }
  if(cart){
    tab('main','作品介绍');
    field('title','作品名称');
    field('kind','卡带介绍',2);
    field('subtitle','详情页副标题');
    field('summary','作品简介',6);
    field('notice','演示提示',2);
    field('demoLabel','演示标题');
    mediaFields();
    return tabs;
  }
  tab('main','基本信息');
  field('title',creator?'账号名称':'作品名称');
  if(!creator)field('kind','封面介绍',2);
  field('subtitle',creator?'账号副标题':'详情页副标题');
  field('summary',creator?'账号简介':'作品简介',3);
  if(creator){
    field('caseStudy.results','账号数据',3,'每行一组，数字和说明之间留一个空格。');
    field('caseStudy.status','数据说明');field('caseStudy.role','我的工作',2);
    field('highlight','笔记区标题');field('awardLabel','纪念卡按钮');field('accountLabel','主页按钮');
  }else{
    field('demoLabel','功能导览标题');
    if(!p.features?.length)field('notice','演示提示',2);
  }
  slot.items.push({legacy:true});
  if(creator)field('kind','分类介绍');
  field('english','英文名称');field('intro','旧版介绍',3);
  field('problem','旧版问题描述',2);field('approach','旧版解决方案',2);
  tab('case','案例详情');
  if(!creator){
    field('caseStudy.status','当前阶段');field('caseStudy.role','我的工作',2);
  }
  field('caseStudy.overview','项目概览',4);
  field('caseStudy.problem',p.id==='woshangquan'?'用户问题与目标':'用户问题',4);
  field('caseStudy.solution',p.id==='woshangquan'?'方案与取舍':'方案取舍',4);
  if(!creator)field('caseStudy.results',p.id==='woshangquan'?'阶段成果与验证':'评测与成果',4);
  field('caseStudy.next',p.id==='woshangquan'?'复盘与下一步':'下一步',3);
  if(p.caseStudy.implementation.length){
    tab('process','开发流程');
    p.caseStudy.implementation.forEach((step,i)=>{
      heading('步骤 '+(i+1),i);field('caseStudy.implementation.'+i+'.title','步骤名称');
      field('caseStudy.implementation.'+i+'.detail','实现说明',3);
    });
  }
  if(p.features?.length){
    tab("guide","功能导览");
    field('guideIntro','导览引言');field('demoNote','演示说明',2);field('notice','演示提示',2);
    p.groups?.forEach((g,i)=>field('groups.'+i+'.title','分组 '+(i+1)+' 名称'));
    p.features.forEach((f,i)=>{
      heading("功能 "+(i+1),i);
      for(const [k,l,n] of [['title','功能名称'],['sub','小标题'],['question','引导问题',2],['description','功能说明',3],['design','为什么这样设计',3],['try','现在试一试',2],['nextLabel','下一步按钮']])field("features."+i+"."+k,l,n);
    });
  }
  mediaFields();
  return tabs;
}
function select(item,key='main'){
  id=item;part=key;mode=!isFun(item)&&['main','labels','frames'].includes(part)?'cover':'detail';
  history.replaceState(null,"","#"+encodeURIComponent(id)+"/"+part);
  try{localStorage.setItem('feixi-playroom:last',location.hash.slice(1))}catch{}
  const group=groups().find(([,a])=>a.includes(id))[0];
  $('crumb').replaceChildren(el("span","","作品集"),icon("back"),el("span","",group));
  $('tabs').replaceChildren(...current().tabs.map(t=>{
    const b=button(t.label,()=>select(id,t.key),"tab");
    b.dataset.key=t.key;
    b.setAttribute('role','tab');b.setAttribute('aria-selected',String(t.key===part));return b;
  }));
  $('tabs').setAttribute('role','tablist');
  showMenu(false);nav();form();sample();
  $('editor').scrollTop=0;
  if(matchMedia('(max-width:760px)').matches)window.scrollTo(0,0);
  const active=$('tabs').querySelector('[aria-selected="true"]');
  const selected=$('contents').querySelector('[aria-current="true"]');
  if(selected&&selected.getBoundingClientRect().bottom>$('contents').getBoundingClientRect().bottom)$('contents').scrollTop+=selected.getBoundingClientRect().bottom-$('contents').getBoundingClientRect().bottom+9;
  if(active.offsetLeft+active.offsetWidth>$('tabs').clientWidth||active.offsetLeft<$('tabs').scrollLeft)$('tabs').scrollLeft=Math.max(0,active.offsetLeft-20);
}
function form(){
  const form=$('fields');form.replaceChildren();let root=form;
  const tab=current().tabs.find(t=>t.key===part);
  for(const f of tab.items){
    if(f.heading){
      const row=el("div","block");
      if(f.img)row.append(picture(f.img));
      else if(f.index!=null)row.append(el("span","num",String(f.index+1).padStart(2,"0")));
      row.append(el("h3","",f.heading));root.append(row);continue;
    }
    if(f.media){
      root=el('details','legacy');
      root.append(el('summary','','相册与来源'));
      form.append(root);continue;
    }
    if(f.legacy){
      root=el('details','legacy');
      root.append(el('summary','','其他存档文案'),el('p','help','旧版保留的文字，当前案例详情以「案例详情」栏为准。'));
      form.append(root);continue;
    }
    const key=id+'.'+f.path,row=el('div','field'), label=el('div','fieldLabel');
    const input=el(f.lines>1?"textarea":"input","write"),tag=el('label','',f.label);
    input.id='field-'+key;tag.htmlFor=input.id;input.value=text(key);
    input.spellcheck=false;input.placeholder="填写"+f.label;
    if(f.lines>1)input.rows=f.lines;
    const meter=el('small'),reset=button("还原",()=>{input.value=state.base[key];change();input.focus()},"","undo");
    reset.setAttribute("aria-label","还原"+f.label);
    const count=()=>{
      meter.textContent=Array.from(input.value).length+' 字';
      reset.hidden=!edited(key);row.classList.toggle('changed',edited(key));
    };
    const grow=()=>{
      if(f.lines<2||!input.clientWidth)return;
      input.style.height='auto';input.style.height=Math.min(420,input.scrollHeight+2)+'px';
    };
    function change(){
      if(input.value===state.base[key])delete edits[key];else edits[key]=input.value;
      count();grow();mark();schedule();sample();
    }
    input.oninput=change;
    input.onblur=()=>{if(stored!==pending)flush().catch(()=>{})};
    count();label.append(tag,meter,reset);row.append(label,input);
    if(f.hint)row.append(el('p','help',f.hint));
    root.append(row);requestAnimationFrame(grow);
  }
}
function sample(){
  const w=current(),box=$("sample"),scroll=box.querySelector('.sheet')?.scrollTop||0,special=id==="about"||id==="film";
  box.replaceChildren();$('switch').replaceChildren();
  if(!special)for(const [key,label] of [["cover",isFun(id)?"卡带":id===social?'账号':"封面"],["detail",isFun(id)?"介绍":"详情"]]){
    const b=button(label,()=>{mode=key;sample()});b.setAttribute("aria-pressed",String(key===mode));$('switch').append(b);
  }
  let tip='输入时自动保存草稿。点「完成并同步」后，所有修改会一起提交到 GitHub 并更新作品集。';
  if(mode==='cover'){
    const art=el("div","sampleArt"+(isFun(id)?" fun":""));box.append(art);
    if(isFun(id)){
      const cart=el("div","game-cart");cart.dataset.order=state.fun.indexOf(id);
      cart.innerHTML='<span class="cart-body"><span class="cart-top"><i></i> HKC &nbsp;·&nbsp; 0'+(Number(cart.dataset.order)+1)+' <i></i></span><span class="cart-label"><span class="cart-caption"><b></b><small></small></span></span><span class="cart-ribs"></span><span class="cart-start"><i></i> START</span></span>';
      cart.querySelector('.cart-label').prepend(thumb(w,true));
      cart.querySelector('.cart-caption b').textContent=value('title');
      for(const s of value("kind").split(/(?=（)/u))cart.querySelector('.cart-caption small').append(el("span","",s));
      art.append(cart,el('span','spark'),el('span','spark second'));
      if(Array.from(value("kind")).length>35||Array.from(value('title')).length>12)tip="卡带文字较长，建议先打开完整预览检查换行。";
    }else{
      const img=id==='about'?picture('./assets/folder-chick.svg'):thumb(w);
      if(id!==social)img.className=special?"symbol":"poster";
      art.append(img,el('b','name',nameOf(id)),el('p','',id==='about'?value('cards.0.body'):id===social?value("summary"):id==="film"?value("subtitle"):value("kind")));
      if(id==="film"&&part==="frames")art.append(el("p","",state.doc.films.frames.map((_,i)=>value("frames."+i+".title")).join(" · ")));
    }
    $('expand').lastChild.textContent=isFun(id)?"预览卡带页":id==='about'?'预览个人档案':id==='film'?'预览影视页':id===social?'预览自媒体页':'预览海报页';
  }else if(isFun(id)){
    const sheet=el('div','sheet'),article=el('article'),img=thumb(w,true);
    img.className='hero';sheet.append(img,article);box.append(sheet);
    for(const path of ['kind','title','subtitle','summary','notice']){
      if(!value(path))continue;
      const node=el(path==='title'?'h2':'p',path==='subtitle'?'subtitle':'',value(path));
      node.dataset.field='field-'+id+'.'+path;
      article.append(node);
    }
    sheet.scrollTop=scroll;
    $('expand').lastChild.textContent='预览作品页';
  }else{
    const sheet=el('div','sheet'),article=el("article"),img=thumb(w,true);if(id!==social)img.className='hero';
    sheet.append(img,article);box.append(sheet);
    article.append(el("h2","",value("title")),el('p','subtitle',value("subtitle")),el("p","",value('summary')));
    const tab=current().tabs.find(t=>t.key===((part==='main')?'case':part));
    for(const f of tab.items){
      if(f.heading){article.append(el("h3","",f.heading));continue}
      if(!f.path||!value(f.path))continue;
      const label=el("h3","",f.label);
      label.dataset.field='field-'+id+'.'+f.path;
      article.append(label,el('p','',value(f.path)));
    }
    sheet.scrollTop=scroll;
    const target=[...sheet.querySelectorAll('[data-field]')].find(h=>h.dataset.field===document.activeElement?.id);
    if(target){
      const rect=sheet.getBoundingClientRect(),y=target.getBoundingClientRect().top;
      if(y<rect.top||y>rect.bottom-88)sheet.scrollTop+=y-rect.top-12;
    }
    $('expand').lastChild.textContent='预览案例详情';
  }
  $('tip').textContent=tip;$('tip').classList.toggle('over',tip.includes("较长"));
}


function status(msg,ok=true){
  $('saveState').classList.toggle('bad',!ok);
  $('saveState').replaceChildren(...(ok?[icon('ok')]:[]),el('span','',msg));
}
function notice(msg){
  clearTimeout(toastTimer);$('toast').textContent=msg;$('toast').hidden=false;
  toastTimer=setTimeout(()=>$('toast').hidden=true,3300);
}
function errorMessage(err){
  const msg=err instanceof TypeError?'无法连接编辑器。请检查网络，未保存时不要关闭此页。':err.message;
  if($('modal').open){
    $('body').querySelector(".problem")?.remove();$('body').prepend(el("p","before problem",msg));$('body').scrollTop=0;
  }else{
    $('warning').textContent=msg;$('warning').hidden=false;
  }
}
function saved(){
  status(keys().length?'草稿已存 · '+keys().length+' 处':release||'已载入文案');
  $('warning').hidden=true;
}
function schedule(){
  pending++;status('正在保存…');clearTimeout(timer);
  timer=setTimeout(()=>flush().catch(()=>{}),450);
}
function flush(backup=false){
  clearTimeout(timer);
  queue=queue.catch(()=>{}).then(async()=>{
    while(pending!==stored){
      const target=pending;
      try{
        const result=notebook.save(state.version,edits,backup);
        state.version=result.version;state.history=result.history;stored=target;
      }catch(e){
        status('未保存',false);errorMessage(e);throw e;
      }
    }
    saved();
  });
  return queue;
}
function init(next){
  state=next;edits={...state.edits};pending=stored=0;
  works=new Map([...state.doc.projects,{id:'about'},{id:'film'}].map(p=>[p.id,{...p,tabs:schema(p)}]));
  const [from,pane]=(location.hash.slice(1)||localStorage.getItem('feixi-playroom:last')||'').split('/');
  const target=works.has(from)?from:(works.has("mosquito")?"mosquito":works.keys().next().value);
  for(const key of ['preview','expand','history'])$(key).disabled=false;
  $('visit').href=state.public+'#works';
  select(target,works.get(target).tabs.some(t=>t.key===pane)?pane:'main');saved();
}
function preview(cover){
  const special=id==='about'||id==='film';
  const hash=special?id:id===social?'social':cover?(isFun(id)?'fun':'vibe'):'project='+encodeURIComponent(id)+(isFun(id)?'&from=fun':'');
  const url=new URL(state.stage);
  if(!special&&!isFun(id)&&!cover&&part!=='guide')url.searchParams.set('materials','1');
  if(!special&&cover&&!isFun(id)&&id!==social)url.searchParams.set('focus',id);
  url.hash=hash;
  const tab=window.open('about:blank','_blank');
  if(tab)tab.opener=null;
  flush().then(()=>{
    notebook.verify(state.version);
    url.searchParams.set('preview',state.version);
    if(tab){tab.location.replace(url.href);return}
    const a=el("a","btn flat","点击打开预览 ↗");a.href=url.href;a.target="_blank";a.rel="noopener";
    modal("预览已就绪",[a],[button("完成",closeModal,"btn flat")]);
  }).catch(e=>{tab?.close();errorMessage(e)});
}
const closeModal=()=>{if(!locked)$('modal').close()};
function cancel(text="取消"){return button(text,closeModal,'btn flat')}
function modal(title,nodes,actions){
  $('modalTitle').textContent=title;$('body').replaceChildren(...nodes);$('actions').replaceChildren(...actions);
  if(!$('modal').open)$("modal").showModal();
  $('body').scrollTop=0;
}
function lock(on){
  locked=on;$('actions').querySelectorAll('button').forEach(b=>b.disabled=on);$('close').disabled=on;
  $('body').querySelectorAll('button').forEach(b=>b.disabled=on);mark();
}
function confirmUndo(){
  const paths=keys().filter(k=>k.startsWith(id+'.'));
  if(!paths.length)return;
  const restore=button('还原本页',async()=>{
    lock(true);
    try{
      await flush();
      paths.forEach(k=>delete edits[k]);pending++;
      await flush(true);form();sample();mark();
      $('modal').close();notice("已还原本页，原草稿可在历史中找回。");
    }catch(e){errorMessage(e)}finally{lock(false)}
  },'btn primary');
  modal("还原本页文案？",[el("p","","将「"+coverName(id)+"」的 "+paths.length+" 处改动还原至发布版，其他作品保持不变。")],[cancel(),restore]);
}
function watchRelease(doc,commit){
  clearTimeout(releaseTimer);
  release='GitHub 已同步';
  if(!keys().length)status(release);
  const start=Date.now();
  const poll=async()=>{
    try{
      const live=await readPortfolio();
      if(live.revision>=doc.revision){
        pendingRelease(live);
        if(state.doc.revision!==doc.revision)return;
        release='公开页已更新';
        if(!keys().length)status(release);
        $('visit').href=state.public+'?v='+commit.slice(0,8)+'#works';
        notice('公开作品集已更新');
        return;
      }
    }catch{}
    if(Date.now()-start<240000 && state.doc.revision===doc.revision)releaseTimer=setTimeout(poll,9500);
  };
  releaseTimer=setTimeout(poll,9000);
}
async function synchronize(){
  if(!keys().length||locked)return;
  lock(true);
  const action=$('publish').lastChild;
  let committed=false;
  try{
    await flush();
    const next=forPublication(state.doc,edits);
    const changes=keys().map(key=>({key,before:state.base[key],after:edits[key]}));
    const copy=notebook.save(state.version,edits,true);
    state.version=copy.version;state.history=copy.history;
    const {revision,updatedAt}=state.doc;
    document.querySelector('.workspace').inert=true;
    $('preview').disabled=true;
    action.textContent='同步中…';status('正在提交 '+changes.length+' 处');
    const result=await sendChanges(()=>{
      notebook.verify(state.version);
      return {changes,revision,updatedAt};
    });
    committed=true;
    next.revision=result.revision;next.updatedAt=result.updatedAt;
    rememberRelease(result,next);
    notebook.verify(state.version);
    const pos=$('editor').scrollTop;
    notebook=browserDrafts(next);
    init(notebook.load());
    $('editor').scrollTop=pos;
    watchRelease(next,result.commit);
    notice(changes.length+' 处修改已同步到 GitHub，公开页正在更新。');
  }catch(err){
    status(committed?'已提交，请刷新':'草稿已保留',committed);
    modal(committed?'已同步，另一个窗口有新草稿':'同步未完成',[
      el('p','',committed?'本次修改已提交。刷新后可以继续编辑另一页保存的新草稿。':err.message),
      el('p','help',committed?'':'本次草稿保存在这个浏览器中。')
    ],committed?[button('刷新',()=>location.reload(),'btn primary')]:
      [cancel('继续编辑'),button('重试同步',()=>{closeModal();synchronize()},'btn primary','upload')]);
  }finally{
    action.textContent='完成并同步';
    document.querySelector('.workspace').inert=false;
    $('preview').disabled=false;
    lock(false);
  }
}
function download(){
  const blob=new Blob([JSON.stringify({portfolio:"feixi-playroom",date:new Date().toISOString(),texts:{...state.base,...edits}},null,2)],{type:'application/json'});
  const a=el('a');a.href=URL.createObjectURL(blob);a.download='Playroom-文案-'+new Date().toISOString().slice(0,10)+'.json';
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
}
function restore(snapshot,imported=null){
  const run=button('恢复为草稿',async()=>{
    lock(true);
    try{
      await flush();
      if(imported){
        const source=imported.texts,importedEdits={};
        for(const [k,v] of Object.entries(source)){
          if(!Object.hasOwn(state.base,k))continue;
          if(typeof v!=='string'||v.length>40000||v.includes('\0'))throw new Error('备份内有无效的文案。');
          if(state.base[k]!==v)importedEdits[k]=v;
        }
        init(notebook.save(state.version,importedEdits,true));
      }else init(notebook.restore(state.version,snapshot));
      $('modal').close();notice('已恢复为浏览器草稿，公开网站没有变动。');
    }catch(e){errorMessage(e)}finally{lock(false)}
  },'btn primary');
  modal('将备份恢复为草稿？',[el('p','','这将还原备份中匹配的所有作品文案。如有未发布的草稿会先为你留一份备份，点「完成并同步」后才会更新公开网站。')],[cancel(),run]);
}
function importCopy(){
  const picker=el('input');picker.type='file';picker.accept=".json,application/json";
  picker.onchange=async()=>{
    try{
      const file=picker.files[0];
      if(!file)return;
      if(file.size>3000000)throw new Error('备份过大。');
      const imported=JSON.parse(await file.text());
      if(imported.portfolio!=="feixi-playroom"||!imported.texts||!Object.keys(imported.texts).some(k=>Object.hasOwn(state.base,k)))throw new Error('请使用由本编辑器导出的文案备份。');
      restore(null,imported);
    }catch(e){errorMessage(new Error('无法读取，请使用本编辑器导出的 JSON 备份。'))}
  };
  picker.click();
}
function historyDialog(){
  const nodes=[el('p','help','同步和整页还原前会自动备份，最近 12 份保存在此浏览器。更换设备前请先导出文案。')];
  for(const key of state.history){
    const row=el('div','record');
    row.append(el("span","",new Date(key).toLocaleString('zh-CN',{hour12:false})),button('恢复',()=>restore(key)));nodes.push(row);
  }
  if(!state.history.length)nodes.push(el('p','empty','还没有历史记录，可以先导出当前文案。'));
  modal('历史与备份',nodes,[button('导入备份',importCopy,'btn flat'),button('导出当前文案',download,'btn primary')]);
}
$('search').oninput=nav;
$('menu').onclick=()=>showMenu(!document.body.classList.contains('showMenu'));
$('shade').onclick=()=>showMenu(false);
$('close').onclick=closeModal;
$('modal').oncancel=e=>{if(locked)e.preventDefault()};
$('modal').onclick=e=>{if(e.target===$('modal')&&!locked){const r=e.target.getBoundingClientRect();if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)closeModal()}};
$('preview').onclick=()=>preview(false);
$('expand').onclick=()=>preview(mode==='cover');
$('undo').onclick=confirmUndo;
$('publish').onclick=synchronize;
$('history').onclick=historyDialog;
addEventListener('keydown',ev=>{
  if(state&&!locked&&(ev.metaKey||ev.ctrlKey)&&ev.key.toLowerCase()==='s'){
    ev.preventDefault();flush().then(()=>notice('浏览器草稿已保存')).catch(()=>{});
  }
  if(ev.key==='Escape')showMenu(false);
});
addEventListener('beforeunload',e=>{if(stored!==pending||locked){e.preventDefault();e.returnValue=true}});
document.addEventListener('visibilitychange',()=>{if(document.hidden&&stored!==pending)flush().catch(()=>{})});
async function readPortfolio(){
  const r=await fetch('./portfolio.json?v='+Date.now(),{cache:'no-store'});
  if(!r.ok)throw new Error('作品清单加载失败，请刷新后重试。');
  return r.json();
}
async function start(){
  const published=await readPortfolio();
  const pending=pendingRelease(published);
  const doc=pending?.doc||published;
  notebook=browserDrafts(doc);
  init(notebook.load());
  if(pending)watchRelease(doc,pending.commit);
}
start().catch(err=>{
  status('读取失败',false);
  errorMessage(err);
  const retry=el('a','',' 刷新重试');retry.href=location.href;
  retry.onclick=e=>{e.preventDefault();location.reload()};
  $('warning').append(retry);
});
addEventListener('pageshow',e=>{if(e.persisted&&stored===pending)location.reload()});
