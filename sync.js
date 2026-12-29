// This window only submits a text diff. The authenticated Git operation stays on the owner's Mac.
const local='http://127.0.0.1:47845';
const receiptKey='feixi-playroom:release:v1';

export function sendChanges(proposal) {
  return new Promise((resolve,reject)=>{
    if(window!==window.top || window.location.protocol==='file:'){
      reject(new Error('请直接在作品集网页打开编辑室。'));
      return;
    }
    const id=crypto.randomUUID(), name='playroom-'+id;
    const receiver=window.open('about:blank',name,'popup,width=425,height=255');
    if(!receiver){
      reject(new Error('浏览器拦截了同步窗口。请允许这个网站打开弹窗，然后再试一次。'));
      return;
    }
    let sent=false, timer;
    const finish=(err,result)=>{
      window.removeEventListener('message',accept);
      clearInterval(check);
      clearTimeout(timer);
      try{receiver.close()}catch{}
      if(err)reject(err);else resolve(result);
    };
    const offline=()=>finish(new Error('未连接到这台 Mac 的作品集同步服务。请双击「启动作品集编辑器.command」并保留终端窗口，然后在这里重试。'));
    const uncertain=()=>finish(new Error('尚未收到 GitHub 的提交结果。草稿已保留，稍后重试时会先检查是否已经提交。'));
    const accept=e=>{
      if(e.origin!==local || e.source!==receiver || e.data?.id!==id)return;
      const {type,commit,revision,updatedAt,message}=e.data;
      if(!sent && type==='ready'){
        sent=true;
        clearTimeout(timer);timer=setTimeout(uncertain,205000);
        try{
          const data=proposal();
          receiver.postMessage({id,type:'publish',...data},local);
        }catch(error){finish(error)}
      }else if(type==='error'){
        finish(new Error(message));
      }else if(sent && type==='published' && /^[a-f0-9]{40}$/.test(commit) &&
               Number.isSafeInteger(revision) && typeof updatedAt==='string'){
        finish(null,{commit,revision,updatedAt});
      }
    };
    const check=setInterval(()=>{if(receiver.closed)(sent?uncertain:offline)()},800);
    timer=setTimeout(offline,9500);
    window.addEventListener('message',accept);
    // Only this navigation supplies a full referrer. The receiver accepts the exact editor path.
    const a=document.createElement('a');
    a.href=local+'/sync.html#'+id;
    a.target=name;a.rel='opener';a.referrerPolicy='unsafe-url';
    document.body.append(a);a.click();a.remove();
  });
}

// Keep just the latest committed copy while GitHub Pages rebuilds. Never used by normal visitors.
export function rememberRelease(result,doc) {
  try{localStorage.setItem(receiptKey,JSON.stringify({commit:result.commit,doc}))}catch{}
}
export function pendingRelease(published) {
  try {
    const last=JSON.parse(localStorage.getItem(receiptKey));
    if(last?.doc?.revision>published.revision && /^[a-f0-9]{40}$/.test(last.commit))return last;
    if(last)localStorage.removeItem(receiptKey);
  }catch{}
  return null;
}
