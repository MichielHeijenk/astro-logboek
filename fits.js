// FITS lezen: alleen de header, of ook de pixels voor een voorbeeld
async function leesHeader(file){const H={};let off=0,klaar=false;
 while(!klaar&&off<file.size&&off<2880*60){const s=new TextDecoder('latin1').decode(await file.slice(off,off+2880).arrayBuffer());
  if(!off&&!s.startsWith('SIMPLE'))throw Error('Dit is geen geldig FITS-bestand');
  for(let i=0;i<2880;i+=80){const k=s.slice(i,i+8).trim();if(k=='END'){klaar=true;break}
   if(s[i+8]!='='||k in H)continue;let v=s.slice(i+10,i+80);const q=v.match(/^\s*'((?:[^']|'')*)'/);
   if(q)v=q[1].replace(/''/g,"'").trim();else{v=v.split('/')[0].trim();v=v=='T'?true:v=='F'?false:v!==''&&!isNaN(v.replace(/D/i,'E'))?+v.replace(/D/i,'E'):v}H[k]=v}
  off+=2880}
 if(!klaar)throw Error('De header van dit bestand is niet compleet');H._data=off;return H}
// Auto-stretch per kleurkanaal, zoals Siril en PixInsight dat doen (mediaan en MAD)
function stretch(a,schaal){const s=[];const st=Math.max(1,Math.floor(a.length/50000));for(let i=0;i<a.length;i+=st)if(isFinite(a[i]))s.push(a[i]/schaal);
 s.sort((x,y)=>x-y);const med=s[s.length>>1]||0,mad=s.map(x=>Math.abs(x-med)).sort((x,y)=>x-y)[s.length>>1]*1.4826||1e-4;
 const lo=Math.max(0,med-2.8*mad),m=Math.min(1,Math.max(1e-6,(med-lo)/(1-lo))),B=.18,mt=(B-1)*m/((2*B-1)*m-B);
 return v=>{const x=Math.min(1,Math.max(0,(v/schaal-lo)/(1-lo)));return 255*(mt-1)*x/((2*mt-1)*x-mt)}}
async function fitsBeeld(file,H,recht=false){let w=H.NAXIS1,h=H.NAXIS2;const n=H.NAXIS>2?H.NAXIS3:1,bp=H.BITPIX,by=Math.abs(bp)/8;
 if(!w||!h||w*h>4e7||![8,16,32,-32,-64].includes(bp))return null;
 const buf=await file.slice(H._data,H._data+w*h*n*by).arrayBuffer();if(buf.byteLength<w*h*n*by)return null;
 const dv=new DataView(buf),z=H.BZERO||0,sc=H.BSCALE||1,N=w*h;
 const get=bp==8?i=>dv.getUint8(i):bp==16?i=>dv.getInt16(i*2):bp==32?i=>dv.getInt32(i*4):bp==-32?i=>dv.getFloat32(i*4):i=>dv.getFloat64(i*8);
 let ch=[];
 if(n>=3)for(let c=0;c<3;c++){const a=new Float32Array(N);for(let i=0;i<N;i++)a[i]=get(c*N+i)*sc+z;ch.push(a)}
 else{const a=new Float32Array(N);for(let i=0;i<N;i++)a[i]=get(i)*sc+z;const p=String(H.BAYERPAT||'').trim();
  if(/^[RGB]{4}$/.test(p)){const W=w>>1,Hh=h>>1;ch=[0,1,2].map(()=>new Float32Array(W*Hh));const tel=[0,0,0];for(const c of p)tel['RGB'.indexOf(c)]++;
   for(let y=0;y<Hh;y++)for(let x=0;x<W;x++)for(let k=0;k<4;k++){const c='RGB'.indexOf(p[k]);ch[c][y*W+x]+=a[(2*y+(k>>1))*w+2*x+(k&1)]/tel[c]}w=W;h=Hh}
  else ch=[a,a,a]}
 let mx=0;for(let i=0;i<ch[0].length;i+=7)mx=Math.max(mx,ch[0][i],ch[1][i],ch[2][i]);
 const schaal=mx<=1.5?Math.max(1,mx):mx<=255&&bp==8?255:Math.max(65535,mx),f=ch.map(a=>recht?v=>255*v/schaal:stretch(a,schaal));
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),im=g.createImageData(w,h),om=!/TOP/i.test(H.ROWORDER||'');
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){const i=(om?h-1-y:y)*w+x,j=(y*w+x)*4;im.data[j]=f[0](ch[0][i]);im.data[j+1]=f[1](ch[1][i]);im.data[j+2]=f[2](ch[2][i]);im.data[j+3]=255}
 g.putImageData(im,0,0);return c}
const normId=s=>{s=String(s||'').trim();const m=s.replace(/_/g,' ').match(/^(M|NGC|IC|C|SH ?2|B|LDN|LBN|VDB)[\s-]*0*(\d+)([A-Z]?)\b/i);if(!m)return/^(unknown|onbekend)?$/i.test(s)?'':s;
 const p=m[1].toUpperCase().replace(' ','');return p+(p=='SH2'?'-':'')+m[2]+m[3].toUpperCase()};
const ALIAS={'NGC224':'M31','NGC598':'M33','NGC1976':'M42','NGC884':'NGC869','NGC2238':'NGC2237','NGC2239':'NGC2237','NGC2244':'NGC2237','NGC6995':'NGC6992','B33':'IC434','C20':'NGC7000','C49':'NGC2237','SH2-142':'NGC7380','C14':'NGC869','C33':'NGC6992','C34':'NGC6960'};
// dichtstbijzijnde catalogusobject binnen 0,7 graad
const raad=(ra,dec)=>{if(ra==null||dec==null)return'';const b=CAT.map(o=>[afstand(o,{ra,dec}),o]).sort((a,b)=>a[0]-b[0])[0];return b[0]<.7?b[1].id:''};
// Header + bestandsnaam -> gegevens van een opname
function uitHeader(H,naam=''){const getal=(...k)=>{for(const x of k){const v=parseFloat(H[x]);if(isFinite(v))return v}return null};
 const fn=naam.match(/(?:Stacked|Mosaic|DSO_Stacked)_(\d+)_(.+?)_([\d.]+)s/i);
 let obj=normId(H.OBJECT||fn?.[2]);obj=ALIAS[obj]||obj;const ra=getal('RA','CRVAL1'),dec=getal('DEC','CRVAL2');
 let geraden=false;if(!obj){obj=raad(ra,dec);geraden=!!obj}
 const exp=getal('EXPTIME','EXPOSURE')??(+fn?.[3]||null),aantal=getal('STACKCNT')??(+fn?.[1]||1);
 let d=String(H['DATE-OBS']||'').trim();if(d&&!/Z|[+-]\d\d:?\d\d$/.test(d))d+=d.includes('T')?'Z':'T00:00:00Z';const t=Date.parse(d.replace(/(\.\d{3})\d+/,'$1'));
 const lat=getal('SITELAT'),lon=getal('SITELONG'),rond=x=>x==null?null:Math.round(x*100)/100;
 const totaal=getal('LIVETIME')??(exp?exp*aantal:null),jd=x=>Math.round((x-2440587.5)*864e5),b=getal('EXPSTART'),e=getal('EXPEND');
 // Siril bewaart begin en einde; een stapel uit de Seestar-app krijgt alleen het tijdstip waarop hij klaar was
 let tijd={start:isFinite(t)?t:null};if(b>2.4e6&&e>b&&b%1&&e%1&&e-b<30)tijd={start:jd(b),eind:jd(e)};else tijd=herstelTijd({...tijd,totaal,bestand:naam});
 return{obj,geraden,ra,dec,exp,aantal,totaal,start:tijd.start,eind:tijd.eind??null,geschat:!!tijd.geschat,filter:String(H.FILTER||'').trim(),lat:rond(lat),lon:rond(lon),temp:getal('CCD-TEMP'),gain:getal('GAIN'),toestel:String(H.INSTRUME||H.TELESCOP||'').trim(),los:H.STACKCNT==null&&!fn}}
// TIFF (8 of 16 bit, of 32 bit kommagetallen; ongecomprimeerd of Deflate), zoals Siril en GraXpert die maken
async function tiffBeeld(file){const buf=await file.arrayBuffer(),d=new DataView(buf),le=d.getUint16(0)==0x4949,u2=o=>d.getUint16(o,le),u4=o=>d.getUint32(o,le);
 if(![0x4949,0x4d4d].includes(d.getUint16(0))||u2(2)!=42)throw Error('dit is geen TIFF die ik kan lezen');
 const T={},ifd=u4(4);for(let i=0,n=u2(ifd);i<n;i++){const o=ifd+2+i*12,ty=u2(o+2),c=u4(o+4),b={1:1,3:2,4:4}[ty];if(!b||c>1e6)continue;const p=b*c<=4?o+8:u4(o+8);T[u2(o)]=Array.from({length:c},(_,k)=>b==1?d.getUint8(p+k):b==2?u2(p+2*k):u4(p+4*k))}
 const een=(t,v)=>T[t]?.[0]??v,w=een(256),h=een(257),bits=een(258,8),comp=een(259,1),n=een(277,1),rij=Math.min(h,een(278,h)),vlak=een(284,1)==2,pred=een(317,1),fl=een(339,1)==3,B=bits/8;
 if(!w||!h||w*h>6e7||!T[273]||!T[279]||T[322]||![1,8,32946].includes(comp)||!(bits==8||bits==16||bits==32&&fl)||pred>2||(pred==2&&bits==32))throw Error('deze TIFF-variant wordt niet ondersteund, bewaar de foto als JPG of PNG');
 const c=document.createElement('canvas');c.width=w;c.height=h;const g=c.getContext('2d'),im=g.createImageData(w,h),P=im.data,per=vlak?1:n,inv=een(262)==0;P.fill(255);
 const perVlak=Math.ceil(h/rij);
 for(let s=0;s<T[273].length;s++){let b=buf.slice(T[273][s],T[273][s]+T[279][s]);if(comp!=1)b=await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('deflate'))).arrayBuffer();
  const v=new DataView(b),kan=vlak?Math.floor(s/perVlak):0,y0=(vlak?s%perVlak:s)*rij;if(kan>2)break;
  for(let y=y0;y<Math.min(h,y0+rij);y++){const vor=new Array(per).fill(0);for(let x=0;x<w;x++)for(let k=0;k<per;k++){const q=(((y-y0)*w+x)*per+k)*B;if(q+B>b.byteLength)break;let a=bits==8?v.getUint8(q):bits==16?v.getUint16(q,le):v.getFloat32(q,le);
   if(pred==2)a=vor[k]=(vor[k]+a)&(bits==8?255:65535);a=bits==8?a:bits==16?a/257:a*255;if(inv)a=255-a;const i=(y*w+x)*4;if(n<3){if(!k&&!kan)P[i]=P[i+1]=P[i+2]=a}else if(k+kan<3)P[i+k+kan]=a}}}
 g.putImageData(im,0,0);return c}
// een (bewerkte) foto openen zoals hij is, zonder extra stretch
async function leesFoto(file){if(/\.tiff?$/i.test(file.name))return tiffBeeld(file);
 if(/\.(fits?|fts)$/i.test(file.name)){const c=await fitsBeeld(file,await leesHeader(file),true);if(!c)throw Error('dit FITS-bestand bevat geen leesbaar beeld');return c}
 try{return await createImageBitmap(file)}catch{throw Error('dit fototype kan niet worden gelezen, gebruik JPG, PNG of TIFF')}}
// object raden uit een bestandsnaam, bijvoorbeeld IC405_bewerkt.jpg of orionnevel.png
const uitNaam=s=>{const m=s.match(/(?:^|[^a-z])(M|NGC|IC|SH ?2)[\s_-]*0*(\d+)/i);if(m){const n=normId(m[1]+' '+m[2]);return ALIAS[n]||n}const l=s.toLowerCase().replace(/[^a-zë]/g,'');return CAT.find(o=>o.naam&&l.includes(o.naam.toLowerCase().replace(/[^a-zë]/g,'')))?.id||''};
// begintijd van een Seestar-stapel schatten: eindtijd min de belichting
const herstelTijd=o=>o.eind==null&&o.start&&o.totaal>0&&/^(DSO_)?(Stacked|Mosaic)_/i.test(o.bestand||'')?{...o,start:o.start-o.totaal*1000,eind:o.start,geschat:true}:o;
