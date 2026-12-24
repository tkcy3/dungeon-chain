// Dungeon Chain: オフライン用の保存（tkcy3.github.io の各ゲーム共通の作り）
// - ネットを先に見に行き、3秒たってもつながらなければ保存してある分ですぐ始める（電波が弱い場所でも待たせない）
// - 消すのは自分の古い保存（dchain-…）だけ。同じサイトのほかのゲームの保存には触らない
// - 書体は一度読み込んだものを保存して、オフラインでも使う
// - 絵文字の絵（emo/）は中身が変わらないので、別の保存（dchain-emo）に一度だけ入れて、更新しても消さない
const P='dchain-',C=P+'v53',RT=P+'rt',EMO=P+'emo',WAIT=3000,FILES=['./','./index.html','./manifest.json','./icon-192.png','./icon-512.png'];
const SCOPE=new URL(self.registration.scope).pathname;
const EXT={fixed:/^https:\/\/(fonts\.googleapis\.com|fonts\.gstatic\.com)\//,fresh:null};
self.addEventListener('install',e=>{e.waitUntil(caches.open(C).then(c=>c.addAll(FILES)));self.skipWaiting();});
self.addEventListener('activate',e=>{e.waitUntil(caches.keys().then(ks=>Promise.all(ks.filter(k=>k.startsWith(P)&&k!==C&&k!==RT&&k!==EMO).map(k=>caches.delete(k)))));self.clients.claim();});
function keep(cn,req,r){if(r&&(r.ok||(r.type==='opaque'&&/fonts\.googleapis\.com/.test(req.url)))){const cp=r.clone();caches.open(cn).then(c=>c.put(req,cp)).then(()=>cn===RT&&trim());}return r;}
function trim(){caches.open(RT).then(c=>c.keys().then(ks=>{if(ks.length>200)return Promise.all(ks.slice(0,ks.length-200).map(k=>c.delete(k)));}));}
function netFirst(req,cn,opt,nav){
  const mo=nav?{ignoreSearch:true}:undefined;
  return new Promise(res=>{
    let done=false;const fin=r=>{if(!done&&r){done=true;res(r);}};
    const t=setTimeout(()=>caches.match(req,mo).then(fin),WAIT);
    fetch(req,opt).then(r=>{clearTimeout(t);fin(keep(cn,req,r));})
      .catch(()=>{clearTimeout(t);caches.match(req,mo).then(m=>fin(m||Response.error()));});
  });
}
function cacheFirst(req){return caches.match(req).then(m=>m||fetch(req).then(r=>keep(RT,req,r)));}
self.addEventListener('fetch',e=>{
  if(e.request.method!=='GET')return;
  const u=new URL(e.request.url);
  if(u.origin===location.origin){
    if(!u.pathname.startsWith(SCOPE))return;
    if(u.pathname.startsWith(SCOPE+'emo/')){e.respondWith(caches.open(EMO).then(c=>c.match(e.request).then(m=>m||fetch(e.request).then(r=>{if(r.ok)c.put(e.request,r.clone());return r;}))));return;}
    e.respondWith(netFirst(e.request,C,{cache:'no-cache'},e.request.mode==='navigate'));
    return;
  }
  if(EXT.fixed.test(u.href)){e.respondWith(cacheFirst(e.request));return;}
  if(EXT.fresh&&EXT.fresh.test(u.href)){e.respondWith(netFirst(e.request,RT,undefined,false));return;}
});
