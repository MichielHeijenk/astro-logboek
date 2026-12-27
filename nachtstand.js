// Rode nachtstand: laadt als eerste, zodat het scherm nooit even fel oplicht
(()=>{const h=document.documentElement;let aan=false;try{aan=localStorage.getItem('nachtstand')=='1'}catch{}
const zet=()=>{h.classList.toggle('rood',aan);const m=document.querySelector('meta[name=theme-color]');if(m)m.content=aan?'#080000':'#0c2a31';const b=document.getElementById('b-rood');if(b){b.setAttribute('aria-pressed',String(aan));b.title=aan?'Nachtstand uitzetten':'Rode nachtstand aanzetten'}};
zet();addEventListener('DOMContentLoaded',()=>{zet();document.getElementById('b-rood').onclick=()=>{aan=!aan;try{localStorage.setItem('nachtstand',aan?'1':'0')}catch{}zet()}})})();
