// Ledstrip (NLED WS2811-driver op GPIO 25) - draait in een eigen taak,
// zodat de kleuren vloeiend blijven terwijl de ESP32 meet of naar de website stuurt.
#pragma once
#include <Arduino.h>

enum LedModus { LED_LUCHT = 0, LED_REGENBOOG, LED_KAARS, LED_VAST, LED_UIT };

void ledsStart();                                   // in setup() aanroepen
void ledsZetLucht(int eco2);                        // na elke meting (ongeldige waarde: < 400)
void ledsZetLicht(float lux);                       // om de paar seconden, voor de helderheid
void ledsZetWebsite(bool handmatig, int tint);      // stand van de knop en de slider (tint 0-359)
bool ledsCommando(String cmd);                      // "led ..." commando's uit de Serial Monitor
