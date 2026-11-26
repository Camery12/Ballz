# BALLZ ⚽💥

Ein Online-Multiplayer-Ballkampfspiel im Browser. Wähle jede Runde einen von **3 zufälligen Bällen**,
lenke ihn durch die Neon-Arena und ramme deine Gegner, bis nur noch einer übrig ist.

## Spielprinzip

- **1 gegen 1** in einem Neon-Kasten. Jeder hat **3 Herzen** – wer zuerst alle verliert, verliert das Duell.
- Jede Runde:
  1. **Ball wählen** – 3 zufällige Bälle zur Auswahl. **1× pro Match** darfst du stattdessen gratis
     einen beliebigen Ball aus deinem Inventar nehmen („Alle Bälle“). **Neu würfeln** kostet 3 ◆.
  2. **Ziel einstellen** – klicke/ziehe die Startrichtung und drücke **„Ziel fixieren“**.
  3. **Kampf** – die Bälle prallen von alleine durch den Kasten und setzen ihre Fähigkeiten ein.
     Die Zahl auf dem Ball sind seine Lebenspunkte. Nach 25 s rücken die Wände zusammen.
- Wer die Runde verliert, verliert ein Herz.
- Du verdienst **Münzen** und **Diamanten** und ziehst damit im **Shop** neue Bälle.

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

## Windows-Spiel (.exe mit Installer)

Der Installer **BALLZ-Setup-x.y.z.exe** wird automatisch von GitHub gebaut
(Workflow `.github/workflows/windows-installer.yml`, läuft auf einem Windows-Rechner von GitHub):

1. Auf GitHub im Repository auf **Actions** → **„Windows-Installer bauen“** → neuesten Lauf öffnen
2. Unten bei **Artifacts** auf **BALLZ-Setup** klicken → ZIP entpacken → `BALLZ-Setup-1.0.0.exe` starten
3. Wird ein Tag wie `v1.0.0` gepusht, landet der Installer zusätzlich unter **Releases**

Windows zeigt beim ersten Start evtl. „Der Computer wurde durch Windows geschützt“, weil der Installer
nicht signiert ist → **Weitere Informationen → Trotzdem ausführen**.

**Online spielen ohne Server und ohne IP:** Die Spieler verbinden sich direkt miteinander (Peer-to-Peer
über WebRTC). Ein kostenloser öffentlicher Vermittlungsdienst (PeerJS) bringt sie zusammen.
„Online spielen“ sucht automatisch einen Gegner, „Privaten Raum erstellen“ gibt einen 4-stelligen Code für Freunde.

**Automatische Updates:** Jeder Push baut eine neue Version (1.0.<Build-Nummer>) als GitHub-Release.
Die installierte App prüft beim Start und alle 30 Minuten auf Updates, lädt sie im Hintergrund
und installiert sie beim Neustart.

Selbst bauen (auf Windows): `npm install` und dann `npm run dist:win` → Installer liegt in `dist/`.
Desktop-App ohne Installer testen: `npm run app`.

## Starten (Browser / Server)

```bash
npm install
npm start
```

Dann im Browser <http://localhost:3000> öffnen. Mehrere Tabs/Geräte im selben Netzwerk können zusammen spielen.

- **Online spielen** – sucht einen Gegner; ist nach 8 Sekunden keiner da, kommt ein Bot
- **Privater Raum** – erstellt einen 4-stelligen Code für deinen Freund; sobald er beitritt, startet das Duell
- **Offline gegen Bots** – läuft komplett im Browser, auch ohne Server

## Online stellen

Der Server ist ein einzelner Node.js-Prozess (HTTP + WebSocket auf demselben Port, `PORT` wird aus der Umgebung gelesen).

**Render.com (kostenlos):** Repository verbinden → „New Blueprint“ → `render.yaml` wird automatisch erkannt.
Alternativ geht jeder Node-Host (Railway, Fly.io, eigener VPS): `npm install && npm start`.

## Technik

- `server.js` – statische Dateien, WebSocket-Duellräume, 60 Hz Simulation, 20 Hz Snapshots
- `desktop/` – Electron-Desktop-App (startet den Server und öffnet das Spielfenster)
- `public/shared/` – Ball-Daten und Spielsimulation (läuft identisch auf Server und im Offline-Modus)
- `public/js/render.js` – Canvas-Renderer: Neon-Glow, Partikel, Trails, Schockwellen, Screen-Shake
- `public/js/sprites.js` – alle Bälle werden prozedural gezeichnet (keine Bilddateien)
- `public/js/audio.js` – Soundeffekte und Musik per WebAudio-Synthesizer
- Fortschritt (Münzen, Diamanten, Inventar) wird im Browser gespeichert (`localStorage`)
- Schriftarten „Lilita One“ und „Nunito“ (SIL Open Font License) liegen in `public/fonts/`
