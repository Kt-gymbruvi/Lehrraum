# SPEC: Thema der Stunde auf der Startseite (freigegeben 16.12.2026: eine Zeile unter den Karten)

Wunsch der Lehrkraft (16.12.2026): In „Meine Klassen“ auf der Startseite sehen, was in der laufenden Stunde dran ist
(Reihe, Stunde, Stichwort) – ohne die Tafel zu öffnen.

## Was die Lehrkraft sieht
- Unter der Reihe der Klassenkarten eine Zeile:
  **„Jetzt · 10g2 Biologie: Zellkern und Zellteilung, Stunde 3/13 – Mitose am Mikroskop“**.
- Läuft gerade keine Klasse: die nächste Stunde **heute** („Als Nächstes · 3./4. Stunde · 8g2 Biologie: …“).
  Danach (nachmittags, Wochenende, Ferien) keine Zeile.
- Fällt die Stunde laut Jahresplanung aus: „Jetzt · 7g2 Biologie: fällt aus“.
- Tipp auf die Zeile öffnet die Tafel der Klasse (wie die Karte).
- Die Karten selbst bleiben, wie sie sind (iPad quer ohne Rollen, CLAUDE.md der Startseite).

## Woher die Startseite das weiß
- Die Startseite kann Jahrespläne nicht selbst rechnen (Verteilen, Abhaken, Nachrücken stehen nur in
  `Lehrraum/src/kern/jahresplan.ts`). Deshalb **schreibt Lehrraum eine fertige Vorschau** auf das Gerät, die Startseite
  liest sie nur – wie schon das Lager `klassen` (`gemeinsam/klassen.js`).
- Ort: IndexedDB `lehrraum`, Lager `einstellungen`, Schlüssel `startseite:themen`:
  `{ schema: 'lehrraum/startseite-themen', version: 1, stand: <ISO-Zeit>, termine: [{ notenbuch, datum, platz,
  status: 'gehalten'|'ausgefallen'|'klausur', reihe?, nr?, von?, stichwort?, farbe? }] }` – alle Termine der nächsten
  14 Tage aller Klassen mit Jahresplan. Nur Titel, Stichworte und Zahlen, **keine Namen von Schülerinnen und Schülern**.
- Lehrraum schreibt sie, sobald es Pläne rechnet: Seite Jahresplanung, Zeitstrahl an der Tafel, nach dem Abgleich
  der Klassen und beim Start der App. Nichts geht an einen Server.
- Die Startseite findet mit `gemeinsam/stundenplan.js` die laufende Lerngruppe **und den Platz** (Doppelstunde) und
  sucht dazu den Eintrag mit heutigem Datum. Ist die Vorschau älter als heute, steht „(Stand: 14.12.)“ dahinter – dann
  wurde seither auf einem anderen Gerät abgehakt, ohne dass Lehrraum hier offen war.

## Etappen
- **T1 (Lehrraum):** `kern/startseite.ts` (Vorschau aus Plänen und Zuteilungen bilden, prüfen), Schreiben in
  `speicher/jahresplan.ts`, Aufrufe; Tests.
- **T2 (Startseite):** `gemeinsam/themen.js` (nur lesen, prüfen), `laufende` liefert zusätzlich den Platz,
  Zeile in `js/app.js`, Aussehen in `startseite.css` (hell/dunkel, 375 px bis Beamer); `werkzeuge/pruefen.mjs` und
  `werkzeuge/darstellung.mjs`.
- Erst T1 veröffentlichen (harmlos ohne T2), dann T2.

## Grenzen
- Gerätebezogen: Auf einem Gerät, auf dem Lehrraum nie geöffnet wurde, gibt es keine Zeile.
- Die Vorschau reicht 14 Tage; nach längerer Pause ohne Lehrraum verschwindet die Zeile.
- Uhrzeiten (`beginn`, `ende`) stehen in der Vorschau – die Startseite braucht dafür den entschlüsselten Stundenplan nicht.

## Nachtrag 16.12.2026 (Rückmeldung der Lehrkraft)
- Abends (heute keine Stunde mehr) zeigt die Startseite die nächste Doppelstunde der Vorschau: „Morgen · 1./2. Stunde …“, innerhalb einer Woche mit Wochentag, sonst mit Datum.
- Platz geändert: Die Zeile steht in der grünen Karte statt „Bereit für die nächste Stunde?“, weil sie unter den Klassenkarten bei 13 Klassen die Seite über den Bildschirm schob. Format der Vorschau unverändert, Lehrraum braucht keine Änderung.
