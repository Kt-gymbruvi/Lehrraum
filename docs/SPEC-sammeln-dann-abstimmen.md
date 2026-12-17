# SPEC – Zettel sammeln, dann abstimmen – in einem Durchgang

Stand: 17.12.2026 · Entscheidungen der Lehrkraft vom 17.12.2026 · Etappe A1 veröffentlicht (17.12.2026), Migration 026 ausgeführt
Baut auf SPEC-whiteboard (W4 „Zettel sammeln“, W5 „Abstimmen“), SPEC-schuelerseiten (Mitmachen, Migrationen 017–022),
SPEC-unterricht-steuern (Migrationen 023/024) und SPEC-mitmachen-knoepfe (M1, Knopf „Zettel sammeln“) auf.

## Wunsch der Lehrkraft (17.12.2026)
Zettel einsammeln und gleich im Anschluss darüber abstimmen – in einem Durchgang, ohne Mitmachen neu zu starten
(kein neuer QR-Code, die Schüler bleiben unter ihrem Namen angemeldet).

## Entscheidungen der Lehrkraft (17.12.2026)
1. **Restzettel werden vorher gelegt:** „Jetzt abstimmen“ legt Zettel, die noch nicht auf der Tafel liegen, zuerst wie
   „Auf die Tafel (n)“ in einen Abschnitt; erst dann beginnt die Abstimmung. Nichts geht verloren.
2. **Zur Wahl stehen nur die eingesammelten Zettel** dieser Runde – auch wenn auf der Seite andere Zettel liegen.
3. **Zeit: mindestens 5 Minuten.** Die Zeit läuft weiter; sind beim Wechsel weniger als 5 Minuten übrig, wird auf
   5 Minuten ab jetzt verlängert. „10 Minuten mehr“ bleibt.
4. **Umfang: Fenster und Zettel-Knopf.** „Jetzt abstimmen“ im Fenster „Mitmachen“, dazu am Knopf „Zettel sammeln“ die
   Einstellung „danach abstimmen mit 1/3/5 Punkten“, damit die ganze Phase beim Planen vorbereitet ist.
   Ein allgemeiner Wechsel zwischen allen Arten ist **nicht** Teil dieser Spezifikation (kann später auf demselben
   Mechanismus aufbauen).

## Heutiger Stand (zum Vergleich)
- Die Art eines Mitmachens steht in den verschlüsselten Sitzungsdaten (`lr_sitzungen.iv/daten`, Migration 017). Sie
  werden beim Start einmal geschrieben; es gibt keine Funktion, mit der die Lehrkraft sie ändert.
- Die Schülergeräte laden die Sitzungsdaten einmal (`lr_mitmachen_laden`, groß) und holen danach alle 5 s nur den
  kleinen Stand (`lr_mitmachen_stand`: Ende, Pause, belegte Plätze, Material, Klassenfunk, Quizzo).
- Je Platz gibt es **eine** Abgabe (`lr_abgaben`). Beim Sammeln ist sie eine Seite mit Zetteln, beim Abstimmen eine
  Seite mit je einem Zettel pro bepunkteter Option (`kern/abstimmen.ts`). Beim Zählen werden fremde Kennungen
  verworfen – alte Sammel-Abgaben zählen also nie als Stimmen.

## Teil A – Server: Migration 026 (im Quizzo-Repo wie 022–024; 025 ist dort schon vergeben, SQL zum Kopieren für die Lehrkraft)
- Spalte `runde integer not null default 0` an `lr_sitzungen`.
- Funktion `lr_sitzung_daten(p_code text, p_iv text, p_daten text)`: nur die Lehrkraft der Sitzung, nur solange sie
  läuft (`now() < ende`); prüft Code, `iv` (12–32 Zeichen) und `daten` (höchstens 4 000 000 Zeichen) wie 017; ersetzt
  `iv` und `daten` und zählt `runde` um eins hoch.
- `lr_mitmachen_stand` liefert zusätzlich `'runde', s.runde` (sonst wie 024).
- Rechte wie bisher: `lr_sitzung_daten` nur `authenticated`, `lr_mitmachen_stand` für `anon` und `authenticated`.
- **Datenschutz:** Der Server sieht weiter nur verschlüsselte Daten und eine Zahl – keine Namen, keine Frage, keine
  Zettel. Ändert keine bestehenden Daten.
- Ohne Migration 026: „Jetzt abstimmen“ meldet „Dafür fehlt auf dem Server noch Migration 026 …“ (wie bei 022–024);
  alles andere läuft weiter.

## Teil B – Lehrkraft: „Jetzt abstimmen“ im Fenster „Mitmachen“
- Bei laufendem „Zettel sammeln“ (Zeit nicht um) steht unter den Zetteln ein Bereich **„Danach abstimmen“** mit Punkten
  je Schüler (1, 3, 5; Vorgabe 3 bzw. die Einstellung des Knopfs) und dem Knopf **„Jetzt abstimmen“**.
- Ablauf beim Tippen:
  1. Liegen noch Zettel nicht auf der Tafel, werden sie wie mit „Auf die Tafel (n)“ gelegt (ein Befehl, rücknehmbar).
  2. Zur Wahl: alle Zettel, die in dieser Freigabe auf die Tafel gelegt wurden und dort noch liegen, mit ihrem
     **aktuellen** Text (in der Tafel inzwischen bearbeitet oder gelöscht → so übernommen). Leere fallen weg. Höchstens
     40 (wie beim Abstimmen heute); sind es mehr, Hinweis und die ersten 40 in Lesefolge.
  3. Frage = Frage des Sammelns. Neue Sitzungsdaten = bisherige ohne `sammeln`, mit `abstimmen` – verschlüsselt mit
     demselben Sitzungsschlüssel, gesendet über `lr_sitzung_daten`.
  4. Zeit: weniger als 5 Minuten übrig → Ende auf jetzt + 5 Minuten.
  5. Das Fenster zeigt ab jetzt die Abstimmung (Rangliste, „Punkte an die Zettel“, „… und ordnen“) wie ein normales
     Abstimmen. Bisherige Abgaben werden nicht mehr als Zettel gelesen.
- Kein Zettel auf der Tafel (alle gelöscht) → Knopf gesperrt mit Hinweis.
- Die Rangliste ordnet die Zettel; „Punkte an die Zettel“ wirkt wie beim normalen Abstimmen auf die gezeigte Seite
  (liegen die Zettel woanders, sagt ein Hinweis, zu welcher Seite man wechseln soll).
- Welche Zettel aus diesem Sammeln stammen, merkt sich das Gerät je Freigabe (`lehrraum-gelegt-<Code>` im
  localStorage, nur Kennungen und Erkennungszeichen): Nach dem Schließen und Öffnen des Fensters kommt nichts doppelt
  auf die Tafel. „Fertig – Rest löschen“ vergisst es.

## Teil C – Schülergeräte
- Der kleine Stand bringt `runde`. Ist sie größer als beim Laden, holt das Gerät die Sitzungsdaten einmal neu
  (`lr_mitmachen_laden`) und wechselt die Ansicht: von „Zettel einschicken“ zu „Punkte verteilen“ – ohne Neuladen,
  ohne neue Namenswahl, spätestens nach 5 s. Ein kurzer Hinweis: „Jetzt wird abgestimmt.“
- Schreibt ein Schüler gerade einen Zettel, geht der nicht verloren: Was schon gesendet ist, liegt an der Tafel; ein
  ungesendeter Entwurf verfällt mit Hinweis „Das Einschicken ist vorbei.“
- Ohne `runde` im Stand (Migration fehlt) ändert sich nichts.

## Teil D – Knopf „Zettel sammeln“: danach abstimmen (Datenmodell Version 22)
- Am Knopf neu `abstimmen?: 1 | 3 | 5` (Punkte je Schüler); fehlt: keine Abstimmung vorbereitet.
  **Version 22**, damit ein Gerät mit Version 21 das Feld nicht still verwirft. Umwandlung 21 → 22: nichts zu tun.
- Einstellung in beiden Feldern (Unterricht → Zettel sammeln; Mitmachen → Für später vorbereiten): Schalter
  „Danach abstimmen“ mit 1/3/5 Punkten. Untertitel z. B. „Zettel sammeln · 3 je Schüler · dann abstimmen“.
- Beim Tipp auf den Knopf geht die Einstellung mit dem Auftrag ins Fenster: „Jetzt abstimmen“ ist dann mit diesen
  Punkten vorbelegt. **Gestartet wird die Abstimmung immer von Hand** (die Lehrkraft entscheidet, wann genug Zettel da sind).

## Tests
- Kern: neue Sitzungsdaten für den Wechsel (ohne `sammeln`, mit `abstimmen`, gleiche Plätze und Klasse), Optionen aus
  den gelegten Zetteln (bearbeitet, gelöscht, leer, mehr als 40), Zeitregel (unter 5 Minuten → 5 Minuten).
- Fenster gegen den nachgestellten Server: sammeln → zwei Zettel, einer noch nicht gelegt → „Jetzt abstimmen“ legt ihn,
  schreibt neue Sitzungsdaten, verlängert die Zeit, zeigt die Rangliste; Stimmen zählen nur für die gelegten Zettel;
  fehlende Migration → Meldung.
- Schülerseite: Stand mit höherer Runde → Ansicht wechselt zu „Punkte verteilen“ unter demselben Namen.
- Modell: Version 22, `abstimmen` am Knopf nur 1/3/5 und nur beim Zettel-Knopf; Knopf → Auftrag → vorbelegte Punkte.

## Offene Risiken
- Schüler, die die Seite vor dem Veröffentlichen geöffnet haben, kennen `runde` nicht und bleiben beim Zettelschreiben
  (Neuladen hilft). Im Unterricht vorher einmal neu laden lassen.
- Migration 026 muss vor dem Veröffentlichen ausgeführt sein, sonst meldet „Jetzt abstimmen“ den Fehler.
- Am echten Gerät prüfen: Wechsel auf 25–30 Handys gleichzeitig (ein großer Abruf je Gerät).
