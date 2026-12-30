// Haalt de stand van de knop en de kleurslider op van de website.
#pragma once
#include <Arduino.h>

void ledwebStart(const char* apparaat, const char* sleutel);   // na verbindWiFi() in setup()
void ledwebPauze();                                             // voor een meting verstuurd wordt
void ledwebVerder();                                            // erna
