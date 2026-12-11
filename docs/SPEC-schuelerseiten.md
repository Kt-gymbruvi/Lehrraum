# SPEC – Schülerseiten: Mitmachen per QR-Code (Entwurf)

Stand: 20.11.2026 · Entwurf, Entscheidungen der Lehrkraft eingetragen · Etappe 1 gebaut (`src/kern/sitzung.ts`, `src/test/sitzung.test.ts`), nicht veröffentlicht

## Wunsch der Lehrkraft (20.11.2026)
- In der Tafel einer Klasse (z. B. 10G1) einen **QR-Code zeigen**, der die Klasse **für einen festgelegten Zeitraum** freigibt.
- Die Schüler haben iPads. Sie scannen den Code und **wählen ihren Namen aus der Klassenliste** (sie kennen sich ja). Danach hat jeder Schüler **eine eigene Seite**, auf der er schreibt und zeichnet. Die Seite ist unter seinem Namen abgelegt.
- Die Lehrkraft sieht **alle Seiten frei** (nach Schüler wählbar), auch schon während der Phase.
- Danach wählt sie aus, **was behalten wird**; das wird auf die **Klassentafel kopiert**. Alles Übrige wird **automatisch gelöscht**.

## Grundsätze
1. **Keine Klarnamen und keine Schülerarbeiten im Klartext auf dem Server.** Namensliste und Seiten werden auf dem Gerät mit einem **Sitzungsschlüssel** verschlüsselt. Der Schlüssel steckt im QR-Code hinter dem `#` der Adresse; dieser Teil wird vom Browser nie an einen Server geschickt.
2. **Die Schüler brauchen kein Konto.** Zugang = QR-Code (Sitzungscode + Schlüssel) und gewählter Name. Zeitlich begrenzt, danach nimmt der Server nichts mehr an.
3. **Die Namensliste kommt vom Gerät der Lehrkraft** (aus dem entschlüsselten Klassen-Tresor), wird für die Sitzung neu mit dem Sitzungsschlüssel verschlüsselt und nur dafür abgelegt. Das Notenbuch-Passwort verlässt das Gerät der Lehrkraft nie; Noten sind nie beteiligt.
4. **Löschung ist Standard**, Behalten die Ausnahme (siehe „Ablauf und Löschen“).
5. Die Schüler-Seite ist **nicht** die Lehrkraft-App: eigener, schlanker Einstieg (`#/mitmachen/<code>`), keine Tafelwerkzeuge der Lehrkraft, keine Klassen, keine anderen Tafeln.

## Ablauf
1. **Lehrkraft:** In der Tafel einer Klasse „Mitmachen freigeben“ → Dauer wählen (z. B. 10 / 20 / 45 Minuten) und Startvorlage (leere Seite oder aktuelle Tafelseite als Aufgabenblatt, Muster wie bei der Klasse). Es entsteht ein Fenster mit QR-Code, Restzeit und Zahl der angemeldeten Schüler.
2. **Schüler:** scannt, sieht die Namensliste der Klasse, tippt seinen Namen. Ein gewählter Name ist **belegt** (zweites Gerät fragt nach); die Lehrkraft kann einen Namen freigeben, wenn ein Gerät wechselt. (Gebaut 11.12.2026: Auswahl „Namen freigeben“ im Freigabefenster; die Namensliste der Schüler aktualisiert sich von selbst.)
3. **Schreiben:** Zeichenfläche mit Stift, Radierer, Farben, Text, Formen, Rückgängig; die Seite wird laufend verschlüsselt gespeichert (kleine Pakete, ca. alle paar Sekunden), auch bei kurzem Netzverlust zwischengespeichert.
4. **Ende:** Läuft die Zeit ab, wird die Seite gesperrt („Zeit ist um“); die Lehrkraft kann vorher verlängern oder vorzeitig beenden.
5. **Lehrkraft prüft:** Übersicht aller Schüler (Kachelraster, nach Namen), Einzelansicht beliebig wählbar, schon während der Phase.
6. **Übernehmen:** Einzelne Seiten markieren → „Auf Klassentafel kopieren“ (als neue Seiten der Klassentafel, Titel „Name, Datum“, über `befehle.ts` rücknehmbar). Alles andere wird gelöscht.

## Ablauf und Löschen (Vorschlag, bitte bestätigen)
- Nach Ablauf der Zeit bleiben die Seiten **bis zu 48 Stunden** zum Durchsehen auf dem Server (nur verschlüsselt), länger nie.
- „Fertig / Verwerfen“ löscht sofort alles. Beim Übernehmen wird nur das Markierte kopiert, der Rest gelöscht.
- Löschung serverseitig per geplanter Funktion (nicht nur bei Öffnen der App), damit auch bei vergessener Sitzung nichts liegen bleibt.

## Datenmodell (Server, eine Migration in `../Quizzo/supabase/migrations/`)
| Tabelle | Inhalt |
|---|---|
| `lr_sitzungen` | Code (zufällig, lang), Besitzer, Beginn, Ende, Löschzeit, verschlüsselte Namensliste |
| `lr_abgaben` | Sitzung, Platzkennung (pseudonym, nicht der Name), belegt, verschlüsselte Seite (`iv`, `daten`), Stand |

- RLS: Lehrkraft liest und löscht nur eigene Sitzungen. Anonyme Schüler dürfen **nur über gesicherte Funktionen** (`lr_mitmachen_*`): Sitzung per Code lesen, Platz belegen, **nur die eigene Abgabe** schreiben (Platz-Geheimnis, beim Belegen vergeben), und nur bis zum Ende. Keine Tabellen-Direktzugriffe für Anonyme.
- Der Servername sieht nur Platzkennungen, nie Namen oder Zeichnungen.
- Bilder: zunächst **keine Bilder/Fotos** der Schüler (nur Strich, Text, Formen); sonst Speicherbereich und Größenbegrenzung nötig.

## Entschieden (20.11.2026, Lehrkraft)
1. **Aufbewahrung:** 48 Stunden nach Ablauf, dann löscht der Server automatisch.
2. **Sichtbarkeit:** Schüler sehen nur die eigene Seite, nur die Lehrkraft sieht alle.
3. **Live-Ansicht:** Die Übersicht der Lehrkraft ruft alle paar Sekunden ab (kein echtes Streaming).
4. **Aufgabenblatt:** Je Freigabe wählbar: leere Seite oder aktuelle Tafelseite als nicht veränderbarer Hintergrund.

## Entschieden (21.11.2026, Lehrkraft)
5. **Übernehmen ist rücknehmbar:** Rückgängig, Wiederholen und Strg+Z nehmen die kopierten Seiten wieder weg, solange danach nichts anderes an den Seiten geändert wurde.
6. **Aufgabenblatt bleibt eine veränderbare Kopie** (kein gesperrter Hintergrund).
7. **Fotos:** Schüler dürfen Fotos einfügen (höchstens 8 je Seite). Sie werden klein gerechnet (längste Kante 1600, JPEG, höchstens 1,2 MB), auf dem Gerät mit dem Sitzungsschlüssel verschlüsselt und einzeln hochgeladen (Tabelle `lr_bilder`, Migration 018, höchstens 20 Fotos und 15 Mio. Zeichen je Platz). Die Seite nennt nur die Kennung. Sie liegen in der Datenbank und verschwinden mit dem automatischen Löschen.
8. **Gäste:** Beim Freigeben wählt die Lehrkraft 0, 2, 5 oder 10 Gast-Plätze (Standard 2). Wer nicht in der Liste steht, tippt „Als Gast mitmachen“ und bekommt den ersten freien Platz („Gast 1“ …). Ungenutzte Gast-Plätze bleiben in der Übersicht unsichtbar. Obergrenze der Plätze: 100.

## Entschieden (21.11.2026, Lehrkraft, später am Tag)
9. **Aufgabenblatt mit Bildern und PDF-Seiten:** Bilder, Hintergrundbild und importierte PDF-Seiten gehen mit. Sie werden auf dem Gerät der Lehrkraft mit dem Sitzungsschlüssel verschlüsselt (fester „Platz“ `vorlage`) und in `lr_vorlagebilder` abgelegt (Migration 019, höchstens 12 Bilder, 2,5 Mio. Zeichen je Bild, 20 Mio. zusammen). Schüler holen sie beim Start einzeln, laden sie nicht erneut hoch und zählen sie nicht zu ihren 8 Fotos. Scheitert das Hochladen, wird die Freigabe wieder gelöscht.

## Gebaut (11.12.2026, Lehrkraft: „1 bis 3 bauen“)
10. **Fertig und Hilfe:** Knöpfe auf der Schreibseite, Meldung verschlüsselt in der Abgabe, Zeichen an der Kachel.
11. **Filter der Übersicht:** Alle, Hilfe, Fertig, Noch nichts.
12. **Alle Augen nach vorn:** Pause der Freigabe (Migration 022), Schülergeräte zeigen nur den Hinweis. Dazu folgen die Schülergeräte jetzt dem verlängerten Ende.

## Offene Entscheidungen
5. **Erledigt (09.12.2026):** Datenschutz mit der Schulleitung geklärt, alles in Ordnung. ~~Schülerarbeiten (auch verschlüsselt) auf dem Server und Namen im QR-Code-Fluss mit Schulleitung/Datenschutzbeauftragten klären, bevor es im Unterricht läuft.~~
6. Missbrauch: Wer den QR-Code fotografiert, kommt hinein. Gegenmaßnahmen: kurze Dauer, belegte Namen, Lehrkraft kann Plätze sperren, Code nur auf dem Beamer.

## Etappen (1 bis 4 gebaut, Migration 017 noch nicht auf dem Server ausgeführt)
1. Kern: Sitzung, Schlüssel, Verschlüsselung von Seite und Namensliste (`src/kern/`, Tests ohne Browser).
2. Server: Migration, Funktionen, RLS, Löschfunktion; `server.ts` erweitern.
3. Schülerseite: Einstieg, Namenswahl, Zeichenfläche (abgespeckt), Autospeichern.
4. Lehrkraft: Freigabefenster mit QR-Code und Zeit, Übersicht, Übernehmen, Aufräumen.
5. Prüfung am echten iPad mit Stift und mehreren Geräten gleichzeitig.
