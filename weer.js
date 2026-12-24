// Weer voor de nacht, van Open-Meteo: KNMI (2 km) met drie andere modellen ernaast
const MODELLEN={knmi_seamless:'KNMI',icon_seamless:'ICON',ecmwf_ifs025:'ECMWF',meteofrance_seamless:'Météo-France'};
// windstoten in km/u: vanaf LET opletten, boven STOP niet fotograferen (streng, want de telescoop staat op een dak)
const WIND={LET:30,STOP:40};
const WEERVARS=['cloud_cover','cloud_cover_low','cloud_cover_mid','cloud_cover_high','visibility','wind_gusts_10m','temperature_2m','dew_point_2m','precipitation'];
// lage bewolking houdt al het licht tegen, dunne hoge sluier maar een deel
const demping=(laag,mid,hoog,totaal)=>[laag,mid,hoog].every(x=>x!=null)?100*(1-(1-laag/100)*(1-.85*mid/100)*(1-.4*hoog/100)):totaal??null;
function verwerkWeer(d){const h=d.hourly,w=(v,m,i)=>h[v+'_'+m]?.[i]??null,gem=a=>{a=a.filter(x=>x!=null);return a.length?a.reduce((x,y)=>x+y,0)/a.length:null};
 return h.time.map((t,i)=>{const per={};for(const m in MODELLEN){const x=demping(w('cloud_cover_low',m,i),w('cloud_cover_mid',m,i),w('cloud_cover_high',m,i),w('cloud_cover',m,i));if(x!=null)per[m]=x}
  const L=Object.entries(per);if(!L.length)return null;const g=L.map(([m])=>m=='knmi_seamless'?2:1),wolk=L.reduce((a,[,x],k)=>a+x*g[k],0)/g.reduce((a,b)=>a+b,0),alle=v=>gem(Object.keys(MODELLEN).map(m=>w(v,m,i)));
  const u={t:t*1000,wolk,per,regen:Math.max(w('precipitation','knmi_seamless',i)??0,alle('precipitation')??0),vlaag:alle('wind_gusts_10m')??0,temp:alle('temperature_2m'),dauw:alle('dew_point_2m'),zicht:w('visibility','knmi_seamless',i)};
  u.mist=u.zicht!=null&&u.zicht<1000;u.nat=u.regen>=.1;u.staat=u.nat||u.mist||u.vlaag>WIND.STOP||u.wolk>55?0:u.wolk>25||u.vlaag>WIND.LET?1:2;return u}).filter(Boolean)}
// oordeel over het donkere deel van een nacht
function oordeelNacht(uren,D,nu=Date.now()){
 if(!D)return{kan:0,titel:'Nee',tekst:'Het wordt deze nacht niet volledig donker.',uren:[]};
 const N=uren.filter(u=>u.t>D.van-36e5&&u.t<D.tot&&u.t+36e5>nu);if(!N.length)return null;
 const reeks=min=>{let b=[],c=[];for(const u of N){if(u.staat>=min)c.push(u);else c=[];if(c.length>b.length)b=c}return b};
 let goed=reeks(2),half=reeks(1),kan=goed.length>=2?2:half.length>=2?1:0,b=kan==2?goed:half;
 const ms=Object.keys(MODELLEN).filter(m=>N.some(u=>m in u.per)),eens=kan?ms.filter(m=>b.filter(u=>(u.per[m]??100)<=40).length>=b.length/2).length:ms.filter(m=>N.filter(u=>(u.per[m]??100)>55).length>=N.length/2).length;
 if(kan==2&&eens<ms.length/2)kan=1;
 const gem=N.reduce((a,u)=>a+u.wolk,0)/N.length,natte=N.filter(u=>u.nat).length,mist=N.filter(u=>u.mist).length,vlaag=Math.max(...N.map(u=>u.vlaag)),dauw=Math.min(...N.map(u=>u.temp!=null&&u.dauw!=null?u.temp-u.dauw:99));
 const helder=N.filter(u=>u.wolk<=55).length,reden=helder<2?'het is te bewolkt':natte>N.length/2?'er valt te veel regen':mist>N.length/2?'er hangt mist':N.filter(u=>u.vlaag>WIND.STOP).length>N.length/3?'het waait te hard':'het klaart niet lang genoeg op';
 const van=b.length&&Math.max(b[0].t,D.van),tot=b.length&&Math.min(b.at(-1).t+36e5,D.tot);
 return{kan,titel:['Nee','Misschien','Ja'][kan],van,tot,reden,gem,natte,mist,vlaag,dauw,eens,modellen:ms.length,uren:N}}
// gemiddelde bewolking tijdens een tijdvak
const wolkTussen=(uren,van,tot)=>{const l=uren.filter(u=>u.t+36e5>van&&u.t<tot);return l.length?l.reduce((a,u)=>a+u.wolk,0)/l.length:null};
async function haalWeer(p){const sleutel=p.lat+','+p.lon;let oud=null;try{oud=JSON.parse(localStorage.getItem('weer'));if(oud?.sleutel!=sleutel)oud=null}catch{}
 if(oud&&Date.now()-oud.op<18e5)return{op:oud.op,uren:verwerkWeer(oud.d)};
 try{const r=await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${p.lat}&longitude=${p.lon}&hourly=${WEERVARS}&models=${Object.keys(MODELLEN)}&timeformat=unixtime&forecast_days=8`,{signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('fout '+r.status);
  const d=await r.json(),op=Date.now(),uren=verwerkWeer(d);if(!uren.length)throw Error('geen gegevens');try{localStorage.setItem('weer',JSON.stringify({sleutel,op,d}))}catch{}return{op,uren}}
 catch(e){if(oud&&Date.now()-oud.op<432e5)return{op:oud.op,uren:verwerkWeer(oud.d),oud:true};throw e}}
