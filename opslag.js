// Opslag van de zelfstandige versie. Alles staat eerst in de browser (IndexedDB), zodat de app zonder
// internet werkt. Is er een GitHub-repository gekoppeld, dan wordt die daarmee gelijk gehouden:
//   data/opnames/<id>.json   data/wensen/<id>.json   data/instellingen/locatie.json   foto/<id>.jpg
(()=>{
const API='https://api.github.com';
const open=new Promise((ja,nee)=>{const q=indexedDB.open('astro-logboek',1);q.onupgradeneeded=()=>['docs','blobs','rij','sha'].forEach(s=>q.result.createObjectStore(s));q.onsuccess=()=>ja(q.result);q.onerror=()=>nee(q.error)});
const tx=async(stores,modus,f)=>{const d=await open;return new Promise((ja,nee)=>{const t=d.transaction(stores,modus);let uit;f(t,v=>uit=v);t.oncomplete=()=>ja(uit);t.onerror=t.onabort=()=>nee(t.error||Error('opslaan is afgebroken'))})};
const lees=(s,k)=>tx([s],'readonly',(t,ja)=>{const q=t.objectStore(s).get(k);q.onsuccess=()=>ja(q.result)});
const alles=s=>tx([s],'readonly',(t,ja)=>{const o=t.objectStore(s),k=o.getAllKeys(),v=o.getAll();v.onsuccess=()=>ja(new Map(k.result.map((x,i)=>[x,v.result[i]])))});
const inst={get repo(){return localStorage.getItem('gh-repo')||''},get token(){return localStorage.getItem('gh-token')||''}};
let teller=0;const stempel=()=>Date.now()+'-'+(++teller)+'-'+Math.random().toString(36).slice(2);

// ---------- documenten: zelfde vorm als de opslag waar de app voor geschreven is
const luister=new Set(),meld=pad=>luister.forEach(l=>(!pad||pad==l.pad||pad.startsWith(l.pad+'/'))&&l.lees());
const foto=(pad,data)=>({id:pad.split('/').pop(),exists:data!==undefined,data:()=>data});
const abonneer=(pad,haal)=>(cb,fout)=>{const l={pad,lees:()=>haal().then(cb,e=>fout?.(e))};luister.add(l);l.lees();return()=>luister.delete(l)};
const db={
 doc:pad=>({
  set:async data=>{await tx(['docs','rij'],'readwrite',t=>{t.objectStore('docs').put(JSON.parse(JSON.stringify(data)),pad);t.objectStore('rij').put({op:'put',s:stempel()},`data/${pad}.json`)});meld(pad);straks()},
  delete:async()=>{await tx(['docs','rij'],'readwrite',t=>{t.objectStore('docs').delete(pad);t.objectStore('rij').put({op:'del',s:stempel()},`data/${pad}.json`)});meld(pad);straks()},
  onSnapshot:abonneer(pad,async()=>foto(pad,await lees('docs',pad)))}),
 collection:c=>({onSnapshot:abonneer(c,async()=>({docs:[...await alles('docs')].filter(([p])=>p.startsWith(c+'/')).map(([p,d])=>foto(p,d))}))})};

// ---------- foto's
const urls=new Map();
const haalBlob=async id=>{let b=await lees('blobs',id);if(!b){if(!inst.repo)throw Error('foto staat niet op dit apparaat');const r=await gh(`/contents/foto/${id}.jpg`,{ruw:true});b=new Blob([await r.arrayBuffer()],{type:'image/jpeg'});await tx(['blobs'],'readwrite',t=>t.objectStore('blobs').put(b,id))}return b};
window.fotoUrl=id=>{if(!urls.has(id))urls.set(id,haalBlob(id).then(b=>URL.createObjectURL(b)).catch(e=>{urls.delete(id);throw e}));return urls.get(id)};
const assets={
 upload:async b=>{const id=[...crypto.getRandomValues(new Uint8Array(16))].map(x=>x.toString(16).padStart(2,'0')).join('');await tx(['blobs','rij'],'readwrite',t=>{t.objectStore('blobs').put(b,id);t.objectStore('rij').put({op:'put',s:stempel()},`foto/${id}.jpg`)});straks();return{id}},
 delete:async id=>{await tx(['blobs','rij'],'readwrite',t=>{t.objectStore('blobs').delete(id);t.objectStore('rij').put({op:'del',s:stempel()},`foto/${id}.jpg`)});const u=urls.get(id);urls.delete(id);u?.then(URL.revokeObjectURL).catch(()=>{});straks()}};
const downloads={save:async({filename,data})=>{const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type:'application/octet-stream'}));a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),6e4)}};
window.claude={use:async n=>{if(n=='downloads')return downloads;await open;return{db,assets}[n]||null}};

// ---------- GitHub
class GhFout extends Error{constructor(status,tekst){super(tekst);this.status=status}}
async function gh(pad,{method='GET',body,ruw,mag=[]}={}){
 let r;try{r=await fetch(`${API}/repos/${inst.repo}${pad}`,{method,cache:'no-store',headers:{Authorization:'Bearer '+inst.token,Accept:ruw?'application/vnd.github.raw+json':'application/vnd.github+json','X-GitHub-Api-Version':'2022-11-28',...(body?{'Content-Type':'application/json'}:{})},body:body&&JSON.stringify(body)})}catch{throw new GhFout(0,'geen verbinding')}
 if(r.ok||mag.includes(r.status))return r;
 throw new GhFout(r.status,r.status==401?'de toegangssleutel is verlopen of onjuist':r.status==403||r.status==429?'GitHub weigert: de sleutel mag niet schrijven, of er zijn te veel verzoeken':r.status==404?'de repository is niet gevonden, of de sleutel heeft er geen toegang toe':'GitHub gaf fout '+r.status)}
const b64=blob=>new Promise((ja,nee)=>{const f=new FileReader();f.onload=()=>ja(f.result.split(',')[1]);f.onerror=()=>nee(f.error);f.readAsDataURL(blob)});
const shaVan=async pad=>{const r=await gh('/contents/'+pad,{mag:[404]});return r.status==404?null:(await r.json()).sha};
async function stuur(pad,item){
 let sha=await lees('sha',pad);const id=pad.replace(/^(data|foto)\//,'').replace(/\.(json|jpg)$/,'');let body={message:(item.op=='del'?'Verwijder ':'Bewaar ')+id};
 if(item.op=='put'){const v=await lees(pad.startsWith('foto/')?'blobs':'docs',id);if(v===undefined)return klaar(pad,item,null);body.content=await b64(v instanceof Blob?v:new Blob([JSON.stringify(v,null,1)]))}
 for(let i=0;;i++){
  if(item.op=='del'&&!sha){sha=await shaVan(pad);if(!sha)return klaar(pad,item,null)}
  const r=await gh('/contents/'+pad,{method:item.op=='del'?'DELETE':'PUT',body:{...body,...(sha?{sha}:{})},mag:[404,409,422]});
  if(r.ok)return klaar(pad,item,item.op=='del'?null:(await r.json()).content.sha);
  if(r.status==404&&item.op=='del')return klaar(pad,item,null);
  if(r.status==404||i==3)throw new GhFout(r.status,r.status==404?'de sleutel mag niet schrijven in deze repository':'GitHub is bezig, probeer het straks opnieuw');
  await new Promise(k=>setTimeout(k,400*i));sha=await shaVan(pad)}}
// uit de wachtrij halen, tenzij er intussen iets nieuws is bewaard
const klaar=(pad,item,sha)=>tx(['rij','sha'],'readwrite',t=>{const s=t.objectStore('sha');sha?s.put(sha,pad):s.delete(pad);const o=t.objectStore('rij'),q=o.get(pad);q.onsuccess=()=>{if(q.result?.s==item.s)o.delete(pad)}});
async function haalOp(){
 const info=await(await gh('')).json(),r=await gh(`/git/trees/${encodeURIComponent(info.default_branch)}?recursive=1`,{mag:[404,409]});if(!r.ok)return;
 const boom=await r.json();if(boom.truncated)throw Error('de repository is te groot om op te halen');
 const daar=new Map(boom.tree.filter(x=>x.type=='blob'&&/^data\/[\w-]+\/[\w-]+\.json$/.test(x.path)).map(x=>[x.path,x.sha])),hier=await alles('sha'),rij=await alles('rij');let anders=false;
 for(const[pad,sha]of daar){if(hier.get(pad)==sha||rij.has(pad))continue;const v=await(await gh('/git/blobs/'+sha,{ruw:true})).text();let d;try{d=JSON.parse(v)}catch{continue}
  await tx(['docs','sha','rij'],'readwrite',t=>{const q=t.objectStore('rij').get(pad);q.onsuccess=()=>{if(q.result)return;t.objectStore('docs').put(d,pad.slice(5,-5));t.objectStore('sha').put(sha,pad)}});anders=true}
 for(const pad of hier.keys())if(pad.startsWith('data/')&&!daar.has(pad)&&!rij.has(pad)){await tx(['docs','sha'],'readwrite',t=>{t.objectStore('docs').delete(pad.slice(5,-5));t.objectStore('sha').delete(pad)});anders=true}
 if(anders)meld()}
let bezig=null,nogEens=false,klok;const straks=(ms=1200)=>{if(!inst.repo)return;clearTimeout(klok);klok=setTimeout(()=>sync().catch(()=>{}),ms)};
function sync(){if(bezig){nogEens=true;return bezig}return bezig=(async()=>{try{toon('Bezig met gelijkzetten');await haalOp();
  const rij=[...await alles('rij')].sort(([a],[b])=>b.startsWith('foto/')-a.startsWith('foto/'));let n=0;for(const[pad,item]of rij){if(rij.length>1)toon(`Bezig met gelijkzetten, ${++n} van ${rij.length}`);await stuur(pad,item)}
  toon('Alles staat veilig in GitHub, laatst gelijkgezet om '+new Date().toLocaleTimeString('nl-NL',{hour:'2-digit',minute:'2-digit'}));vooruit()}
 catch(e){const over=(await alles('rij').catch(()=>new Map())).size;toon(e.status===0?`Geen verbinding.${over?` ${over==1?'1 wijziging wacht':over+' wijzigingen wachten'} op dit apparaat.`:''} Je kunt gewoon doorwerken.`:'Gelijkzetten is niet gelukt: '+e.message,e.status!==0);throw e}
 finally{bezig=null;if(nogEens){nogEens=false;straks()}}})()}
// kleine foto's alvast ophalen, zodat de galerij ook zonder internet werkt
async function vooruit(){for(const[p,d]of await alles('docs'))if(p.startsWith('opnames/')&&d.thumb)try{await haalBlob(d.thumb)}catch{return}}

// ---------- instellingen in Beheer
const $=s=>document.querySelector(s);
function toon(tekst,fout=false){const s=$('#gh-stand');s.textContent=tekst;s.className=fout?'let':'zacht';const m=$('#melding');if(fout){m.textContent=tekst;m.hidden=false;m.dataset.gh=1}else if(m.dataset.gh){m.hidden=true;delete m.dataset.gh}}
function vorm(){const k=!!inst.repo;$('#gh-velden').hidden=k;$('#gh-actief').hidden=!k;$('#gh-naam').textContent=inst.repo}
$('#gh-form').onsubmit=async e=>{e.preventDefault();const repo=$('#gh-repo').value.trim().replace(/^https:\/\/github\.com\//,'').replace(/(\.git)?\/?$/,''),token=$('#gh-token').value.trim();
 if(!/^[\w.-]+\/[\w.-]+$/.test(repo)||!token){toon('Vul de repository in als gebruikersnaam/astro-data, en de toegangssleutel.',true);return}
 const b=$('#gh-koppel');b.disabled=true;localStorage.setItem('gh-repo',repo);localStorage.setItem('gh-token',token);
 try{const i=await(await gh('')).json();if(!i.private)throw Error('deze repository is openbaar. Maak hem privé, want je locatie en foto\'s komen erin');
  if(!await shaVan('logboek.json')){const r=await gh('/contents/logboek.json',{method:'PUT',body:{message:'Start astro-logboek',content:btoa('{"versie":1}')},mag:[404]});if(!r.ok)throw Error('de sleutel mag niet schrijven. Zet Contents op Read and write')}
  await tx(['sha','rij','docs','blobs'],'readwrite',t=>{t.objectStore('sha').clear();const z=t.objectStore('rij');for(const[s,f]of[['docs',k=>`data/${k}.json`],['blobs',k=>`foto/${k}.jpg`]]){const q=t.objectStore(s).getAllKeys();q.onsuccess=()=>q.result.forEach(k=>z.put({op:'put',s:stempel()},f(k)))}});
  $('#gh-token').value='';vorm();navigator.storage?.persist?.();sync().catch(()=>{})}
 catch(x){localStorage.removeItem('gh-repo');localStorage.removeItem('gh-token');toon('Koppelen is niet gelukt: '+x.message,true)}finally{b.disabled=false}};
$('#gh-nu').onclick=()=>sync().catch(()=>{});
$('#gh-los').onclick=()=>{localStorage.removeItem('gh-repo');localStorage.removeItem('gh-token');clearTimeout(klok);vorm();toon('Losgekoppeld. Je gegevens staan nog op dit apparaat en in GitHub.')};
vorm();if(inst.repo)straks(300);else toon('Nog niet gekoppeld: je logboek staat alleen op dit apparaat.');
addEventListener('online',()=>straks(500));document.addEventListener('visibilitychange',()=>{if(!document.hidden)straks(500)});
if('serviceWorker'in navigator)navigator.serviceWorker.register('sw.js').catch(()=>{});
})();
