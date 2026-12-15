# SPEC – Video auf der Tafel

Stand: 15.12.2026 · Entscheidungen der Lehrkraft vom 15.12.2026 · Etappe V1 gebaut (Zweig `claude/lucid-davinci-uu6m2g`, nicht veröffentlicht)

## Wunsch der Lehrkraft (15.12.2026)
Videos auf der Tafel abspielen – „relativ einfach“, z. B. MP4-Dateien oder einen YouTube-Link.

## Entscheidungen der Lehrkraft (15.12.2026)
1. **YouTube zuerst**, MP4 später als eigene Etappe (Grenzen: 30 MB je Datei in `lr-dateien`, 150 MB je Stunden-Datei).
2. **Datenschutz wie im Klassenfunk:** youtube-nocookie.com, Verbindung erst nach dem Tipp, nur auf dem Gerät der
   Lehrkraft, neutrale Kachel statt YouTube-Vorschaubild.
3. **Direkt bauen** auf dem Arbeitszweig, nichts veröffentlichen.

## Etappe V1 – YouTube-Video als Start-Knopf (Datenmodell Version 20)
- **Kein eigenes Element**, sondern eine vierte Art des Start-Knopfs: `ziel: 'video'`, `zielId` = Video-Kennung
  (genau 11 Zeichen `A–Z a–z 0–9 _ -`), dazu `von`/`bis` in ganzen Sekunden (0 bis 36 000; `bis` nur nach `von`).
  Verschieben, Größe, Sperren, Rückgängig, Stunde/Bibliothek und das Weglassen auf Schülerseiten gelten damit wie bei
  den anderen Knöpfen. Version 20, weil ein Gerät mit Version 19 den unbekannten Knopf sonst still verwerfen und beim
  Speichern löschen würde. Umwandlung 19 → 20: nichts zu tun.
- **Aussehen:** dunkle Kachel mit weißem Abspiel-Dreieck und orangefarbener Zeitleiste, darunter Titel und
  „Video · 1:30–2:45“. Kein Vorschaubild – vor dem Tipp geht keine Verbindung zu YouTube.
- **Anlegen:**
  - YouTube-Link mit **Strg + V** oder „Einfügen“ im Menü nach langem Drücken → Video-Knopf an der Stelle, Titel
    „YouTube-Video“, Startzeit aus dem Link (`?t=90`, `&t=1m30s`, `?start=90`). Erkannt werden `youtube.com/watch?v=`,
    `youtu.be/`, `shorts/`, `embed/`, `live/`, `youtube-nocookie.com/embed/` – nur ein Link allein, kein Text mit Link
    darin. Liegt ein Vorschaubild mit in der Zwischenablage, gilt trotzdem der Link.
  - **„Unterricht“ → „YouTube-Video“**: Felder Link, Titel, Anfang, Ende (`m:ss`, `h:mm:ss` oder Sekunden), Knopf
    „Auf die Tafel“. Ist ein Video-Knopf ausgewählt, stehen seine Angaben in den Feldern und „Knopf ändern“ ändert ihn
    (so bekommt ein eingefügtes Video seinen Titel).
- **Abspielen:** Tipp auf den Knopf (jedes Werkzeug außer Auswahl, auch beim Präsentieren) oder „Starten“ in der
  Auswahlleiste → Player groß über allem (`tafel/Videospieler.tsx`, in `<body>`), iframe
  `https://www.youtube-nocookie.com/embed/<id>?autoplay=1&rel=0&playsinline=1&start=…&end=…`,
  `referrerpolicy="strict-origin-when-cross-origin"` (ohne Referrer verweigert YouTube das Einbetten). Schließen mit ×,
  Esc oder Tipp daneben. Solange das Video läuft, blättern Presenter-Tasten nicht weiter. Darunter der Ausweg „bei
  YouTube öffnen“ (neuer Tab), falls das Schulnetz YouTube sperrt oder das Video nicht eingebettet werden darf.
- **Nie auf Schülergeräten:** Video-Knöpfe sind Start-Knöpfe und fallen beim Mitmachen weg.
- Code: `kern/video.ts` (Link, Zeiten, Adressen), `kern/modell.ts`, `kern/startknopf.ts`, `kern/einfuegen.ts`,
  `tafel/zeichnen.ts`, `tafel/Videospieler.tsx`, `tafel/Tafel.tsx`, `tafel/Unterrichtwahl.tsx`, Symbol `video`.
- Tests: `src/test/video.test.tsx`.

## Offen / später
- **MP4** (Etappe V2): Datei auf dem Gerät, im Abgleich verschlüsselt; Grenzen 30 MB (Bucket) bzw. 150 MB (Stunde).
- Am Gerät prüfen: Schulnetz (YouTube erreichbar?), iPad (Autoplay, Vollbild im Player), SMART Board.
