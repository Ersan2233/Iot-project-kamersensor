# IoT Sensorstation & RGB LED Controller

Een Internet of Things (IoT) project met twee ESP32-sensorstations: één voor **Huis 1** en één voor **Huis 2**. Elk station meet temperatuur, licht en luchtkwaliteit, stuurt de metingen naar een PHP-website en bestuurt een 12V RGB-ledstrip. De ledstrip toont de luchtkwaliteit, of een kleur die de gebruiker zelf op de website kiest.

**Website:** https://esp-sensorstation.alwaysdata.net/

**Dashboard key (wachtwoord van de website):** `8e140f823616154a2ee23a15d0b798758ac5453cc88948a09ce80038dc84d7f2`

## Auteurs

* **Ensar Isci**
* **Ersan Ascioglu**

## Inhoudsopgave

* [Werking](#werking)
* [Hardware](#hardware)
* [Aansluitschema](#aansluitschema)
* [Installatie met Arduino IDE](#installatie-met-arduino-ide)
* [Testen](#testen)
* [Communicatie met de website](#communicatie-met-de-website)
* [Problemen oplossen](#problemen-oplossen)
* [Veiligheid](#veiligheid)

## Werking

### Metingen

De ESP32 meet elke 65 seconden en stuurt de waarden via wifi en HTTPS naar de website.

| Sensor | Meet | Verbinding |
| ----- | ----- | ----- |
| DS18B20 | Temperatuur (°C) | 1-Wire |
| BH1750FVI | Licht (lux) | I²C |
| ENS160 | Luchtkwaliteit (eCO2 in ppm) | I²C |

### Ledstrip

Op de website staat de knop **"Zelf de kleur kiezen"**.

| Knop | Situatie | Kleur van de ledstrip |
| ----- | ----- | ----- |
| Uit | Onder 800 ppm | Groen (goed) |
| Uit | 800 tot en met 1200 ppm | Oranje (middelmatig) |
| Uit | Boven 1200 ppm | Rood (slecht) |
| Uit | Geen meting in de laatste 5 minuten | Blauw |
| Aan | Altijd | De gekozen kleur van de slider |

* De helderheid volgt het licht in de kamer: feller als het licht is, zachter als het donker is.
* Daalt de ppm, dan verandert de kleur pas 40 ppm onder de grens. Zo flikkert de ledstrip niet.
* Net na het opstarten is de ledstrip blauw, tot de eerste meting binnen is.

## Hardware

Per huis:

* **Microcontroller:** ESP32 DevKit
* **Lichtsensor:** BH1750FVI
* **Temperatuursonde:** DS18B20, met een pull-up weerstand van 4,7 kΩ
* **Luchtkwaliteitssensor:** ENS160
* **Leddriver:** NLED WS2811 MOSFET Driver
* **Ledstrip:** 12V RGB (4 draden)
* **Buckconverter:** 12V naar 5V
* **Voeding:** 12V DC
* **Print:** eigen PCB waarop de onderdelen gesoldeerd zijn

## Aansluitschema

> **Let op:** gebruik de GPIO-nummers op het ESP32-bord. Alle massa's (GND) moeten met elkaar verbonden zijn.

### Overzicht van de ESP32-pinnen

| ESP32-pin | Functie |
| ----- | ----- |
| **5V / VIN** | 5,0V van de buckconverter |
| **3V3** | Voeding van de sensoren |
| **GND** | Gemeenschappelijke massa |
| **GPIO 21** | I²C data (`SDA`) voor BH1750 en ENS160 |
| **GPIO 22** | I²C klok (`SCL`) voor BH1750 en ENS160 |
| **GPIO 4** | Data van de DS18B20 |
| **GPIO 25** | `DATA IN` van de NLED-driver |
| **GPIO 27** | `INT` van de ENS160 (niet gebruikt in de code) |

### Voeding en ledstrip

![Voeding, buckconverter, NLED en ledstrip](aansluitschema/voeding_buckconverter_nled_ledstrip.png)

| Vanaf | Naar |
| ----- | ----- |
| 12V-voeding `+` | Buckconverter `IN+` en NLED `VIN` |
| 12V-voeding `-` | Buckconverter `IN-` en NLED `GND/COM` |
| Buckconverter `OUT+` | ESP32 `5V` / `VIN` |
| Buckconverter `OUT-` | ESP32 `GND` |
| ESP32 `GPIO 25` | NLED `DATA IN` |
| NLED `V+`, `R`, `G`, `B` | Ledstrip `+12V`, `R`, `G`, `B` |

> **Controleer de richting van de buckconverter.** De 12V hoort op `IN`, de ESP32 op `OUT`. Omgekeerd aangesloten kan de ESP32 stukgaan.

### Sensoren

![Bedrading van de sensoren](aansluitschema/esp32_sensoren_bedrading.png)

**BH1750FVI** (I²C-adres `0x23`)

| BH1750 | ESP32 |
| ----- | ----- |
| `VCC` | 3V3 |
| `SDA` / `DAT` | GPIO 21 |
| `SCL` | GPIO 22 |
| `GND` | GND |
| `ADDR` | GND |

**DS18B20**

| Draad | ESP32 |
| ----- | ----- |
| Rood (voeding) | 3V3 |
| Zwart (massa) | GND |
| Geel (data) | GPIO 4, met 4,7 kΩ naar 3V3 |

**ENS160** (I²C-adres `0x52`)

| ENS160 | ESP32 |
| ----- | ----- |
| `VIN` | 3V3 |
| `SDA` | GPIO 21 |
| `SCL` | GPIO 22 |
| `GND` | GND |
| `ADD` | GND |
| `CS` | 3V3 |
| `INT` | GPIO 27 (optioneel) |

## Installatie met Arduino IDE

### 1. Board en bibliotheken

Installeer via **Boardbeheer** het pakket **esp32** van Espressif, versie 3.x (gecompileerd met 3.3.13).

Installeer via **Bibliotheekbeheer**:

* BH1750 (Christopher Laws)
* OneWire
* DallasTemperature
* DFRobot_ENS160
* Adafruit NeoPixel

### 2. Code openen

| Huis | Openen |
| ----- | ----- |
| Huis 1 | `espsensorcode/sensorstation_huis1/sensorstation_huis1.ino` |
| Huis 2 | `espsensorcode/sensorstation_huis2/sensorstation_huis2.ino` |

Houd alle bestanden van een huis samen in dezelfde map:

| Bestand | Functie |
| ----- | ----- |
| `sensorstation_huis1.ino` of `sensorstation_huis2.ino` | Instellingen, metingen en versturen |
| `leds.cpp`, `leds.h` | Kleuren en helderheid van de ledstrip |
| `ledweb.cpp`, `ledweb.h` | Knop en slider van de website uitlezen |
| `certificaten.h` | Controle van de beveiligde verbinding |

### 3. Gegevens invullen

Vul bovenaan het `.ino`-bestand de drie regels met `<---` in:

```cpp
const char* WIFI_SSID = "VUL-WIFI-NAAM-IN";            // <--- 1
const char* WIFI_PASSWORD = "VUL-WIFI-WACHTWOORD-IN";  // <--- 2
const char* API_KEY = "VUL-API-KEY-HUIS-1-IN";         // <--- 3
```

`HUIS_NUMMER` staat al goed: `1` voor Huis 1 en `2` voor Huis 2. Elk huis heeft een eigen API-key:

| Huis | API-key |
| ----- | ----- |
| Huis 1 | `1ea52b1eb253f68030ccc1f570a6ef397c3489e5f8b20c63dcb6ccbcede6f683` |
| Huis 2 | `4dbb45c7777294e7c21d6c84c026e069e56cc86342b8324e6ca228a9a8c09082` |

De ESP32 werkt alleen met 2,4 GHz-wifi. Wifi waarbij je met een gebruikersnaam moet inloggen, wordt niet ondersteund.

> **Zet je wifi-wachtwoord nooit op GitHub.**

### 4. Uploaden

1. Schakel de 12V uit en sluit daarna de USB-kabel aan.
2. Kies het board **ESP32 Dev Module** en de juiste poort.
3. Upload de code.
4. Haal de USB-kabel los en schakel de 12V weer in.

## Testen

Open de seriële monitor op **115200 baud**. Bij een geslaagde meting verschijnt `METING OPGESLAGEN!`, en `LEDSTRIP: verbonden met de website` als de knop en slider gelezen worden.

| Commando | Functie |
| ----- | ----- |
| `meet` | Meteen een meting doen |
| `led info` | Stand van de ledstrip tonen |
| `led kleur 255 0 0` | Vaste kleur testen (rood, groen, blauw) |
| `led helder 0-255` | Vaste helderheid |
| `led helder auto` | Helderheid volgt weer het licht |
| `led lucht` | Terug naar de ppm-kleuren |

De luchtkwaliteit test je door op de ENS160 te ademen, of door een doekje met wat alcohol in de buurt te houden. Typ daarna `meet`. Laat geen vloeistof op de sensor of de print komen.

## Communicatie met de website

De website is in PHP geschreven. De ESP32 stuurt bij elke aanvraag zijn API-key mee in de header `X-API-Key`.

| Adres | Methode | Functie |
| ----- | ----- | ----- |
| `api.php` | POST | Meting versturen |
| `led_api.php?device_id=...` | GET | Stand van de knop en de slider ophalen |

Huis 1 meldt zich als `esp32-1` en Huis 2 als `esp32-2`.

**Velden van een meting:** `device_id`, `sample_id`, `temperature`, `light`, `eco2`, `is_test` en `ens_status`.

**Velden die de ESP32 uit `led_api.php` leest:** `handmatig` (knop aan of uit), `tint` (kleur van 0 tot 359) en `wacht_ms` (tijd tot de volgende vraag).

## Problemen oplossen

| Probleem | Oplossing |
| ----- | ----- |
| `WIFI MISLUKT` | Controleer de wifi-naam en het wachtwoord, en gebruik 2,4 GHz |
| `Verkeerde API-sleutel` | Controleer of de API-key bij het juiste huis hoort |
| `Te snel verzonden` (429) | Wacht tot de volgende meting |
| `TCP 443: MISLUKT` | Eenmalig: geen actie nodig. Vaak: controleer het wifi-signaal |
| Sensor op `FOUT` | Controleer de bedrading en de soldeerpunten van die sensor |
| Ledstrip wordt af en toe kort blauw | De ESP32 herstart waarschijnlijk: controleer de 5V en de seriële monitor |
| Verkeerde kleuren | Verander `NEO_RGB` in `leds.cpp` in `NEO_GRB` of `NEO_BRG` |

## Veiligheid

1. **Buckconverter:** stel hem met een multimeter af op **5,0V** voordat je de ESP32 aansluit. Sluit nooit 12V aan op de ESP32.
2. **USB en 12V:** gebruik ze niet tegelijk zolang de buckconverter de ESP32 voedt. Moet het toch voor een test, maak dan eerst de draad van `OUT+` naar de ESP32 los en laat GND verbonden.
3. **Datasignaal van de ledstrip:** de ESP32 stuurt 3,3V, terwijl de WS2811 officieel 5V verwacht. Houd de datadraad kort. Bij storingen of lange kabels is een levelshifter van 3,3V naar 5V aanbevolen.
4. **Keys:** de keys in deze README horen bij dit schoolproject. Wie ze heeft, kan inloggen op het dashboard en metingen naar de website sturen. Vervang ze als het station echt in gebruik blijft.
