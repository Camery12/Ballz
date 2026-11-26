# BALLZ ⚽💥

Ein Online-Multiplayer-Ballkampfspiel im Browser. Wähle jede Runde einen von **3 zufälligen Bällen**,
lenke ihn durch die Neon-Arena und ramme deine Gegner, bis nur noch einer übrig ist.

## Spielprinzip

- **Match = 5 Runden.** Pro Runde bekommst du **3 Bälle zur Auswahl** (gewichtet nach Seltenheit).
- **1× pro Match: Freie Wahl** – nimm stattdessen einen beliebigen Ball aus deinem Inventar.
- **Neu würfeln** kostet 3 ◆ Diamanten.
- Bälle prallen automatisch durch die Arena. **Maus halten** (oder WASD / Finger halten) lenkt deinen Ball,
  **Leertaste / Rechtsklick / DASH-Button** gibt einen Sprint mit extra Schaden.
- Nach 25 s schrumpft die **Zone** – außerhalb nimmst du Schaden.
- Punkte: Platz 1 → 5, Platz 2 → 3, Platz 3 → 1, jeder Kill → 2.
- Du verdienst **Münzen** (Kills, Runden, Platzierung) und **Diamanten** (Rundensiege, Matchsieg).
- Im **Shop** ziehst du mit Münzen oder Diamanten neue Bälle (Gacha). Doppelte werden in Münzen umgewandelt.
- **Tagesbonus**: einmal täglich gratis Münzen und Diamanten.

## 18 Bälle

| Selten | Episch | Legendär |
|---|---|---|
| Glutball – Feuerspur | Blitzball – Kettenblitz | Supernova – Schockwellen-Explosion |
| Frostball – verlangsamt | Kreissäge – rotierende Klingen | Schwarzes Loch – Gravitationsfelder |
| Stachelball – wirft Schaden zurück | Magnetball – zieht Gegner an | Prismaball – Laserfächer |
| Flummi – schneller pro Abprall | Minenleger – legt Minen | Hydra – teilt sich beim Tod |
| Giftball – stapelbares Gift | Vampirball – Lebensraub | |
| Koloss – riesig & schwer | Phasenball – teleportiert sich | |
| | Raketenball – zielsuchende Raketen | |
| | Ägis – Energieschild | |

## Starten (lokal)

```bash
npm install
npm start
```

Dann im Browser <http://localhost:3000> öffnen. Mehrere Tabs/Geräte im selben Netzwerk können zusammen spielen.

- **Online spielen** – automatisches Matchmaking (fehlende Spieler werden mit Bots aufgefüllt)
- **Privater Raum** – erstellt einen 4-stelligen Code für Freunde; der Host startet das Match
- **Offline gegen Bots** – läuft komplett im Browser, auch ohne Server

## Online stellen

Der Server ist ein einzelner Node.js-Prozess (HTTP + WebSocket auf demselben Port, `PORT` wird aus der Umgebung gelesen).

**Render.com (kostenlos):** Repository verbinden → „New Blueprint“ → `render.yaml` wird automatisch erkannt.
Alternativ geht jeder Node-Host (Railway, Fly.io, eigener VPS): `npm install && npm start`.

## Technik

- `server.js` – statische Dateien, WebSocket-Räume, 60 Hz Simulation, 20 Hz Snapshots
- `public/shared/` – Ball-Daten und Spielsimulation (läuft identisch auf Server und im Offline-Modus)
- `public/js/render.js` – Canvas-Renderer: Neon-Glow, Partikel, Trails, Schockwellen, Screen-Shake
- `public/js/sprites.js` – alle Bälle werden prozedural gezeichnet (keine Bilddateien)
- `public/js/audio.js` – Soundeffekte und Musik per WebAudio-Synthesizer
- Fortschritt (Münzen, Diamanten, Inventar) wird im Browser gespeichert (`localStorage`)
