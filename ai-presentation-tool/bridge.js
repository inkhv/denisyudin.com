const local = 'http://127.0.0.1:18790';
const sessionKey = 'ai-stream.codex.connection.v1';
function readToken(){ try{return sessionStorage.getItem(sessionKey)||''} catch{return ''} }
let token=readToken(), pairing;
export const connected=()=>Boolean(token);
function setToken(next) {
  token=next;
  try { if(next) sessionStorage.setItem(sessionKey,next); else sessionStorage.removeItem(sessionKey) } catch {}
}
export function connect() {
  if(token) return Promise.resolve();
  if(pairing) return pairing;
  const nonce=crypto.randomUUID();
  const url=local+'/connect?'+new URLSearchParams({origin:location.origin,nonce});
  const popup=window.open(url,'ai-stream-codex-connect','popup,width=490,height=390');
  if(!popup) return Promise.reject(Error('Разрешите всплывающее окно для подключения Codex.'));
  pairing=(async()=>{
    const deadline=Date.now()+120000;
    try {
      while(Date.now()<deadline) {
        const response=await request('/pair/claim',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({nonce})});
        const approval=await response.json();
        if(response.ok && /^[A-Za-z0-9_-]{40,64}$/.test(approval.token||'')) {
          setToken(approval.token);
          return;
        }
        await new Promise(resolve=>setTimeout(resolve,850));
      }
      throw Error('Время подтверждения истекло. Подключите Codex заново.');
    } finally { pairing=null; }
  })();
  return pairing;
}
async function request(path,options={}) {
  const {headers={},...rest}=options;
  let r;
  try {
    r=await fetch(local+path,{...rest,mode:'cors',credentials:'omit',cache:'no-store',signal:AbortSignal.timeout(45000),
      headers:{...headers,Authorization:'Bearer '+token}});
  } catch {throw Error('Нет связи со службой Codex на этом компьютере. Проверьте доступ браузера к локальной сети.')}
  if(!r.ok) {
    if(r.status===401)setToken('');
    let body={};try{body=await r.json()}catch{}
    const error=Error(body.error||'Не удалось выполнить запрос.');error.status=r.status;throw error;
  }
  return r;
}
export async function check(){return (await request('/session')).json()}
export async function submit(spec) {
  return (await request('/jobs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(spec)})).json();
}
export async function status(id){return (await request('/jobs/'+id)).json()}
export async function cancel(id){return (await request('/jobs/'+id+'/cancel',{method:'POST'})).json()}
export async function downloadFile(id,name){
  const blob=await (await request('/jobs/'+id+'/file')).blob();
  const href=URL.createObjectURL(blob);const a=document.createElement('a');a.href=href;a.download=name;
  document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),30000);
}
export function encodeFile(file){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();reader.onerror=()=>reject(Error('Не удалось прочитать '+file.name));
    reader.onload=()=>resolve({name:file.name,data:reader.result.split(',')[1]});reader.readAsDataURL(file);
  });
}
