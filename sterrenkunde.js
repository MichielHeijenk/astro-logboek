// Eenvoudige sterrenkunde (nauwkeurig tot enkele tienden van een graad: ruim genoeg om te plannen)
const R=Math.PI/180,sin=x=>Math.sin(x*R),cos=x=>Math.cos(x*R),mod=(a,n)=>((a%n)+n)%n;
const dagen=t=>t/864e5+2440587.5-2451545;
const lst=(t,lon)=>mod(280.46061837+360.98564736629*dagen(t)+lon,360);
const ecl=(l,b)=>{const e=23.439;return{ra:mod(Math.atan2(sin(l)*cos(e)-Math.tan(b*R)*sin(e),cos(l))/R,360),dec:Math.asin(sin(b)*cos(e)+cos(b)*sin(e)*sin(l))/R}};
const zonL=d=>{const g=357.529+.98560028*d;return 280.459+.98564736*d+1.915*sin(g)+.02*sin(2*g)};
const zon=t=>ecl(zonL(dagen(t)),0);
function maan(t){const d=dagen(t),L=218.316+13.176396*d,M=134.963+13.064993*d,F=93.272+13.22935*d,D=297.85+12.190749*d,g=357.529+.98560028*d;
 const l=L+6.289*sin(M)+1.274*sin(2*D-M)+.658*sin(2*D)+.214*sin(2*M)-.186*sin(g)-.114*sin(2*F),b=5.128*sin(F)+.281*sin(M+F)+.278*sin(M-F);
 const zl=zonL(d);return{...ecl(l,b),licht:(1-cos(b)*cos(l-zl))/2,wassend:mod(l-zl,360)<180}}
const hoogte=(o,t,p)=>Math.asin(sin(o.dec)*sin(p.lat)+cos(o.dec)*cos(p.lat)*cos(lst(t,p.lon)-o.ra))/R;
const afstand=(a,b)=>Math.acos(Math.min(1,Math.max(-1,sin(a.dec)*sin(b.dec)+cos(a.dec)*cos(b.dec)*cos(a.ra-b.ra))))/R;
// donkere uren tussen lokale middag en de volgende middag: zon lager dan -18 graden. Duurt dat korter dan
// anderhalf uur (rond de zomer), dan de uren met de zon lager dan -12 graden: een grijze nacht
function donker(dag,p){const a=new Date(dag);a.setHours(12,0,0,0);const V=(g,H)=>{let van=null,tot=null;H.forEach(([t,h])=>{if(h<g){van??=t;tot=t}});return van?{van,tot}:null};
 const H=Array.from({length:289},(_,i)=>{const t=+a+i*3e5;return[t,hoogte(zon(t),t,p)]}),D=V(-18,H);if(D&&D.tot-D.van>=54e5)return D;const G=V(-12,H);return G?{...G,grijs:true}:D}
// windrichting van een object: 0 = noord, 90 = oost
const azimut=(o,t,p)=>{const H=lst(t,p.lon)-o.ra;return mod(Math.atan2(-sin(H)*cos(o.dec),sin(o.dec)*cos(p.lat)-cos(o.dec)*sin(p.lat)*cos(H))/R,360)};
// eigen horizon: hoogtes in graden, gelijk verdeeld over de windrichtingen vanaf noord
let HORIZON=null;
const horizonBij=az=>{if(!HORIZON)return 0;const n=HORIZON.length,x=mod(az,360)/360*n,i=Math.floor(x);return HORIZON[i%n]*(1-x+i)+HORIZON[(i+1)%n]*(x-i)};
// laagste bruikbare hoogte: 30 graden, of 25 als bekend is wat er in de weg staat (met 2 graden marge)
const minHoogte=az=>HORIZON?Math.max(25,horizonBij(az)+2):30;
// komt een object ooit vrij en hoog genoeg te staan op deze plek?
const haalbaar=(o,p)=>{for(let H=-180;H<180;H+=3){const h=Math.asin(sin(o.dec)*sin(p.lat)+cos(o.dec)*cos(p.lat)*cos(H))/R,az=mod(Math.atan2(-sin(H)*cos(o.dec),sin(o.dec)*cos(p.lat)-cos(o.dec)*sin(p.lat)*cos(H))/R,360);if(h>=minHoogte(az))return true}return false};
// opkomst en ondergang van de maan tussen twee middagen
function maanTijden(dag,p){const a=new Date(dag);a.setHours(12,0,0,0);let op=null,onder=null,vorig=null;for(let t=+a;t<=+a+864e5;t+=3e5){const h=hoogte(maan(t),t,p);if(vorig!=null){if(vorig<0&&h>=0)op??=t;if(vorig>=0&&h<0)onder??=t}vorig=h}return{op,onder}}
