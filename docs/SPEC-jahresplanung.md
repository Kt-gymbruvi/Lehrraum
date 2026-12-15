# SPEC – Jahresplanung

Stand: 15.12.2026 · Entscheidungen der Lehrkraft vom 15.12.2026 · **Entwurf, noch nicht freigegeben**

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
  reihen: Reihe[]
  sondertermine: { datum: string; titel: string; art: 'klausur' | 'ausfall' | 'sonstiges' }[]
  protokoll: Record<string, { status: 'gehalten' | 'ausgefallen'; reiheId?: string; notiz?: string }>
                                        // Schlüssel „JJJJ-MM-TT#<Stundenplanplatz>“: vergangene Termine
                                        // eingefroren, damit ein neuer Stundenplan (Halbjahr) nichts rückwirkend ändert
  geaendertAm: string
}

type Reihe = {
  id: string; titel: string; stunden: number      // Stundenkonto in Terminen (Doppelstunden)
  farbe: string                                   // aus der Palette
  kc: string[]                                    // KC-Abschnitte, z. B. „QP 1.1“
  ab?: string                                     // frühester Beginn (JJJJ-MM-TT), z. B. Exkursion im Frühsommer
  stichworte: string[]                            // optional je Stunde der Reihe
  quelle: 'arbeitsplan' | 'kc' | 'eigen'
}
```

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
- **J1:** Modell, Prüfung, Termine, Verteilen, Nachrücken, Stand, KC-Abdeckung in `kern/` mit Tests; Einspielen.
- **J2:** Ansichten Jahresband und Woche, Reihen bearbeiten, Termin ausgefallen.
- **J3:** Abgleich, Thema auf der Startseite und an der Tafel.
- **J4 (Inhalt):** KC Biologie Sek I erfassen, Kalender 2026/27 (Ferien Niedersachsen aus amtlicher Quelle,
  Feiertage, bewegliche Ferientage der Schule), Plan aus dem Arbeitsplan erzeugen, Ablauf für kommende Schuljahre als
  Anleitung festhalten.

## Geklärt (Lehrkraft, 15.12.2026)
1. **Ein Termin im Stundenplan = eine Einheit** im Stundenkonto (der Arbeitsplan rechnet in Doppelstunden bzw.
   90-Minuten-Blöcken). `stundenJeTermin` entfällt; Stundenkonten und „Stunde x/y“ zählen Termine.
2. **Reserve 15 %** im erzeugten Plan; die App zeigt Reserve/Rückstand laufend an.
3. **Klausuren nachpflegen** als Sondertermine, sobald der Klausurplan steht; nicht in der ersten Datei.
4. **Der Stundenplan ändert sich meist zum Halbjahr.** Vergangene Termine sind im Protokoll eingefroren; ab dem
   Wechsel gilt der neue Stundenplan aus dem Notenbuch. Hinweis in der Wochenansicht, wenn der Stundenplan sich
   geändert hat und die Zuordnung Termin → Klasse neu ist.
