const local = 'http://127.0.0.1:18790';
const sessionKey = 'ai-stream.codex.connection.v1';
function readToken(){ try{return sessionStorage.getItem(sessionKey)||''} catch{return ''} }
const channelKey=sessionKey+'.channel', tabKey=sessionKey+'.tab';
let tabId=crypto.randomUUID(), requiresRelay=false;
try{
  tabId=sessionStorage.getItem(tabKey)||tabId;sessionStorage.setItem(tabKey,tabId);
  requiresRelay=sessionStorage.getItem(channelKey)==='relay' && location.origin!==local;
}catch{}
let token=readToken(), pairing;
export const connected=()=>Boolean(token && (!requiresRelay || (relay && !relayWindow.closed)));
function setToken(next) {
  token=next;
  try { if(next) sessionStorage.setItem(sessionKey,next); else sessionStorage.removeItem(sessionKey) } catch {}
}
let relay, relayWindow;
const pending=new Map();
function acceptRelay(event,popup,nonce) {
  const data=event.data;
  if(event.origin!==local || event.source!==popup || data?.type!=='ai-stream-approved' ||
     data.nonce!==nonce || !event.ports[0] || !/^[A-Za-z0-9_-]{40,64}$/.test(data.token||'')) return false;
  relay=event.ports[0];relayWindow=popup;requiresRelay=location.origin!==local;
  try{sessionStorage.setItem(channelKey,'relay')}catch{}
  relay.onmessage=({data})=>pending.get(data.id)?.(new Response(data.bytes,{status:data.status}));
  setToken(data.token);
  return true;
}
function relayRequest(path,options) {
  return new Promise((resolve,reject)=>{
    const id=crypto.randomUUID();
    const upload=options.body instanceof Blob;
    const started=Date.now();
    const timer=setInterval(()=>{
      if(!relayWindow.closed && (upload || Date.now()-started < 45000)) return;
      clearInterval(timer);pending.delete(id);reject(Error('Окно Codex не отвечает. Откройте подключение заново.'));
    },1000);
    pending.set(id,response=>{clearInterval(timer);pending.delete(id);resolve(response)});
    try { relay.postMessage({id,path,method:options.method||'GET',body:options.body}) }
    catch(error) { clearInterval(timer);pending.delete(id);reject(error) }
  });
}
export function connect() {
  if(connected()) return Promise.resolve();
  if(pairing) return pairing;
  const nonce=crypto.randomUUID();
  const url=local+'/connect?'+new URLSearchParams({origin:location.origin,nonce})+'#'+tabId;
  const popup=window.open(url,'_blank','popup,width=490,height=390');
  if(!popup) return Promise.reject(Error('Разрешите всплывающее окно для подключения Codex.'));
  let approved,finished=false;
  const signal=new Promise(resolve=>{approved=resolve});
  function message(event){if(acceptRelay(event,popup,nonce)) approved()}
  window.addEventListener('message',message);
  const poll=async()=>{
    const deadline=Date.now()+120000;
    while(!finished && Date.now()<deadline) {
      try {
        const response=await request('/pair/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce})});
        const data=await response.json();
        if(/^[A-Za-z0-9_-]{40,64}$/.test(data.token||'')){
          if(!finished){setToken(data.token);requiresRelay=false;try{sessionStorage.removeItem(channelKey)}catch{}popup.close()}
          return;
        }
      } catch { /* The confirmed local window also offers a same-origin studio. */ }
      if(!finished)await new Promise(resolve=>setTimeout(resolve,900));
    }
    if(!finished)throw Error('Браузер ограничил связь с Mac или подтверждение истекло. В окне подключения доступна локальная студия.');
  };
  pairing=Promise.race([signal,poll()]).finally(()=>{finished=true;pairing=null;window.removeEventListener('message',message)});
  return pairing;
}
async function request(path,options={}) {
  const {headers={},...rest}=options;
  let r;
  try {
    if(relay && !relayWindow.closed && path!=='/pair/claim')r=await relayRequest(path,rest);
    else r=await fetch(local+path,{...rest,mode:'cors',credentials:'omit',cache:'no-store',signal:rest.body instanceof Blob ? undefined : AbortSignal.timeout(45000),
      headers:{...headers,Authorization:'Bearer '+token}});
  } catch {
    if(path!=='/pair/claim'){relay=null;requiresRelay=true}
    throw Error('Связь с Codex прервалась. Подключите окно Codex заново.');
  }
  if(!r.ok) {
    if(r.status===401)setToken('');
    let body={};try{body=await r.json()}catch{}
    const error=Error(body.error||'Не удалось выполнить запрос.');error.status=r.status;throw error;
  }
  return r;
}
export async function check(){return (await request('/session')).json()}
export async function submit(spec, files=[]) {
  if(files.length) {
    if((await check()).file_stream) {
      // One UTF-8 JSON line describes the raw files which follow in selection order.
      const manifest={...spec,files:files.map(({name,size})=>({name,size}))};
      const body=new Blob([JSON.stringify(manifest)+'\n',...files],{type:'application/octet-stream'});
      return (await request('/jobs',{method:'POST',headers:{'Content-Type':body.type},body})).json();
    }
    // Installed versions before file streaming accept only small base64 JSON requests.
    if(files.reduce((sum,file)=>sum+file.size,0)>32*1024**2) {
      throw Error('Для больших файлов обновите локальную службу Presento на Mac. Вложения остались в поле.');
    }
    spec={...spec,files:await Promise.all(files.map(encodeFile))};
  }
  return (await request('/jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(spec)})).json();
}
export async function status(id){return (await request('/jobs/'+id)).json()}
export async function cancel(id){return (await request('/jobs/'+id+'/cancel',{method:'POST'})).json()}
export async function fileBlob(id){return (await request('/jobs/'+id+'/file')).blob()}
export async function downloadFile(id,name){
  const blob=await fileBlob(id);
  const href=URL.createObjectURL(blob);const a=document.createElement('a');a.href=href;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
function encodeFile(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onerror=()=>reject(Error('Не удалось прочитать '+file.name));
    reader.onload=()=>resolve({name:file.name,data:reader.result.split(',')[1]});reader.readAsDataURL(file);
  });
}
