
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

const dagFormatter = new Intl.DateTimeFormat("nl-BE", {
  timeZone: "Europe/Brussels",
  day: "2-digit",
  month: "2-digit",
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

function tekenGrafiek(naam) {
  const svg = $("graph-" + naam);

  if (!svg || !gegevens) return;

  svg.replaceChildren();

  const instelling = METRIEKEN[naam];
  const zichtbaar = zichtbareHuizen();

  const huizen = gegevens.houses.filter(
    huis => zichtbaar.has(huis.id)
  );

  const breedte = 800;
  const hoogte = 230;
  const links = 65;
  const rechts = 22;
  const boven = 16;
  const onder = 38;

  const plotBreedte = breedte - links - rechts;
  const plotHoogte = hoogte - boven - onder;

  svg.setAttribute("viewBox", `0 0 ${breedte} ${hoogte}`);

  const puntenPerHuis = huizen.map(huis => {
    const punten = (huis.series || [])
      .filter(punt =>
        punt[instelling.veld] !== null &&
        punt[instelling.veld] !== undefined &&
        Number.isFinite(Number(punt[instelling.veld]))
      )
      .map(punt => ({
        tijd: Number(punt.t),
        waarde: Number(punt[instelling.veld])
      }))
      .filter(punt => Number.isFinite(punt.tijd))
      .sort((a, b) => a.tijd - b.tijd);

    return { huis, punten };
  });

  const alleWaarden = puntenPerHuis.flatMap(
    item => item.punten.map(punt => punt.waarde)
  );

  if (!alleWaarden.length) {
    zetTekst(
      "info-" + naam,
      "Nog geen metingen voor de gekozen periode."
    );
    return;
  }

  let min = Math.min(...alleWaarden);
  let max = Math.max(...alleWaarden);

  const marge = Math.max(
    (max - min) * 0.15,
    naam === "temperature" ? 0.2 : 1
  );

  min -= marge;
  max += marge;

  if (naam !== "temperature") min = Math.max(0, min);

  const start = Number(gegevens.since);
  const einde = Number(gegevens.server_time);
  const tijdvak = Number(gegevens.bucket_seconds || 60);

  const x = tijd => {
    const fractie = Math.max(
      0,
      Math.min(1, (tijd - start) / Math.max(1, einde - start))
    );

    return links + fractie * plotBreedte;
  };

  const y = waarde =>
    boven + (1 - (waarde - min) / (max - min)) * plotHoogte;

  // Raster en Y-as
  for (let i = 0; i <= 4; i++) {
    const yy = boven + plotHoogte * i / 4;
    const waarde = max - (max - min) * i / 4;

    svg.appendChild(maakSVG("line", {
      x1: links,
      y1: yy,
      x2: breedte - rechts,
      y2: yy,
      stroke: "#34485a",
      "stroke-width": 1
    }));

    svg.appendChild(maakSVG("text", {
      x: links - 9,
      y: yy + 4,
      fill: "#b0c4d6",
      "font-size": 12,
      "text-anchor": "end"
    }, getal(waarde, naam === "temperature" ? 1 : 0)));
  }

  // Tijdlabels
  for (let i = 0; i <= 4; i++) {
    const tijd = start + (einde - start) * i / 4;
    const label = Number(gegevens.hours) > 24
      ? dagFormatter.format(tijd * 1000)
      : tijdFormatter.format(tijd * 1000);

    svg.appendChild(maakSVG("text", {
      x: links + plotBreedte * i / 4,
      y: hoogte - 9,
      fill: "#b0c4d6",
      "font-size": 11,
      "text-anchor": i === 0
        ? "start"
        : i === 4 ? "end" : "middle"
    }, label));
  }

  // Elke woning apart
  puntenPerHuis.forEach(({ huis, punten }) => {
    if (!punten.length) return;

    const kleur = KLEUREN[huis.id] || "#ffffff";
    let pad = "";

    punten.forEach((punt, index) => {
      const vorige = punten[index - 1];

      const verbonden =
        index > 0 &&
        punt.tijd - vorige.tijd <= Math.max(180, tijdvak * 1.6);

      const xx = x(
        Math.min(einde, punt.tijd + tijdvak / 2)
      );

      pad += `${verbonden ? "L" : "M"} ${xx} ${y(punt.waarde)} `;

      punt.x = xx;
      punt.y = y(punt.waarde);
    });

    if (punten.length > 1) {
      svg.appendChild(maakSVG("path", {
        d: pad.trim(),
        fill: "none",
        stroke: kleur,
        "stroke-width": punten.length > 200 ? 2 : 3,
        "stroke-linecap": "round",
        "stroke-linejoin": "round"
      }));
    }

    // Punten zijn ook zichtbaar bij slechts één meting.
    punten.forEach(punt => {
      const cirkel = maakSVG("circle", {
        cx: punt.x,
        cy: punt.y,
        r: punten.length === 1 ? 7 : punten.length > 200 ? 2 : 4,
        fill: kleur,
        stroke: "#132230",
        "stroke-width": punten.length > 200 ? 0 : 2
      });

      cirkel.appendChild(maakSVG(
        "title",
        {},
        `${huis.name}: ${getal(punt.waarde, instelling.decimalen)} ` +
        `${instelling.eenheid} (${datum(punt.tijd)})`
      ));

      svg.appendChild(cirkel);
    });
  });

  zetTekst(
    "info-" + naam,
    `${getal(Math.min(...alleWaarden), instelling.decimalen)} - ` +
    `${getal(Math.max(...alleWaarden), instelling.decimalen)} ` +
    `${instelling.eenheid} · Huis 1 blauwgroen, Huis 2 oranje`
  );
}

function tekenGrafieken() {
  tekenGrafiek("temperature");
  tekenGrafiek("light");
  tekenGrafiek("eco2");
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
