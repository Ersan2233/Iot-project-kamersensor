#include "ledweb.h"
#include "leds.h"
#include "certificaten.h"
#include <WiFi.h>
#include <NetworkClientSecure.h>
#include <HTTPClient.h>

static const char* LED_URL = "https://esp-sensorstation.alwaysdata.net/led_api.php?device_id=";

static String url, apiSleutel;
static SemaphoreHandle_t slot = nullptr;     // nooit 2 HTTPS-verbindingen tegelijk (te weinig geheugen)
static NetworkClientSecure client;
static HTTPClient http;

static int getal(const String& json, const char* naam) {
  int i = json.indexOf(String("\"") + naam + "\":");
  if (i < 0) return -1;
  String waarde = json.substring(i + strlen(naam) + 3);
  waarde.trim();
  if (waarde.startsWith("true")) return 1;   // true/false mag ook
  return waarde.toInt();
}

// geeft terug hoeveel ms er gewacht moet worden
static uint32_t vraagStand() {
  static int vorigeCode = 0;
  if (!http.begin(client, url)) return 10000;
  http.addHeader("X-API-Key", apiSleutel);
  int code = http.GET();
  if (code < 0) {                            // server had de open verbinding gesloten: 1 keer opnieuw
    http.end(); client.stop();
    if (!http.begin(client, url)) return 10000;
    http.addHeader("X-API-Key", apiSleutel);
    code = http.GET();
  }
  uint32_t wacht = 10000;
  if (code == 200) {
    String j = http.getString();
    int hand = getal(j, "handmatig"), tint = getal(j, "tint"), ms = getal(j, "wacht_ms");
    if (hand >= 0 && tint >= 0) ledsZetWebsite(hand == 1, tint);
    if (ms >= 0) wacht = constrain(ms, 500, 60000);
  }
  http.end();                                // verbinding blijft open voor de volgende vraag
  if (code != 200) client.stop();
  if (code != vorigeCode) {
    if (code == 200) Serial.println("LEDSTRIP: verbonden met de website");
    else if (code == 401) Serial.println("LEDSTRIP: verkeerde API-sleutel");
    else if (code == 404) Serial.println("LEDSTRIP: led_api.php staat nog niet op de website");
    else Serial.printf("LEDSTRIP: website niet bereikbaar (%d)\n", code);
    vorigeCode = code;
  }
  return wacht;
}

static void ledwebTaak(void*) {
  for (;;) {
    uint32_t wacht = 2000;
    if (WiFi.status() == WL_CONNECTED && time(nullptr) >= 1735689600) {
      xSemaphoreTake(slot, portMAX_DELAY);
      wacht = vraagStand();
      xSemaphoreGive(slot);
    }
    vTaskDelay(pdMS_TO_TICKS(wacht));
  }
}

void ledwebStart(const char* apparaat, const char* sleutel) {
  url = String(LED_URL) + apparaat;
  apiSleutel = sleutel;
  gebruikCertificaten(client);
  client.setHandshakeTimeout(10);
  http.setReuse(true);
  http.setConnectTimeout(5000);
  http.setTimeout(5000);
  http.setFollowRedirects(HTTPC_DISABLE_FOLLOW_REDIRECTS);
  slot = xSemaphoreCreateMutex();
  // kern 1: de https-verbinding rekent zwaar en mag de wifi op kern 0 niet blokkeren
  xTaskCreatePinnedToCore(ledwebTaak, "ledweb", 10240, nullptr, 1, nullptr, 1);
}

void ledwebPauze() {
  if (!slot) return;
  xSemaphoreTake(slot, portMAX_DELAY);
  client.stop();                             // geheugen vrijmaken voor de upload
}

void ledwebVerder() {
  if (slot) xSemaphoreGive(slot);
}
