# SPEC – Seiten an Gruppen verteilen (Mitmachen)

Stand: 11.12.2026 · freigegeben von der Lehrkraft (11.12.2026) · Etappen G1 bis G4 gebaut, veröffentlicht am 11.12.2026 (Migration 021 ausgeführt)

## Wunsch der Lehrkraft (11.12.2026)
- Aus einer Tafel (z. B. einem eingefügten PDF mit 10 Seiten) **einzelne Seiten bestimmten Schülern freigeben**: Gruppe A bekommt Seite 1–2, Gruppe B Seite 3–4 usw. – für eine gute Gruppenarbeit.

## Entscheidungen der Lehrkraft (11.12.2026)
1. **Eigene Kopie:** Jeder Schüler einer Gruppe bekommt die Seiten seiner Gruppe als eigene Kopie. Ein gemeinsames Blatt, auf dem die Gruppe live zusammen schreibt, ist **nicht** Teil dieser Etappe.
2. **Ganze Seiten:** Verteilt werden ganze Seiten der Tafel, keine Abschnitte oder Bereiche.
3. **Zuordnung wählbar je Freigabe:** Die Lehrkraft entscheidet beim Starten, ob **sie die Gruppen zuteilt** oder ob **die Schüler ihre Gruppe selbst wählen**.

## Heute (zum Vergleich)
- „Mitmachen → Seite bearbeiten“ schickt **eine** Seite (die gezeigte) an **alle** (`vorlage` in `kern/sitzung.ts`).
- Ein Schüler hat genau **ein** Blatt; seine Abgabe ist eine Seite (`Abgabe.seite`).

## Ablauf
1. **Lehrkraft, Freigabefenster „Mitmachen“:** neue Art **„Seiten verteilen“** neben „Seite bearbeiten“, „Zettel sammeln“, „Abstimmen“.
2. **Gruppen anlegen:** Zahl der Gruppen (2–12, Start 4). Jede Gruppe hat einen Namen („Gruppe 1“ …, änderbar) und eine **Seitenwahl**: kleine Vorschaubilder aller Tafelseiten, antippen schaltet an/aus (dieselbe Seite darf mehreren Gruppen gehören). Kurzweg: „Der Reihe nach aufteilen“ verteilt alle Seiten gleichmäßig (10 Seiten, 5 Gruppen → je 2).
3. **Zuordnung:**
   - **„Ich teile zu“:** Namen den Gruppen zuweisen – per Hand (Auswahl „Gruppe … / wählt selbst“ je Name) oder „Zufällig“ (gleich große Gruppen mit `bildeGruppen` aus `kern/zufall.ts`, vorher auf Abwesende verzichten durch Abwählen). Gäste wählen ihre Gruppe selbst.
   - **„Schüler wählen selbst“:** Nach der Namenswahl sieht der Schüler die Gruppen (Name, Zahl der Seiten) und tippt eine an; bis zum Ende wechselbar, solange er noch nichts geschrieben hat.
4. **Schüler:** sieht nach Namens- bzw. Gruppenwahl **nur die Seiten seiner Gruppe**, mit Blättern (Seite 1 von 2) unten, schreibt wie bisher. Andere Seiten der Tafel gehen nie an sein Gerät.
5. **Lehrkraft prüft:** Übersicht **nach Gruppen geordnet** (Gruppe → Schüler → Seiten), Einzelansicht wie bisher.
6. **Übernehmen:** markierte Schülerseiten als neue Seiten auf die Klassentafel (Titel „Vorname – Gruppe 2, S. 1“), ein Schritt, rücknehmbar. Rest wird gelöscht wie bisher.

- **Blättern (G2):** Die Tafel zeigt immer eine Seite und wird beim Blättern neu aufgebaut; Rückgängig gilt nur auf der gezeigten Seite seit dem letzten Blättern.

## Datenformat (Vorschlag)
- **Sitzungsdaten Version 2 (nur mit Verteilung, sonst weiter Version 1):** neu `verteilen?: { zuteilung: 'lehrkraft' | 'selbst'; seiten: Seite[]; gruppen: { id; name; seiten: string[] /* Kennungen aus `seiten` */; plaetze: string[] /* nur bei 'lehrkraft' */ }[] }`. Es gilt weiter immer nur eine Art (`vorlage`, `sammeln`, `abstimmen` oder `verteilen`). Beim Start nennt die Lehrkraft Schüler-Kennungen; `neueSitzungsdaten` macht daraus die zufälligen Platzkennungen.
- **Abgabe Version 2:** `seiten: Seite[]` und `gruppe` (Kennung); `seite` ist beim Lesen die erste davon. Die Seiten des Schülers tragen die Kennung der verteilten Seite. `bereinigeGruppenSeiten` verwirft Seiten, die nicht zur Gruppe gehören. Version 1 (eine Seite) wird weiter gelesen.
- Gruppenwahl und Zuordnung liegen **nur verschlüsselt** in Sitzungsdaten bzw. Abgabe – der Server sieht keine Gruppen.
- Grenzen: höchstens 12 Gruppen, 10 Seiten je Gruppe, 30 verschiedene Seiten je Freigabe; Abgabe weiter höchstens 2 000 000 Zeichen.
- Logik in `kern/sitzung.ts` bzw. neu `kern/verteilen.ts` (Prüfung, gleichmäßig aufteilen, Seiten eines Platzes, Abgabe bereinigen), ohne Browser getestet.

## Bilder und PDF-Seiten
- PDF-Seiten sind Bilder. Heute gehen **höchstens 12 Bilder** je Freigabe mit (`MAX_VORLAGE_BILDER`, der Server prüft dasselbe, Migration 019). Ein PDF mit 10 Seiten passt, 20 Seiten nicht.
- **Entscheidung der Lehrkraft (11.12.2026): auf 30 anheben.** Dafür eine **neue Migration** in `../Quizzo/supabase/migrations/` (Etappe G4), die die Lehrkraft auf dem Server ausführt; `MAX_VORLAGE_BILDER` ist in G4 auf 30 erhöht; **021 muss vor dem Veröffentlichen ausgeführt sein.**

## Etappen
| Etappe | Inhalt |
|---|---|
| G1 ✓ | Kern: Formate Version 2, Prüfung, Aufteilen, Seiten je Platz, Abgabe bereinigen; Tests (gebaut 11.12.2026) |
| G2 ✓ | Schülerseite: mehrere Seiten mit Blättern, Gruppenwahl bei „selbst“; Abgabe mit mehreren Seiten |
| G3 ✓ | Freigabefenster: Art „Seiten verteilen“, Gruppen, Seitenwahl mit Vorschau, Zuordnung per Hand/zufällig |
| G4 ✓ | Übersicht nach Gruppen, Übernehmen; Migration 021 für 30 Bilder (Quizzo) |

## Nachtrag 17.12.2026: Seiten von–bis für alle
Wunsch der Lehrkraft: bei „Seite bearbeiten“ selbst wählen, von welcher bis zu welcher Seite alle Schüler bekommen (z. B. ein PDF mit 3 Seiten). Umgesetzt als Verteilung mit **genau einer Gruppe** („Alle“, Kennung `alle`): jeder Platz gehört zu ihr, keine Gruppenwahl, Oberfläche ohne Gruppen. Grenzen wie oben (10 Seiten, 30 Bilder).

## Nicht in dieser Etappe
- Gemeinsames Blatt einer Gruppe (Echtzeit-Zusammenarbeit).
- Bereiche/Abschnitte einer Seite verteilen.
- Unterschiedliche Zeiten je Gruppe.
