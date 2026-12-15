# SPEC – Jahresplanung

Stand: 15.12.2026 · Entscheidungen der Lehrkraft vom 15.12.2026 · **freigegeben am 15.12.2026**

## Wunsch der Lehrkraft (15.12.2026)
Eine Jahresplanung, die „mehr oder weniger automatisch“ aus den Kerncurricula entsteht: Übersicht über das ganze
Jahr und alle Themen, verknüpft mit dem Stundenplan, sodass jede Woche zu sehen ist, welches Thema in welcher Stunde
dran ist.

## Entscheidungen der Lehrkraft (15.12.2026)
1. **Variante B:** Jahresplanung als Bereich in Lehrraum (nicht als öffentliche Seite auf der Startseite, noch keine
   Planung einzelner Stunden mit Bibliothek/Unterrichtseinheiten).
2. **Erster Plan für Biologie Sek II und Biologie Sek I.** Sport später (braucht feste Lagen nach Jahreszeit und Halle).
3. **Der schulinterne Arbeitsplan liegt vor** und wird hochgeladen; er ist die Hauptgrundlage für Reihenfolge und
   Stundenumfang. Das KC dient der Prüfung, ob alle Kompetenzen vorkommen.

## Grundsätze
- **Keine KI-Aufrufe aus der App.** „Automatisch“ heißt: Claude erzeugt den Plan einmal im Schuljahr in einer
  Sitzung (aus Arbeitsplan, KC, Ferien und Stundenkonto) als Datei `jahresplan-<schuljahr>.json`. Die App prüft sie
  beim Einspielen wie jede Datei (`pruefeJahresplan`), zeigt sie an und lässt alles von Hand ändern.
- **Drei Ebenen, nur die oberste wird geplant:** Jahr = Reihen mit Stundenkonto; Woche = von der App ausgerechnet
  (Reihen der Reihe nach auf die echten Termine aus dem Stundenplan); Stunde = optionales Stichwort. Fällt ein Termin
  aus, rückt alles nach. Keine fest an Daten gebundenen Stundenthemen (wären nach dem ersten Ausfall falsch).
- **Keine Schülerdaten.** Der Plan enthält nur Klasse (Kennung der Lehrraum-Klasse), Fach, Jahrgang, Themen,
  KC-Bezüge. Der Stundenplan kommt wie bisher verschlüsselt aus dem Notenbuch-Auszug „namen“.

## Datenmodell (Entwurf, `src/kern/jahresplan.ts`)
```ts
type Kalender = {                       // ein Schuljahr, gemeinsam für alle Klassen
  schema: 'lehrraum/kalender'; version: 1
  schuljahr: string                     // „2026/27“
  von: string; bis: string              // erster/letzter Schultag, JJJJ-MM-TT
  ferien: { titel: string; von: string; bis: string }[]
  frei: { datum: string; titel: string }[]       // Feiertage, bewegliche Ferientage, Studientage
}

type Jahresplan = {                     // je Klasse und Schuljahr
  schema: 'lehrraum/jahresplan'; version: 1
  id: string; schuljahr: string; klasseId: string
  fach: string; jahrgang: string; niveau?: 'gA' | 'eA'
  beginn?: string; ende?: string        // geplanter Zeitraum: Termine davor/danach gehören nicht zum Plan (J4;
                                        // Plan mitten im Schuljahr, Unterricht in 13 bis zu den Osterferien)
  reihen: Reihe[]
  sondertermine: { datum: string; titel: string; art: 'klausur' | 'ausfall' | 'sonstiges' }[]
  protokoll: Record<string, { status: 'gehalten' | 'ausgefallen'; reiheId?: string; notiz?: string }>
                                        // Schlüssel „JJJJ-MM-TT#<Platz>“ (Platz 0 = 1./2. Stunde): vergangene Termine
                                        // eingefroren, damit ein neuer Stundenplan (Halbjahr) nichts rückwirkend ändert;
                                        // „ausgefallen“ auch für künftige Termine
  eingefrorenBis?: string               // bis hier gilt nur das Protokoll (umgesetzt in J1)
  geaendertAm: string
}

type Reihe = {
  id: string; titel: string; stunden: number      // Stundenkonto in Terminen (Doppelstunden)
  farbe: string                                   // aus der Palette
  kc: string[]                                    // KC-Abschnitte, z. B. „QP 1.1“
  ab?: string                                     // frühester Beginn (JJJJ-MM-TT), z. B. Exkursion im Frühsommer
  stichworte: string[]                            // optional je Stunde der Reihe
  bibliothek?: string[]                           // je Stunde Kennung einer Stunde der Bibliothek, '' = keine (J5)
  quelle: 'arbeitsplan' | 'kc' | 'eigen'
}
```

**Datei (umgesetzt in J1):** `{ schema: 'lehrraum/jahresplan-datei', version: 1, kalender, plaene }`; ein Plan in der
Datei hat statt `klasseId` die Bezeichnung `klasse` (z. B. „Q1 Bio“, Claude kennt die Kennungen nicht) und kein
Protokoll. Beim Einspielen wird über die Bezeichnung zugeordnet (Groß-/Kleinschreibung egal, nur nicht archivierte,
nur eindeutig); nicht Zuordenbares wird gemeldet. Ein Plan ersetzt den bisherigen derselben Klasse und desselben
Schuljahrs, das Protokoll bleibt.

## Rechnen (`src/kern/jahresplan.ts`, ohne Browser getestet)
- **Termine:** Stundenplan der Klasse (Notenbuch-Lerngruppe über `herkunft.notenbuch`, gerade/ungerade ISO-Woche wie
  in `gemeinsam/stundenplan.js` der Startseite) über das Schuljahr, ohne Ferien, freie Tage und Sondertermine
  „ausfall“/„klausur“. Vergangene Termine aus dem Protokoll statt aus dem Stundenplan.
- **Verteilen:** Reihen in ihrer Reihenfolge auf die Termine, `ab` wird beachtet.
- **Stand:** je Klasse „Stunde 5/18 in Ökologie“, verfügbare gegen geplante Stunden (Reserve oder Rückstand).
- **KC-Abdeckung:** KC-Abschnitte ohne Reihe (für Sek II aus `kc-biologie.js` der Startseite).

## Ansichten (`#/jahresplan`)
- **Jahresband:** je Klasse eine Zeile, Kalenderwochen als Spalten, Reihen als farbige Balken, Ferien grau, Linie
  „heute“, Reserve/Rückstand am Zeilenende.
- **Woche:** Stundenplan der Woche mit Reihe, Stunde x/y und Stichwort; Termin antippen → „ausgefallen“, Notiz.
- **Reihen bearbeiten:** ziehen zum Umordnen, Stunden −/+, Titel, KC-Bezug, frühester Beginn.
- **Einspielen:** Datei `jahresplan-….json` (Kalender und Pläne), ersetzt nach Rückfrage.
- **Startseite „Meine Klassen“:** zur laufenden Klasse das Thema der Stunde (liest den Plan lokal aus IndexedDB wie
  `gemeinsam/klassen.js`). **Tafel einer Klasse:** Thema in der Kopfzeile.

## Speichern und Abgleich
Auf dem Gerät im Lager `einstellungen` (`jahresplan:<Kennung>`, `kalender:<Schuljahr>`), verschlüsselt als Zeilen
`k-jahresplan-…` in `lr_tafeln` abgeglichen wie die Bibliothek der Stunden (keine neue Migration); zuletzt geändert gilt.

## Etappen
- **Vorher N1/N2** (`SPEC-auszug-namen-v2.md`): Leser für Auszug Version 2 in Startseite und Lehrraum, dann das
  Notenbuch mit Stundenplänen „gültig ab“ und `vorgaenger`.
- **J1 (umgesetzt 15.12.2026):** Modell, Prüfung, Termine, Verteilen, Nachrücken, Einfrieren, Stand, KC-Abdeckung,
  Übertrag beim Halbjahreswechsel in `kern/jahresplan.ts`; Speichern, Einspielen (lesen und übernehmen) und Rechnen je
  Klasse in `speicher/jahresplan.ts`; der Abgleich merkt Stundenpläne und Vorgänger aus dem Auszug. Noch ohne
  Oberfläche – der Knopf zum Einspielen kommt mit J2.
- **J2 (umgesetzt 15.12.2026):** Seite `#/jahresplan` (Link in „Meine Klassen“): Woche mit allen Terminen (Tag,
  Doppelstunde mit Uhrzeit, Klasse, Reihe „Stunde n/von“, Stichwort, Notiz; „Fällt aus“/„Findet statt“, Notiz),
  Jahresband je Klasse (Woche = Spalte, Ferien grau, Ausfall schraffiert, Reserve gestrichelt, Reserve/Rückstand am
  Ende), Reihen bearbeiten (Titel, Stunden −/+, früher/später statt Ziehen, KC, frühestens ab, Farbe, Entfernen mit
  Rückfrage, Reihe hinzufügen) und „Datei einspielen“ mit Rückfrage (Zuordnung, nicht zugeordnete Klassen, ersetzte
  Pläne). Vergangene Termine sind nicht mehr änderbar.
- **J3:** Abgleich, Thema auf der Startseite und an der Tafel.
- **J4 (umgesetzt 15.12.2026):** `beginn`/`ende` am Plan; Zuordnung beim Einspielen auch über das Fach (gleiche
  Bezeichnung für Biologie und Sport) und „7g2 Biologie“. Datei `jahresplan-2026-27.json` (nicht im Repository) für
  7g2, 7g3 (Rest 1. Halbjahr), 6g3 (2. Halbjahr) und 13 gA (QP3/QP4 bis zu den Osterferien) aus den schuleigenen
  Curricula; Ablauf für kommende Schuljahre in `ANLEITUNG-jahresplan.md`.
- **J5 (umgesetzt 15.12.2026): Reihenplanung übernehmen.** Je Reihe Knopf „Stunden“: je Stunde ein Stichwort und
  wahlweise eine Stunde aus der Bibliothek (Stunden desselben Fachs, sonst alle); beides erscheint in der Woche
  („· Bibliothek: <Titel>“). Neue Datei `lehrraum/reihe-datei` (Version 1) mit genau einer Reihe für eine Klasse:
  `{ schema, version: 1, schuljahr, klasse, fach, reihe }`; „Datei einspielen“ erkennt sie selbst. Sie ersetzt die
  Reihe mit gleicher `id` oder gleichem Titel an ihrer Stelle (Kennung und – ohne Angabe – Farbe bleiben) oder kommt
  ans Ende; übrige Reihen, Ausfälle und Notizen bleiben. Ohne Jahresplan der Klasse lässt sie sich nicht übernehmen.
  Die verknüpfte Stunde an der Tafel einfügen kommt mit J3.

## Geklärt (Lehrkraft, 15.12.2026)
1. **Ein Termin im Stundenplan = eine Einheit** im Stundenkonto (Doppelstunde bzw. 90-Minuten-Block; die Curricula
   selbst nennen keinen Stundenumfang, siehe unten). `stundenJeTermin` entfällt; Stundenkonten und „Stunde x/y“ zählen Termine.
2. **Reserve 15 %** im erzeugten Plan; die App zeigt Reserve/Rückstand laufend an.
3. **Klausuren nachpflegen** als Sondertermine, sobald der Klausurplan steht; nicht in der ersten Datei.
4. **Der Stundenplan ändert sich meist zum Halbjahr.** Vergangene Termine sind im Protokoll eingefroren; ab dem
   Wechsel gilt der neue Stundenplan aus dem Notenbuch. Hinweis in der Wochenansicht, wenn der Stundenplan sich
   geändert hat und die Zuordnung Termin → Klasse neu ist.
5. **Stundenplan aus dem Notenbuch** (Prüfung des Notenbuchs am 15.12.2026, Einzelheiten in
   `SPEC-auszug-namen-v2.md`): Ein Platz im Notenbuch ist immer ein Doppelstunden-Platz (fest 5, nur Zeiten änderbar);
   zwei Plätze am Stück für dieselbe Klasse zählen als zwei Termine. Das Notenbuch bekommt Stundenpläne mit
   „gültig ab“ (aktueller und höchstens ein kommender) – Startseite und Lehrraum rechnen mit derselben Regel
   `planAm`. Damit kann der Plan fürs 2. Halbjahr vorab mit dem richtigen Stundenplan rechnen.
6. **Halbjahreswechsel der Lerngruppe:** „Als neues Halbjahr kopieren“ vergibt im Notenbuch eine neue Kennung. Der
   Auszug nennt künftig den `vorgaenger`; Lehrraum hängt Jahresplan und Protokoll dann auf die neue Klasse um.
7. **Ausfall nur in Lehrraum:** Der Lehrstoff des Notenbuchs bleibt dort; „gehalten/ausgefallen“ protokolliert nur
   Lehrraum. Ferien und freie Tage kennt das Notenbuch nicht – sie stehen im `Kalender`.
8. **Jahrgang und gA/eA pflegt Lehrraum** (Notenbuch kennt beides nicht; Vorschlag des Jahrgangs aus dem Namen).

## Schuleigene Curricula (von der Lehrkraft hochgeladen, gesichtet am 15.12.2026)
Die PDFs liegen nicht im Repo (öffentlich; Namen von Kolleginnen und Kollegen). Für J4 erneut hochladen.
- **Sek I (G9, Stand Oktober 2015):** Themen je Jahrgang 5–10 mit Leitthema (5 „Lebewesen in unserer Umwelt“,
  6 „Der Mensch“, 7 „Leben braucht Energie“, 8 „Lebensräume“, 9 „Der Mensch und seine Geschichte“, 10 „Grundlagen
  der Genetik“), Unterthemen, Kompetenzen mit KC-Kürzeln (z. B. „FW (SF) 1.1“), Methoden, Seiten im Schulbuch.
  Stundenumfang nur grob (Jg. 5 und 6: „ca. 1/3“, „ca. 2/3“ je Themenbereich), sonst keiner. Reihenfolge liegt bei
  der Lehrkraft. Jg. 5 und 9 ganzjährig 2 Wochenstunden; **Jg. 6, 7, 8 und 10 epochal in Doppelstunden in einem
  Halbjahr** oder 1 Wochenstunde – der Jahresplan einer solchen Klasse umfasst dann nur ein Halbjahr (passt zu den
  Stundenplänen mit „gültig ab“). Die KC-Kürzel stammen aus dem KC, auf dem das Curriculum von 2015 beruht; ob sie
  zum gültigen KC passen, ist in J4 zu prüfen.
- **Sek II (Qualifikationsphase, nach KC 2022, Stand 2023):** Inhaltsbereiche QP 1 „Leben und Energie“ (1.1–1.5),
  QP 2 „Vielfalt des Lebens“ (2.1–2.8), QP 3 „Lebewesen in ihrer Umwelt“ (3.1–3.4), QP 4 „Informationsverarbeitung in
  Lebewesen“ (4.1–4.3), je mit Inhalten, Kompetenzen, Material/Experimenten. **Reihenfolge frei, keine Zuordnung zu
  Semestern, kein Stundenumfang.** Nur für eA verpflichtende Inhalte sind fett gedruckt (geht beim Auslesen als Text
  verloren – in J4 am PDF selbst prüfen). 2 Klausuren je Semester.
- **Folge für die SPEC:** Anders als unter „Entscheidungen“ Punkt 3 angenommen, liefern die Curricula **keine
  Stundenkonten** (und für Sek II keine Reihenfolge). Entscheidung der Lehrkraft (15.12.2026): **Claude schätzt die
  Stundenkonten** beim Erzeugen – verfügbare Termine je Klasse abzüglich 15 % Reserve, nach Umfang der Inhalte auf die
  Reihen verteilt, in Jg. 5/6 nach den Anteilen des Curriculums; die Lehrkraft korrigiert in der App mit −/+.
  `quelle` der Reihe ist dann `arbeitsplan` (Inhalt und Reihenfolge aus dem Curriculum), der Umfang bleibt geschätzt.
