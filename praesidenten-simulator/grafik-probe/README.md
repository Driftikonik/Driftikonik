# Grafik-Probe (3D)

Eine spielbare Probe der neuen 3D-Grafik für den Präsidenten-Simulator.

* **Kandidat erstellen**: 5 echte 3D-Figuren, Name, Parteifarbe, Stärke, Bühne vor dem Rathaus
* **Rathausplatz** bei Tag, Abend und Nacht: Schatten, nasse Spiegelungen, Laternen, Passanten
* „Sprechen“ und „Rathaus betreten“ funktionieren (Kapitel 1)

## Starten

Die Seite braucht einen kleinen Webserver (direkt aus der Datei öffnen geht nicht):

```
cd praesidenten-simulator/grafik-probe
python3 -m http.server 8095
```

Dann im Browser `http://localhost:8095/` öffnen.

Nützliche Zusätze an der Adresse:

| Zusatz | Wirkung |
| --- | --- |
| `?szene=platz` | direkt auf den Rathausplatz |
| `&zeit=tag` / `abend` / `nacht` | Tageszeit |
| `&q=hoch` / `mittel` / `niedrig` | Qualität (Handy wählt selbst „mittel“) |
| `&figur=Business_Female_01` | Figur |

## Aufbau

* `js/core.js`: Renderer, Nachbearbeitung, Himmel (Sonne wird aus dem Himmelslicht genommen, damit Schatten sichtbar bleiben)
* `js/city.js`: Rathaus, Häuser, Straßen, Laternen, Bäume, nasser Boden
* `js/people.js`: Rocketbox-Figuren und Bewegungen
* `js/editor.js`: Kandidat erstellen
* `js/platz.js`: Rathausplatz, Steuerung, Auftrag
* `werkzeuge/`: Umwandlung der Figuren, Download der Poly-Haven-Dateien, Fotos, Test

Lizenzen der Modelle: siehe `LIZENZEN.md`.
