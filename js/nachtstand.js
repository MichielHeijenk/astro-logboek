// Rode nachtstand. Laadt als eerste en als gewoon script, zodat het scherm nooit even fel oplicht.
(() => {
  const OPSLAG = 'nachtstand';
  let aan = false;
  try {
    aan = localStorage.getItem(OPSLAG) === '1';
  } catch {
    // zonder opslag begint de app gewoon in kleur
  }
  function zet() {
    document.documentElement.classList.toggle('rood', aan);
    document.querySelector('meta[name=theme-color]').content = aan ? '#080000' : '#0c2a31';
    const knop = document.getElementById('b-rood');
    if (!knop) return;
    knop.setAttribute('aria-pressed', String(aan));
    knop.title = aan ? 'Nachtstand uitzetten' : 'Rode nachtstand aanzetten';
  }
  zet();
  addEventListener('DOMContentLoaded', () => {
    zet();
    document.getElementById('b-rood').onclick = () => {
      aan = !aan;
      try {
        localStorage.setItem(OPSLAG, aan ? '1' : '0');
      } catch {
        // de keuze geldt dan alleen nu
      }
      zet();
    };
  });
})();
