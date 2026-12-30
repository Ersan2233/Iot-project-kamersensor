#include "leds.h"
#include <Adafruit_NeoPixel.h>
#include <math.h>

// ------------------------------------------------------------ instellingen
#define LED_PIN       25
#define AANTAL_PIXELS 1             // 1 NLED-driver = 1 pixel
#define KLEURVOLGORDE NEO_RGB
#define SNELHEID      NEO_KHZ800    // zet op NEO_KHZ400 als de test dat nodig had

// Luchtkwaliteit (eCO2 in ppm). Pas je dit aan, doe het dan ook in led.js op de website.
#define PPM_MIDDELMATIG 800         // vanaf hier oranje
#define PPM_SLECHT      1200        // boven deze waarde rood
#define PPM_MARGE       40          // moet zoveel lager zijn om terug te gaan: geen geflikker op de grens
#define LUCHT_GELDIG_MS 300000UL    // meting ouder dan 5 minuten telt niet meer

// Helderheid volgens het licht in de kamer
#define HELDER_MIN      0.08f       // in het donker
#define LUX_VOL         500.0f      // vanaf zoveel lux op volle sterkte

static Adafruit_NeoPixel strip(AANTAL_PIXELS, LED_PIN, KLEURVOLGORDE + SNELHEID);

// gedeeld met de hoofdlus (32-bit waarden: veilig tussen taken)
static volatile int      gEco2 = -1;
static volatile uint32_t gEco2Tijd = 0;
static volatile bool     gWebHandmatig = false;     // knop op de website
static volatile int      gWebTint = 200;            // slider op de website
static volatile float    gLux = NAN;
static volatile int      gModus = LED_LUCHT;
static volatile int      gHelderheid = -1;          // -1 = automatisch volgens het omgevingslicht
static volatile uint32_t gVasteKleur = 0xFF5000;    // oranje

static float curR = 0, curG = 0, curB = 0;

// ------------------------------------------------------------ hulpfuncties
static uint8_t gamma8(float v) {
  v = constrain(v, 0.0f, 255.0f) / 255.0f;
  return (uint8_t)(powf(v, 2.2f) * 255.0f + 0.5f);
}

static float doelHelderheid() {
  if (gHelderheid >= 0) return gHelderheid / 255.0f;
  float lux = gLux;
  if (!isfinite(lux)) return 0.6f;                          // lichtsensor geeft niets
  // het oog ziet licht logaritmisch: donker = zacht, lichte kamer = vol
  float f = constrain(log10f(lux + 1.0f) / log10f(LUX_VOL + 1.0f), 0.0f, 1.0f);
  return HELDER_MIN + (1.0f - HELDER_MIN) * powf(f, 1.5f);
}

static void toon(float r, float g, float b) {
  static float f = 0.3f;
  f += (doelHelderheid() - f) * 0.03f;                      // vloeiend, geen sprongen
  uint32_t c = strip.Color(gamma8(r) * f + 0.5f, gamma8(g) * f + 0.5f, gamma8(b) * f + 0.5f);
  // alleen sturen als de kleur verandert, en verder 1 keer per seconde ter controle
  static uint32_t vorigeKleur = 0xFFFFFFFF, vorigeTijd = 0;
  if (c == vorigeKleur && millis() - vorigeTijd < 1000) return;
  vorigeKleur = c;
  vorigeTijd = millis();
  for (int i = 0; i < AANTAL_PIXELS; i++) strip.setPixelColor(i, c);
  strip.show();
}

static void naar(float r, float g, float b, float s) {
  curR += (r - curR) * s; curG += (g - curG) * s; curB += (b - curB) * s;
  toon(curR, curG, curB);
}

static void hsv(float h, float &r, float &g, float &b) {
  h = fmodf(h, 360.0f);
  float x = 1 - fabsf(fmodf(h / 60.0f, 2) - 1);
  float rr = 0, gg = 0, bb = 0;
  if (h < 60) { rr = 1; gg = x; } else if (h < 120) { rr = x; gg = 1; } else if (h < 180) { gg = 1; bb = x; }
  else if (h < 240) { gg = x; bb = 1; } else if (h < 300) { rr = x; bb = 1; } else { rr = 1; bb = x; }
  r = rr * 255; g = gg * 255; b = bb * 255;
}

// ------------------------------------------------------------ effecten
static int luchtNiveau(int ppm) {                            // 0 goed, 1 middelmatig, 2 slecht
  static int n = -1;
  int nieuw = ppm > PPM_SLECHT ? 2 : ppm >= PPM_MIDDELMATIG ? 1 : 0;
  if (nieuw < n) {                                          // beter: pas als het duidelijk onder de grens zit
    int hoger = ppm + PPM_MARGE;
    int voorzichtig = hoger > PPM_SLECHT ? 2 : hoger >= PPM_MIDDELMATIG ? 1 : 0;
    n = min(n, voorzichtig);
  } else n = nieuw;
  return n;
}

static void effectLucht() {
  int ppm = gEco2;
  if (ppm < 400 || millis() - gEco2Tijd > LUCHT_GELDIG_MS) { // nog geen (recente) meting: blauw ademen
    float n = 0.4f + 0.6f * (0.5f - 0.5f * cosf(millis() / 6000.0f * 2 * PI));
    naar(0, 100 * n, 255 * n, 0.2f);
    return;
  }
  switch (luchtNiveau(ppm)) {
    case 0:  naar(0, 255, 0, 0.04f);   break;               // groen
    case 1:  naar(255, 120, 0, 0.04f); break;               // oranje
    default: naar(255, 0, 0, 0.04f);   break;               // rood
  }
}

static void effectWebsite() {
  float r, g, b;
  hsv(gWebTint, r, g, b);
  naar(r, g, b, 0.15f);
}

static void effectRegenboog() {
  float r, g, b;
  hsv((millis() % 60000UL) / 60000.0f * 360.0f, r, g, b);   // 1 rondje per minuut
  naar(r, g, b, 0.2f);
}

static void effectKaars() {
  static float niveau = 1.0f;
  static unsigned long volgende = 0;
  if (millis() > volgende) {
    float doel = random(60, 100) / 100.0f;
    if (random(0, 25) == 0) doel = random(30, 55) / 100.0f;
    niveau += (doel - niveau) * 0.5f;
    volgende = millis() + random(50, 180);
  }
  naar(255 * niveau, 110 * niveau, 15 * niveau, 0.35f);
}

static void effectVast() {
  uint32_t c = gVasteKleur;
  naar((c >> 16) & 0xFF, (c >> 8) & 0xFF, c & 0xFF, 0.08f);
}

static void ledTaak(void*) {
  for (;;) {
    if (gWebHandmatig) effectWebsite();
    else switch (gModus) {
      case LED_LUCHT:       effectLucht();      break;
      case LED_REGENBOOG: effectRegenboog(); break;
      case LED_KAARS:     effectKaars();     break;
      case LED_VAST:      effectVast();      break;
      default:            naar(0, 0, 0, 0.05f); break;
    }
    vTaskDelay(pdMS_TO_TICKS(20));          // ~50 updates per seconde
  }
}

// ------------------------------------------------------------ publieke functies
void ledsStart() {
  strip.begin();
  strip.clear();
  strip.show();
  // kern 1: kern 0 blijft vrij voor de wifi (anders herstart de ESP32 door de watchdog)
  xTaskCreatePinnedToCore(ledTaak, "leds", 4096, nullptr, 2, nullptr, 1);
}

void ledsZetLucht(int eco2) {
  if (eco2 < 400) return;
  gEco2Tijd = millis();
  gEco2 = eco2;
}

void ledsZetLicht(float lux) {
  if (isfinite(lux)) gLux = lux;
}

void ledsZetWebsite(bool handmatig, int tint) {
  gWebTint = constrain(tint, 0, 359);
  gWebHandmatig = handmatig;
}

static const char* modusNaam(int m) {
  switch (m) {
    case LED_LUCHT: return "lucht"; case LED_REGENBOOG: return "regenboog"; case LED_KAARS: return "kaars";
    case LED_VAST: return "kleur"; default: return "uit";
  }
}

bool ledsCommando(String cmd) {
  cmd.trim(); cmd.toLowerCase();
  if (!cmd.startsWith("led")) return false;
  cmd = cmd.substring(3); cmd.trim();
  int r, g, b, h;

  if (cmd == "lucht") gModus = LED_LUCHT;
  else if (cmd == "regenboog") gModus = LED_REGENBOOG;
  else if (cmd == "kaars") gModus = LED_KAARS;
  else if (cmd == "uit") gModus = LED_UIT;
  else if (sscanf(cmd.c_str(), "kleur %d %d %d", &r, &g, &b) == 3) {
    gVasteKleur = ((uint32_t)constrain(r, 0, 255) << 16) | ((uint32_t)constrain(g, 0, 255) << 8) | constrain(b, 0, 255);
    gModus = LED_VAST;
  }
  else if (cmd == "helder auto") gHelderheid = -1;
  else if (sscanf(cmd.c_str(), "helder %d", &h) == 1) gHelderheid = constrain(h, 0, 255);
  else if (cmd != "" && cmd != "info") {
    Serial.println("LED-commando's: led lucht | led regenboog | led kaars | led uit | led kleur R G B | led helder 0-255 | led helder auto");
    return true;
  }
  if (gWebHandmatig) Serial.printf("LED: kleur van de website (tint %d)\n", (int)gWebTint);
  Serial.printf("LED: modus %s, helderheid %s (%d%%), licht %.0f lux, laatste eCO2 %d ppm\n", modusNaam(gModus),
                gHelderheid < 0 ? "auto" : "vast", (int)(doelHelderheid() * 100), (float)gLux, (int)gEco2);
  return true;
}
