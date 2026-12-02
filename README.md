# 🌳 Community-Survival

3D-Multiplayer-Survival im Browser – kinderfreundlich (ab 6), läuft am Handy und am PC.

Bäume, Steine und Beeren sammeln, Lagerfeuer bauen und gemeinsam die Nächte überleben.
Nachts kommen freche Schleime (kein Blut, nur 1 Herz Schaden mit Pause) – am Lagerfeuer ist man sicher.

**Features:** große Insel mit Hügeln, Seen und Strand · Tag/Nacht mit Sonne, Mond und Sternen · Schatten · Wellen · animierte Spielfiguren · Hasen · Minikarte · Sounds · Ziel-Ring zeigt, was man gerade sammeln kann.

## Lokal starten
```
npm install
npm start
```
Dann http://localhost:3000 öffnen.

## Auf Render deployen
1. Repo auf GitHub hochladen.
2. render.com → **New → Web Service** → Repo wählen (oder **New → Blueprint**, die `render.yaml` wird erkannt).
3. Build Command `npm install`, Start Command `npm start`. Fertig – Link in den WhatsApp-Kanal posten.

Hinweis: Im Gratis-Tarif schläft der Server nach 15 Min ohne Besucher ein; der erste Aufruf dauert dann ca. 1 Minute.

## Steuerung
| | Handy | PC |
|---|---|---|
| Laufen | Stick links | WASD / Pfeile |
| Umschauen | rechts wischen | Maus ziehen |
| Schlagen/Sammeln | ⛏️ | Leertaste |
| Essen | 🫐 | E |
| Lagerfeuer (5 Holz + 2 Steine) | 🔥 | F |
| Chat | 💬 | Enter |
