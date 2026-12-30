'use strict';
(() => {
  const paneel = document.getElementById('led');
  if (!paneel) return;
  const aan = document.getElementById('ledAan'), tint = document.getElementById('ledTint'), fout = document.getElementById('ledFout');
  let huizen = [], bezig = false, wachtend = false, laatsteActie = 0;
  const doel = () => paneel.querySelector('input[name=leddoel]:checked').value;
  const gekozen = () => huizen.filter(h => doel() === 'beide' || h.id === doel());

  // dezelfde grenzen als in de ESP32 (leds.cpp)
  function lucht(id) {
    const bron = typeof gegevens !== 'undefined' ? gegevens : (typeof data !== 'undefined' ? data : null);   // uit dashboard.js
    const huis = bron ? bron.houses.find(h => h.id === id) : null;
    const v = huis && huis.latest && huis.age_seconds < 300 ? huis.latest.eco2 : null;
    if (v === null || v === undefined) return ['#304357', 'nog geen luchtmeting'];
    if (v < 800) return ['#00d050', 'goede luchtkwaliteit'];
    if (v <= 1200) return ['#ff8c1a', 'middelmatige luchtkwaliteit'];
    return ['#ff2b2b', 'slechte luchtkwaliteit'];
  }
  function toonHuizen() {
    huizen.forEach(h => {
      const li = [...paneel.querySelectorAll('.led-huizen li')].find(x => x.dataset.id === h.id);
      const [kleur, tekst] = h.handmatig ? [`hsl(${h.tint},100%,50%)`, 'zelf gekozen kleur'] : lucht(h.id);
      li.querySelector('circle').setAttribute('fill', kleur);
      li.querySelector('.led-tekst').textContent = tekst + (h.verbonden ? '' : ' (ledstrip niet verbonden)');
    });
  }
  function toonBediening() {
    const g = gekozen();
    if (!g.length) return;
    aan.checked = g.every(h => h.handmatig);
    tint.disabled = !aan.checked;
    tint.value = (g.find(h => h.handmatig) || g[0]).tint;
  }
  async function vraag(opties) {
    const r = await fetch('led.php', {cache: 'no-store', credentials: 'same-origin', ...opties});
    const j = await r.json();
    if (!r.ok || !j.ok) throw new Error(j.error || 'HTTP ' + r.status);
    fout.hidden = true;
    return j.huizen;
  }
  function meld(e) { fout.textContent = e.message || 'Geen verbinding met de site.'; fout.hidden = false; }

  // Tijdens het schuiven: hoogstens 1 opdracht tegelijk, en altijd eindigen met de laatste stand.
  async function stuur() {
    laatsteActie = Date.now();
    if (bezig) { wachtend = true; return; }
    bezig = true;
    try {
      do {
        wachtend = false;
        const body = new URLSearchParams({csrf: paneel.dataset.csrf, doel: doel(), handmatig: aan.checked ? '1' : '0', tint: tint.value});
        const nieuw = await vraag({method: 'POST', body});
        if (!wachtend) { huizen = nieuw; toonHuizen(); }
        await new Promise(k => setTimeout(k, 200));
      } while (wachtend);
    } catch (e) { meld(e); }
    bezig = false;
  }
  function direct() {                       // meteen tonen, niet op de server wachten
    gekozen().forEach(h => { h.handmatig = aan.checked; h.tint = Number(tint.value); });
    tint.disabled = !aan.checked;
    toonHuizen(); stuur();
  }
  async function ververs() {
    if (document.hidden || bezig) return;
    const start = Date.now();
    try {
      const nieuw = await vraag({});
      if (bezig || laatsteActie > start) return;      // ondertussen zelf iets veranderd
      huizen = nieuw; toonHuizen();
      if (Date.now() - laatsteActie > 1500) toonBediening();
    } catch (e) { meld(e); }
  }
  aan.addEventListener('change', direct);
  tint.addEventListener('input', direct);
  paneel.querySelectorAll('input[name=leddoel]').forEach(r => r.addEventListener('change', toonBediening));
  document.addEventListener('visibilitychange', ververs);
  ververs(); setInterval(ververs, 5000);
})();
