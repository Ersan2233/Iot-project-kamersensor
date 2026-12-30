
"use strict";

// ============================================
// SENSORSTATION - DASHBOARD VOOR TWEE HUIZEN
// Passend bij jouw bestaande index.php
// ============================================

const $ = id => document.getElementById(id);
const SVG = "http://www.w3.org/2000/svg";

const KLEUREN = {
  "esp32-1": "#5bd6df",
  "esp32-2": "#f4bb79"
};

const METRIEKEN = {
  temperature: {
    veld: "temperatuur",
    eenheid: "°C",
    decimalen: 2
  },
  light: {
    veld: "licht",
    eenheid: "lux",
    decimalen: 1
  },
  eco2: {
    veld: "eco2",
    eenheid: "ppm",
    decimalen: 0
  }
};

const datumFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit"
});

const tijdFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  hour: "2-digit",
  minute: "2-digit"
});

let gegevens = null;
let ontvangenOp = 0;
let bezig = false;

// ============================================
// HULPFUNCTIES
// ============================================

function zetTekst(id, waarde) {
  const element = $(id);
  if (element) element.textContent = waarde;
}

function getal(waarde, decimalen = 0) {
  if (
    waarde === null ||
    waarde === undefined ||
    waarde === "" ||
    !Number.isFinite(Number(waarde))
  ) {
    return "--";
  }

  return Number(waarde).toLocaleString("nl-BE", {
    minimumFractionDigits: decimalen,
    maximumFractionDigits: decimalen
  });
}

function datum(tijd) {
  return datumFormatter.format(Number(tijd) * 1000);
}

function geleden(seconden) {
  const s = Math.max(0, Math.floor(seconden));

  if (s < 60) return `${s} seconden geleden`;
  if (s < 3600) return `${Math.floor(s / 60)} minuten geleden`;
  if (s < 86400) return `${Math.floor(s / 3600)} uur geleden`;

  return `${Math.floor(s / 86400)} dagen geleden`;
}

function maakSVG(type, attributen = {}, inhoud = null) {
  const element = document.createElementNS(SVG, type);

  for (const [naam, waarde] of Object.entries(attributen)) {
    element.setAttribute(naam, String(waarde));
  }

  if (inhoud !== null) element.textContent = inhoud;

  return element;
}

function zichtbareHuizen() {
  return new Set(
    Array.from(document.querySelectorAll(".toggle:checked"))
      .map(element => element.value)
  );
}

// ============================================
// WONINGKAARTEN
// ============================================

function vernieuwKaarten() {
  if (!gegevens || !Array.isArray(gegevens.houses)) return;

  let recent = 0;

  gegevens.houses.forEach((huis, index) => {
    const nummer = index + 1;
    const meting = huis.latest;

    if (!meting) {
      zetTekst("temp" + nummer, "--");
      zetTekst("light" + nummer, "--");
      zetTekst("eco" + nummer, "--");
      zetTekst("status" + nummer, "Wachten");
      zetTekst("quality" + nummer, "Nog geen metingen ontvangen.");
      zetTekst("last" + nummer, "Laatste meting: --");
      return;
    }

    zetTekst("temp" + nummer, getal(meting.temperatuur, 2));
    zetTekst("light" + nummer, getal(meting.licht, 1));
    zetTekst("eco" + nummer, getal(meting.eco2));

    const ouderdom =
      Math.max(0, Number(huis.age_seconds || 0)) +
      Math.max(0, (Date.now() - ontvangenOp) / 1000);

    const isRecent = ouderdom < 180;

    if (isRecent) recent++;

    const status = $("status" + nummer);

    if (status) {
      status.textContent = isRecent
        ? "Recent ontvangen"
        : "Geen recente data";

      status.className = "status" +
        (isRecent ? " recent" : " stale");
    }

    zetTekst(
      "last" + nummer,
      "Laatste meting: " +
        datum(meting.received_at) +
        " · " +
        geleden(ouderdom)
    );

    let melding = "";

    if (meting.is_test !== null && Number(meting.is_test) === 1) {
      melding = "TESTWAARDEN - geen echte sensormetingen";
    } else if (meting.is_test === null) {
      melding = "Bron van deze meting onbekend";
    } else if (meting.ens_status === null) {
      melding = "ENS160-status niet beschikbaar";
    } else {
      switch (Number(meting.ens_status)) {
        case 0:
          melding = "ENS160 werkt normaal";
          break;
        case 1:
        case 2:
          melding = "ENS160 warmt op / initialiseert";
          break;
        case 3:
          melding = "ENS160 geeft ongeldige data";
          break;
        default:
          melding = "ENS160-status onbekend";
      }
    }

    if (
      meting.temperatuur === null ||
      meting.licht === null ||
      meting.eco2 === null
    ) {
      melding += " · Een of meer sensorwaarden ontbreken";
    }

    zetTekst("quality" + nummer, melding);
  });

  zetTekst("onlineCount", `${recent} / 2`);
}

// ============================================
// GRAFIEKEN
// ============================================

// Vanaf deze waarde is ventileren verstandig (richtlijn voor binnenlucht).
const VENTILEER_PPM = 1200;

const tijdzoneFormatter = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/Brussels",
  hourCycle: "h23",
  year: "numeric",
  month: "numeric",
  day: "numeric",
  hour: "numeric",
  minute: "numeric",
  second: "numeric"
});

const asDagFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  weekday: "short",
  day: "numeric",
  month: "numeric"
});

const asMaandFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  month: "short",
  year: "numeric"
});

const tipFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  weekday: "short",
  day: "numeric",
  month: "short",
  hour: "2-digit",
  minute: "2-digit"
});

// Per grafiek: wat er getekend is, zodat aanwijzen snel gaat.
const grafieken = {};

function maakHTML(type, klasse, tekst) {
  const element = document.createElement(type);
  if (klasse) element.className = klasse;
  if (tekst !== undefined) element.textContent = tekst;
  return element;
}

// Verschil in seconden tussen Belgische tijd en UTC.
function tijdzoneVerschil(tijd) {
  const d = {};
  for (const deel of tijdzoneFormatter.formatToParts(tijd * 1000)) {
    d[deel.type] = Number(deel.value);
  }
  return Date.UTC(d.year, d.month - 1, d.day, d.hour, d.minute, d.second) / 1000 -
    Math.floor(tijd);
}

// Ronde stappen op de Y-as: 1, 2, 2,5 of 5 (x 10, 100 ...).
function rondeStap(bereik, aantal) {
  const ruw = bereik / aantal;
  const macht = Math.pow(10, Math.floor(Math.log10(ruw)));
  const factor = [1, 2, 2.5, 5, 10].find(f => f * macht >= ruw * 0.999);
  return factor * macht;
}

// Ronde tijdstippen op de X-as: hele uren, middernacht of begin van de maand.
function tijdstippen(start, einde, maximum) {
  const stappen = [
    300, 600, 900, 1800, 3600, 7200, 10800, 21600, 43200,
    86400, 172800, 345600, 604800, 1209600
  ];
  const stap = stappen.find(s => (einde - start) / s <= maximum);
  const lijst = [];

  if (!stap) {
    const maanden = (einde - start) / 2629800;
    const sprong = [1, 2, 3, 6, 12, 24, 60].find(s => maanden / s <= maximum) || 120;
    const begin = new Date(start * 1000);
    for (let m = 0; m < 1300; m += 1) {
      const utc = Date.UTC(begin.getUTCFullYear(), m, 1) / 1000;
      const tijd = utc - tijdzoneVerschil(utc);
      if (tijd > einde) break;
      if (tijd >= start && m % sprong === 0) {
        lijst.push({ tijd, label: asMaandFormatter.format(tijd * 1000) });
      }
    }
    return lijst;
  }

  let lokaal = Math.ceil((start + tijdzoneVerschil(start)) / stap) * stap;

  for (let i = 0; i < 60; i++, lokaal += stap) {
    const tijd = lokaal - tijdzoneVerschil(lokaal - tijdzoneVerschil(lokaal));
    if (tijd > einde) break;
    if (tijd < start) continue;
    const middernacht = lokaal % 86400 === 0;
    lijst.push({
      tijd,
      middernacht: middernacht && stap < 86400,
      label: middernacht
        ? asDagFormatter.format(tijd * 1000)
        : tijdFormatter.format(tijd * 1000)
    });
  }

  return lijst;
}

function tijdvakTekst(seconden) {
  if (seconden < 3600) return `${Math.round(seconden / 60)} minuten`;
  if (seconden < 86400) {
    return seconden === 3600 ? "uur" : `${Math.round(seconden / 3600)} uur`;
  }
  return seconden === 86400 ? "dag" : `${Math.round(seconden / 86400)} dagen`;
}

function puntenVan(huis, veld, tijdvak) {
  const geldig = waarde =>
    waarde !== null && waarde !== undefined && Number.isFinite(Number(waarde));

  return (huis.series || [])
    .filter(punt => geldig(punt[veld]) && Number.isFinite(Number(punt.t)))
    .map(punt => ({
      tijd: Number(punt.t) + tijdvak / 2,
      waarde: Number(punt[veld]),
      min: Number(geldig(punt[veld + "_min"]) ? punt[veld + "_min"] : punt[veld]),
      max: Number(geldig(punt[veld + "_max"]) ? punt[veld + "_max"] : punt[veld]),
      aantal: Number(punt.aantal || 1)
    }))
    .sort((a, b) => a.tijd - b.tijd);
}

// Gemiddelde, laagste en hoogste per huis, boven de grafiek.
function tekenCijfers(naam, reeksen) {
  const vak = $("stats-" + naam);
  if (!vak) return;

  const { eenheid, decimalen } = METRIEKEN[naam];
  const cijfers = Math.min(decimalen, 1);

  vak.replaceChildren(...reeksen.map(({ huis, punten }) => {
    const rij = maakHTML("div", "stat");
    const kop = maakHTML("span", "stat-huis");
    kop.append(
      maakHTML("span", "dot " + (huis.id === "esp32-1" ? "a" : "b")),
      document.createTextNode(huis.name)
    );
    rij.append(kop);

    if (!punten.length) {
      rij.append(maakHTML("span", "stat-leeg", "geen metingen in deze periode"));
      return rij;
    }

    const totaal = punten.reduce((som, p) => som + p.aantal, 0);
    const gemiddelde =
      punten.reduce((som, p) => som + p.waarde * p.aantal, 0) / totaal;

    [
      ["Gemiddeld", gemiddelde],
      ["Laagste", Math.min(...punten.map(p => p.min))],
      ["Hoogste", Math.max(...punten.map(p => p.max))]
    ].forEach(([label, waarde]) => {
      const cel = maakHTML("span", "stat-cel");
      cel.append(
        maakHTML("small", "", label),
        maakHTML("strong", "", `${getal(waarde, cijfers)} ${eenheid}`)
      );
      rij.append(cel);
    });

    return rij;
  }));
}

function tekenGrafiek(naam) {
  const svg = $("graph-" + naam);

  if (!svg || !gegevens) return;

  const { veld, decimalen } = METRIEKEN[naam];
  const zichtbaar = zichtbareHuizen();
  const tijdvak = Number(gegevens.bucket_seconds || 60);

  const reeksen = gegevens.houses
    .filter(huis => zichtbaar.has(huis.id))
    .map(huis => ({ huis, punten: puntenVan(huis, veld, tijdvak) }));

  svg.replaceChildren();
  delete grafieken[naam];
  tekenCijfers(naam, reeksen);

  // Op ware grootte tekenen: zo blijft tekst ook op een gsm leesbaar.
  const breedte = Math.max(280, Math.round(svg.getBoundingClientRect().width) || 800);
  const hoogte = breedte < 560 ? 230 : 290;
  const links = 52;
  const rechts = 16;
  const boven = 22;
  const onder = 30;
  const plotBreedte = breedte - links - rechts;
  const plotHoogte = hoogte - boven - onder;

  svg.setAttribute("viewBox", `0 0 ${breedte} ${hoogte}`);

  const alle = reeksen.flatMap(reeks => reeks.punten);

  if (!alle.length) {
    svg.appendChild(maakSVG("text", {
      x: breedte / 2, y: hoogte / 2, class: "as-tekst", "text-anchor": "middle"
    }, zichtbaar.size ? "Geen metingen in deze periode" : "Vink een huis aan"));
    verbergTip(naam);
    zetTekst("info-" + naam, "Kies een andere periode om metingen te zien.");
    return;
  }

  // ---- Schaal ----
  let laag = Math.min(...alle.map(p => p.min));
  let hoog = Math.max(...alle.map(p => p.max));
  const piek = hoog;
  let afgekapt = false;

  // Een korte uitschieter mag de rest van de lijn niet plat drukken.
  if (naam !== "temperature") {
    const gesorteerd = alle.map(p => p.waarde).sort((a, b) => a - b);
    const plaats = gesorteerd.length >= 20 ? 0.95 : 1;
    const gewoon = gesorteerd[Math.floor((gesorteerd.length - 1) * plaats)];
    if (gewoon > 0 && hoog > gewoon * 2.5) {
      hoog = gewoon * 1.3;
      if (naam === "eco2" && piek > VENTILEER_PPM) hoog = Math.max(hoog, VENTILEER_PPM + 100);
      afgekapt = true;
    }
  }

  const minBereik = { temperature: 2, light: 10, eco2: 200 }[naam];
  if (hoog - laag < minBereik) {
    const midden = (hoog + laag) / 2;
    laag = midden - minBereik / 2;
    hoog = midden + minBereik / 2;
  }
  if (naam === "light") laag = 0;
  if (naam === "eco2") laag = Math.min(400, Math.max(0, laag));

  const stap = rondeStap(hoog - laag, breedte < 560 ? 4 : 5);
  laag = Math.floor(laag / stap + 1e-9) * stap;
  hoog = Math.ceil(hoog / stap - 1e-9) * stap;

  const start = Number(gegevens.since);
  const einde = Math.max(Number(gegevens.server_time), start + 1);

  const x = tijd => links +
    Math.max(0, Math.min(1, (tijd - start) / (einde - start))) * plotBreedte;
  const y = waarde => boven + (1 - (waarde - laag) / (hoog - laag)) * plotHoogte;

  // ---- Assen ----
  const asDecimalen = stap % 1 === 0 ? 0 : (stap * 10) % 1 === 0 ? 1 : 2;

  for (let w = laag; w <= hoog + stap / 2; w += stap) {
    svg.append(
      maakSVG("line", {
        x1: links, x2: breedte - rechts, y1: y(w), y2: y(w), class: "raster"
      }),
      maakSVG("text", {
        x: links - 9, y: y(w) + 4, class: "as-tekst", "text-anchor": "end"
      }, getal(w, asDecimalen))
    );
  }

  tijdstippen(start, einde, Math.max(3, Math.floor(plotBreedte / 95)))
    .forEach(({ tijd, label, middernacht }) => {
      const xx = x(tijd);
      svg.appendChild(maakSVG("line", {
        x1: xx, x2: xx,
        y1: middernacht ? boven : boven + plotHoogte,
        y2: boven + plotHoogte + 5,
        class: "raster"
      }));
      if (xx < links + 14 || xx > breedte - rechts - 22) return;
      svg.appendChild(maakSVG("text", {
        x: xx, y: hoogte - 8, "text-anchor": "middle",
        class: middernacht ? "as-tekst sterk" : "as-tekst"
      }, label));
    });

  // ---- Lijnen ----
  const knip = maakSVG("clipPath", { id: "knip-" + naam });
  knip.appendChild(maakSVG("rect", {
    x: links, y: boven - 2, width: plotBreedte, height: plotHoogte + 4
  }));
  const laagGroep = maakSVG("g", { "clip-path": `url(#knip-${naam})` });
  svg.append(knip, laagGroep);

  if (naam === "eco2" && VENTILEER_PPM > laag && VENTILEER_PPM < hoog) {
    svg.append(
      maakSVG("line", {
        x1: links, x2: breedte - rechts,
        y1: y(VENTILEER_PPM), y2: y(VENTILEER_PPM), class: "grens"
      }),
      maakSVG("text", {
        x: links + 6, y: y(VENTILEER_PPM) - 6, class: "as-tekst omrand"
      }, `Ventileren vanaf ${getal(VENTILEER_PPM)} ppm`)
    );
  }

  const maxGat = Math.max(300, tijdvak * 2.5);
  let heeftBand = false;

  reeksen.forEach(({ huis, punten }) => {
    const kleur = KLEUREN[huis.id] || "#ffffff";

    // Bij een onderbreking stopt de lijn: daar is echt niets gemeten.
    const stukken = [];
    punten.forEach((punt, i) => {
      if (!i || punt.tijd - punten[i - 1].tijd > maxGat) stukken.push([]);
      stukken[stukken.length - 1].push(punt);
    });

    stukken.forEach(stuk => {
      const pad = lijst => lijst
        .map(([a, b], i) => `${i ? "L" : "M"}${a.toFixed(1)} ${b.toFixed(1)}`)
        .join(" ");

      if (stuk.length === 1) {
        laagGroep.appendChild(maakSVG("circle", {
          cx: x(stuk[0].tijd), cy: y(stuk[0].waarde), r: 4, fill: kleur
        }));
        return;
      }

      if (tijdvak > 60) {
        heeftBand = true;
        laagGroep.appendChild(maakSVG("path", {
          d: pad([
            ...stuk.map(p => [x(p.tijd), y(p.max)]),
            ...stuk.slice().reverse().map(p => [x(p.tijd), y(p.min)])
          ]) + " Z",
          fill: kleur,
          "fill-opacity": 0.16
        }));
      }

      laagGroep.appendChild(maakSVG("path", {
        d: pad(stuk.map(p => [x(p.tijd), y(p.waarde)])),
        fill: "none",
        stroke: kleur,
        "stroke-width": 2,
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }));
    });

    const laatste = punten[punten.length - 1];
    if (laatste && laatste.waarde <= hoog) {
      svg.appendChild(maakSVG("circle", {
        cx: x(laatste.tijd), cy: y(laatste.waarde), r: 5,
        fill: kleur, class: "eindpunt"
      }));
    }
  });

  if (afgekapt) {
    const top = alle.find(p => p.max === piek);
    const xx = x(top.tijd);
    const kant = xx > links + plotBreedte / 2;
    svg.append(
      maakSVG("path", {
        d: `M${xx} ${boven - 9} l5 8 h-10 Z`, class: "piek"
      }),
      maakSVG("text", {
        x: xx + (kant ? -10 : 10), y: boven - 6,
        class: "as-tekst sterk", "text-anchor": kant ? "end" : "start"
      }, `Piek: ${getal(piek)} ${METRIEKEN[naam].eenheid}`)
    );
  }

  // ---- Aanwijzen ----
  const wijzer = maakSVG("g", { class: "wijzer", visibility: "hidden" });
  svg.appendChild(wijzer);

  grafieken[naam] = {
    svg, wijzer, reeksen, x, y, hoog, links, boven, plotBreedte, plotHoogte,
    breedte, decimalen, tijdvak,
    tijden: [...new Set(alle.map(p => p.tijd))].sort((a, b) => a - b)
  };

  const uitleg = [];
  if (heeftBand) {
    uitleg.push(`Lijn: gemiddelde per ${tijdvakTekst(tijdvak)}. Lichte band: laagste tot hoogste.`);
  }
  if (afgekapt) uitleg.push("De piek valt buiten de grafiek, zodat de rest leesbaar blijft.");
  uitleg.push("Wijs of tik op de grafiek om waarden af te lezen.");
  zetTekst("info-" + naam, uitleg.join(" "));

  if (actief && actief.naam === naam) toonTip(naam, actief.tijd);
}

// ============================================
// WAARDEN AFLEZEN (muis, vinger of pijltjes)
// ============================================

let actief = null;

function verbergTip(naam) {
  const tip = $("tip-" + naam);
  if (tip) tip.hidden = true;
  grafieken[naam]?.wijzer.setAttribute("visibility", "hidden");
  if (actief && actief.naam === naam) actief = null;
}

function toonTip(naam, gewenst) {
  const g = grafieken[naam];
  const tip = $("tip-" + naam);
  if (!g || !tip) return;

  const tijd = g.tijden.reduce((beste, t) =>
    Math.abs(t - gewenst) < Math.abs(beste - gewenst) ? t : beste);
  const xx = g.x(tijd);
  actief = { naam, tijd };

  g.wijzer.replaceChildren(maakSVG("line", {
    x1: xx, x2: xx, y1: g.boven, y2: g.boven + g.plotHoogte, class: "kruislijn"
  }));

  tip.replaceChildren(maakHTML("div", "tip-tijd", tipFormatter.format(tijd * 1000)));

  g.reeksen.forEach(({ huis, punten }) => {
    const punt = punten.find(p => p.tijd === tijd);
    const rij = maakHTML("div", "tip-rij");
    rij.append(
      maakHTML("span", "dot " + (huis.id === "esp32-1" ? "a" : "b")),
      maakHTML("strong", "", punt
        ? `${getal(punt.waarde, Math.min(g.decimalen, 1))} ${METRIEKEN[naam].eenheid}`
        : "--"),
      maakHTML("span", "", huis.name)
    );
    tip.append(rij);

    if (punt && punt.waarde <= g.hoog) {
      g.wijzer.appendChild(maakSVG("circle", {
        cx: xx, cy: g.y(punt.waarde), r: 5,
        fill: KLEUREN[huis.id] || "#ffffff", class: "eindpunt"
      }));
    }
  });

  g.wijzer.setAttribute("visibility", "visible");
  tip.hidden = false;

  const ruimte = tip.offsetWidth + 14;
  tip.style.left = `${xx + ruimte > g.breedte ? Math.max(0, xx - ruimte) : xx + 14}px`;
}

Object.keys(METRIEKEN).forEach(naam => {
  const svg = $("graph-" + naam);
  if (!svg) return;

  const volg = gebeurtenis => {
    const g = grafieken[naam];
    if (!g) return;
    const vak = svg.getBoundingClientRect();
    const px = (gebeurtenis.clientX - vak.left) * g.breedte / vak.width;
    const start = Number(gegevens.since);
    const einde = Number(gegevens.server_time);
    toonTip(naam, start + (px - g.links) / g.plotBreedte * (einde - start));
  };

  svg.addEventListener("pointermove", volg);
  svg.addEventListener("pointerdown", volg);
  svg.addEventListener("pointerleave", () => verbergTip(naam));
  svg.addEventListener("blur", () => verbergTip(naam));

  svg.addEventListener("keydown", gebeurtenis => {
    const g = grafieken[naam];
    const richting = { ArrowLeft: -1, ArrowRight: 1 }[gebeurtenis.key];
    if (!g || !richting) return;
    gebeurtenis.preventDefault();
    const nu = actief && actief.naam === naam
      ? g.tijden.indexOf(actief.tijd) + richting
      : g.tijden.length - 1;
    toonTip(naam, g.tijden[Math.max(0, Math.min(g.tijden.length - 1, nu))]);
  });
});

let formaatTimer = 0;
window.addEventListener("resize", () => {
  clearTimeout(formaatTimer);
  formaatTimer = setTimeout(tekenGrafieken, 150);
});

function tekenGrafieken() {
  Object.keys(METRIEKEN).forEach(tekenGrafiek);
}

// ============================================
// GEGEVENS OPHALEN
// ============================================

async function laadDashboard() {
  if (bezig) return;

  bezig = true;

  const uren = $("hours") ? $("hours").value : "24";
  const soort = $("kind") ? $("kind").value : "all";

  const query = new URLSearchParams({
    hours: uren,
    kind: soort
  });

  const csv = $("csv");
  if (csv) csv.href = "export.php?" + query.toString();

  try {
    const antwoord = await fetch(
      "data.php?" + query.toString(),
      {
        cache: "no-store",
        credentials: "same-origin"
      }
    );

    if (!antwoord.ok) {
      throw new Error(`HTTP ${antwoord.status} bij data.php`);
    }

    const data = await antwoord.json();

    if (!data.ok || !Array.isArray(data.houses)) {
      throw new Error(data.error || "Ongeldige gegevens van data.php");
    }

    gegevens = data;
    ontvangenOp = Date.now();

    if ($("error")) $("error").hidden = true;

    vernieuwKaarten();
    tekenGrafieken();

    zetTekst(
      "updated",
      "Bijgewerkt om " + tijdFormatter.format(new Date())
    );

    console.log("Sensorstation bijgewerkt:", data);

  } catch (fout) {
    console.error("Dashboardfout:", fout);

    const melding = $("error");

    if (melding) {
      melding.hidden = false;
      melding.textContent = fout.message;
    }
  } finally {
    bezig = false;
  }
}

// ============================================
// AUTOMATISCH VERNIEUWEN
// ============================================

$("hours")?.addEventListener("change", laadDashboard);
$("kind")?.addEventListener("change", laadDashboard);

document.querySelectorAll(".toggle").forEach(vakje => {
  vakje.addEventListener("change", tekenGrafieken);
});

laadDashboard();

setInterval(laadDashboard, 30000);
setInterval(vernieuwKaarten, 1000);
