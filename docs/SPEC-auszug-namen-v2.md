# SPEC – Auszug „namen“ Version 2: Stundenpläne mit „gültig ab“ und Vorgänger

Stand: 15.12.2026 · Entscheidungen der Lehrkraft vom 15.12.2026 · **freigegeben am 15.12.2026** · N1 veröffentlicht am 15.12.2026 · N2 umgesetzt (Notenbuch, nicht veröffentlicht)

Betrifft drei Repos: Notenbuch (schreibt den Auszug), Startseite (`gemeinsam/stundenplan.js`) und Lehrraum
(`src/kern/klassen.ts`, künftig `src/kern/jahresplan.ts`). Anlass: Jahresplanung (`SPEC-jahresplanung.md`).

## Ausgangslage (Notenbuch `main`, f466617, gelesen am 15.12.2026)
- Der Auszug `notenbuch/namen` Version 1 wird in `namenListe()`/`stundenplanAuszug()` gebildet und nach jedem
  Speichern über `namenAbgleichen()` in `lr_tresore` (Art `namen`) geschrieben – nur mit Anmeldung und Freigabe
  „Namen für die Tafel“.
- `klassen[]`: `id`, `name`, `fach` („Biologie“ | „Sport“ | „Anderes Fach“), `stufe` („Sek I“ | „Sek II“),
  `schuljahr` („2026/27“), `halbjahr` (1 | 2), `archiviert`, `schueler[]` (`id`, `vorname`, `nachname`).
  Kein Jahrgang, kein gA/eA.
- `stundenplan`: `stunden[]` (`von`, `bis` je Platz; fest 5 Doppelstunden-Plätze „1./2.“ bis „9./10.“, nur die Zeiten
  sind änderbar) und `plan` (`Mo-0` jede Woche, `Mo-0@g`/`Mo-0@u` gerade/ungerade ISO-KW mit Vorrang, `__none` = in
  dieser Woche frei → Kennung einer **nicht archivierten** Lerngruppe).
- Es gibt **nur einen** Stundenplan; jede Änderung überschreibt ihn.
- „Als neues Halbjahr kopieren“ legt eine Lerngruppe mit **neuer Kennung** an und hängt alle Stundenplan-Einträge
  sofort auf sie um. Lehrraum legt dazu eine neue Klasse an (Kennung aus der Notenbuch-Kennung) und archiviert die
  alte. Schuljahresabschluss „Nur Schülerliste“ behält die Kennung.
- Ferien, Feiertage und Ausfall kennt das Notenbuch nicht.

## Entscheidungen der Lehrkraft (15.12.2026)
1. **Stundenpläne mit „gültig ab“.** Im Notenbuch der aktuelle Plan und höchstens ein kommender mit Datum.
2. **Vorgänger im Auszug.** Beim Kopieren für das neue Halbjahr merkt sich die neue Lerngruppe die alte Kennung.
3. **Lehrstoff bleibt im Notenbuch.** Gehalten/ausgefallen protokolliert nur Lehrraum.
4. **Jahrgang und gA/eA pflegt Lehrraum**, das Notenbuch bleibt dafür unverändert.
5. **Tafel geht beim Halbjahreswechsel nicht über** – neue, leere Tafel wie heute; nur Jahresplan und Protokoll folgen
   dem `vorgaenger`.

## Format Version 2
```js
{ schema: 'notenbuch/namen', version: 2,
  klassen: [{ id, name, fach, stufe, schuljahr, halbjahr, archiviert,
              vorgaenger: '<Kennung>' | undefined,      // neu: Lerngruppe, aus der diese kopiert wurde
              schueler: [{ id, vorname, nachname }] }],
  stundenplaene: [                                       // ersetzt `stundenplan`
    { ab: null,         stunden: [{ von, bis }], plan: { 'Mo-0': '<Kennung>', … } },   // gilt ohne Anfang
    { ab: '2027-02-01', stunden: [{ von, bis }], plan: { … } }                         // kommender Plan
  ] }
```
- **Regel (überall gleich):** Am Tag `d` gilt der Eintrag mit dem größten `ab ≤ d`; `ab: null` gilt vor allen
  anderen. Innerhalb eines Plans gelten die Regeln von Version 1 unverändert (`@g`/`@u` vor jeder Woche, `__none`).
- `ab`: `JJJJ-MM-TT`, aufsteigend sortiert, keine doppelten Daten, genau ein Eintrag mit `null`, höchstens 6 Einträge.
- **Vergangene Pläne des laufenden Schuljahrs bleiben im Auszug** (für die Lehrkraft unsichtbar), damit Startseite und
  Lehrraum jedes Datum des Schuljahrs gleich ausrechnen. In ihnen dürfen Kennungen archivierter Lerngruppen stehen;
  im aktuellen und kommenden Plan wie bisher nur nicht archivierte. Beim Schuljahresabschluss entfallen sie.
- `vorgaenger` nur, wenn es die Kennung im Notenbuch (auch archiviert) noch gibt; sonst weglassen.
- Weiterhin nie im Auszug: Noten, Fehlzeiten, Notizen, Nachteilsausgleiche, Geburtsjahr, Geschlecht, Lehrstoff, Räume.

## Notenbuch
- Speicher: `S.timetable` bleibt der aktuelle Plan, gültig seit `S.timetableAb` (null = ohne Anfang). Neu
  `S.timetableNext = { ab, plan }` (höchstens einer) und `S.timetablePast = [{ ab, plan }]` (nur laufendes Schuljahr,
  höchstens 3; fällt der älteste weg, gilt der nächste ohne Anfang). Zeiten (`S.settings.periods`) gelten für alle.
- Umstellen: Beim Öffnen und jede Minute gilt `heute ≥ ab` → der bisherige Plan wandert nach `timetablePast`,
  `timetableNext` wird `timetable`. Danach Auszug neu schreiben.
- Oberfläche Stundenplan: Umschalter „Aktuell | Ab … (neu)“; „Neuen Stundenplan anlegen ab …“ (Datum, Vorschlag
  1. Februar bzw. 1. August, Inhalt als Kopie des aktuellen); „Kommenden Plan löschen“. Wochennavigation zeigt für
  jede Woche den dann gültigen Plan.
- „Als neues Halbjahr kopieren“: setzt `vorgaenger` an der neuen Lerngruppe; hängt die Einträge im aktuellen **und**
  im kommenden Plan um (geändert bei der Umsetzung: sonst fiele die alte, meist gleich archivierte Lerngruppe bis zum
  Wechsel aus dem Plan). Vergangene Pläne bleiben unverändert.
- Löschen einer Lerngruppe entfernt sie aus aktuellem und kommendem Plan, nicht aus vergangenen.
- Format des Tresors `notenbuch` (lokal und Server) bekommt nur neue, optionale Felder; ältere Sicherungen bleiben
  lesbar (fehlende Felder = leer).

## Startseite (`gemeinsam/stundenplan.js`)
- `pruefe` nimmt Version 1 (`stundenplan` → `[{ ab: null, … }]`) und Version 2 (`stundenplaene`) an.
- `laufende(…, jetzt)` wählt zuerst den Plan nach der Regel oben, dann wie bisher die Stunde.
- `node werkzeuge/pruefen.mjs`; Prüfung im Browser mit nachgebautem Auszug (v1 und v2, Datum vor/nach `ab`).

## Lehrraum
- `pruefeNamensliste` nimmt Version 1 und 2 an (heute nur `version === 1`), übernimmt zusätzlich `stufe`,
  `schuljahr`, `halbjahr`, `vorgaenger` und die Stundenpläne (eigene Prüfung `pruefeStundenplaene`, Regel
  `planAm(plaene, datum)` in `src/kern/`, ohne Browser getestet – gleiche Fälle wie die Startseite).
- **Vorgänger:** Taucht eine Lerngruppe mit `vorgaenger` auf, gehen Jahresplan und Protokoll der Vorgänger-Klasse
  im selben Schuljahr auf die neue Klasse über (Kennung im Jahresplan ersetzen, `geaendertAm` setzen). Die Tafel geht
  **nicht** über: Die neue Klasse bekommt wie bisher eine neue, leere Tafel; die alte bleibt bei der archivierten Klasse.
- Jahrgang und gA/eA: Feld an der Klasse bzw. im Jahresplan (`jahrgang`, `niveau`), Vorschlag wie bisher aus dem Namen.

## Reihenfolge (damit nichts bricht)
1. **N1 – Leser:** Startseite und Lehrraum lesen Version 1 und 2. Veröffentlichen erst nach Zustimmung.
2. **N2 – Notenbuch:** kommender Plan, Verlauf, `vorgaenger`; schreibt ab dann Version 2. Erst veröffentlichen, wenn
   N1 auf beiden Seiten live ist – sonst verlieren die alten Leser Klassen und Stundenplan.
3. **Jahresplanung J1 ff.** nutzt `planAm` und `vorgaenger`.

## Tests
- Lehrraum (Vitest): Prüfung v1/v2, kaputte Einträge (falsches Datum, zwei `null`, unsortiert, > 6), `planAm` an den
  Grenzen (Tag vor/an `ab`, KW 53 → KW 1 = zwei ungerade Wochen, `__none` im kommenden Plan), Vorgänger-Übergang.
- Startseite und Notenbuch haben keine automatischen Tests: Prüfung im Browser mit nachgebauten Auszügen; Umstellen
  über ein vorgestelltes Datum; Abgleich echt nur mit zwei Geräten.
