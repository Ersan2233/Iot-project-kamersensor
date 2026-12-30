# Website van het sensorstation

PHP met een SQLite-database. Alleen de map `public` mag via het internet bereikbaar zijn.

**Installeren**
1. Zet `public` en `private` naast elkaar op de server en stel `public` in als hoofdmap van de site.
2. Kopieer `private/config_voorbeeld.php` naar `private/config.php` en vul je eigen sleutels in (64 hexadecimale tekens).
3. De database `private/data/metingen.sqlite` wordt vanzelf aangemaakt.

| Bestand | Functie |
| ----- | ----- |
| `public/index.php` | Login en dashboard |
| `public/dashboard.js` | Meetwaarden en grafieken |
| `public/api.php` | Ontvangt metingen van de ESP32 |
| `public/data.php`, `export.php` | Gegevens voor de grafieken en CSV |
| `public/led.php`, `led.js` | Knop en kleurslider voor de ledstrip |
| `public/led_api.php` | De ESP32 vraagt hier de kleur op |
| `private/app.php` | Database, login en beveiliging |

`config.php` en de database staan bewust niet op GitHub.
