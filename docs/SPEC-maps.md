# SPEC: Mindmap und Concept Map an der Tafel (Entwurf 20.12.2026 – Entscheidungen eingetragen, zur Freigabe)

Wunsch der Lehrkraft (20.12.2026): In der rechten Leiste der Tafel ein eigener Bereich, in dem man zwischen
**Mindmap erstellen** und **Concept Map erstellen** wählt. Concept Maps gehen bisher nur über den Umweg Zettel +
Plus-Griffe + Verbinder (SPEC-whiteboard, W2). Beides soll intuitiv und leicht zu bedienen sein – mit Finger, Stift
und Maus, am iPad und am SMART Board.

## Entscheidungen der Lehrkraft (20.12.2026)
1. **Ein Knopf „Map“** in der rechten Leiste; er öffnet ein Feld mit zwei Kacheln „Mindmap“ und „Concept Map“.
   Verworfen: zwei eigene Knöpfe (die Leiste hat schon 10 Knöpfe zu 56 px, am iPad quer wird es eng).
2. **Mindmap ordnet sich automatisch** nach jedem neuen Knoten; einzelne Knoten lassen sich trotzdem verschieben,
   „Ordnen“ setzt zurück. Verworfen: frei, Ordnen nur per Knopf.
3. **Concept Map startet mit Leitfrage und Begriffspool** (Begriffe optional, einer pro Zeile). Verworfen: nur leere
   Fläche mit Leitfrage.
4. **Erst diese Spezifikation, dann Etappe K1 (Mindmap)**; K2 (Concept Map) danach, K3 (Mitmachen) am 21.12.2026.
5. **Datenmodell Version 23** mit Markierung `map` an Kern bzw. Abschnitt, damit gewöhnliche Blöcke mit Pfeilen nicht
   als Mindmap gelten. Verworfen: Erkennung nur aus der Lage der Verbinder.
6. **Zuklappen von Ästen gleich in K1** (gleiche Version 23). Verworfen: später mit Version 24; gar nicht.

## Fachlicher Unterschied (bestimmt die Bedienung)
| | Mindmap | Concept Map |
|---|---|---|
| Struktur | Baum: ein Thema in der Mitte, Äste und Unterpunkte | Netz: viele Begriffe, Querverbindungen erlaubt |
| Verbindungen | ohne Beschriftung, gebogen, Farbe je Hauptast | Pfeile **mit Verbindungswort** („besteht aus“, „hemmt“) |
| Anordnung | automatisch links/rechts um den Kern | frei; „Aufräumen“ auf Wunsch |
| Typischer Einsatz | Sammeln, Vorwissen, Gliederung | Zusammenhänge, Sicherung, Aufgabe „mit diesen Begriffen“ |

## Knopf und Startfeld (K1)
- Neue Gruppe in der rechten Leiste direkt unter „Hintergrund“: Knopf **„Map“** (eigenes Symbol, 56 px, mit Text).
  Nur in der Lehrkraft-Tafel (freie Tafel und Klassentafel); nicht im Schülermodus, nicht auf der Bühne
  „Präsentieren“ (dort ist die rechte Leiste ausgeblendet).
- Tipp öffnet ein Aufklappfeld wie „Hintergrund“ (schließt beim Antippen außerhalb, nicht durch die Hand,
  `handballen.ts`). Zwei große Kacheln mit kleiner Vorschau-Zeichnung:
  - **Mindmap** – Feld „Thema“ (Pflicht, bis 80 Zeichen), Knopf „Anlegen“.
  - **Concept Map** – Feld „Leitfrage“ (optional, bis 160 Zeichen), Feld „Begriffe (einer pro Zeile)“ (optional,
    höchstens 40), Knopf „Anlegen“. Erst ab K2; bis dahin ist die Kachel ausgegraut mit „folgt“.
- „Anlegen“ legt die Map in die Mitte der sichtbaren Ansicht, als **ein Befehl** (Rückgängig nimmt alles zurück),
  schließt das Feld und wählt den Startknoten aus.

## Mindmap (K1)
### Anlegen und Aussehen
- **Kern:** Block der Form `pille`, kräftig gefüllt in Dunkelgrün, weiße Schrift, Thema als Text, etwas größer
  (Schrift 32).
- **Knoten:** Blöcke der Form `pille`, hell gefüllt (`hell`) in der Farbe ihres Hauptasts, dunkle Schrift (24).
  Breite wächst mit dem Text bis zu einer Höchstbreite, dann Umbruch (vorhandene Logik in `kern/bloecke.ts`).
- **Äste:** Verbinder ohne Spitze, gebogen, Stärke nach Tiefe (Hauptast kräftiger als Unterpunkt), Farbe des Hauptasts.
- **Astfarben:** Jeder neue Hauptast bekommt die nächste Farbe der Palette (ohne Schwarz/Weiß); Unterpunkte erben sie.
  Farbe ändern am Hauptast färbt den ganzen Ast mit (ein Befehl).

### Weiterbauen
- Ist **genau ein Knoten der Mindmap** ausgewählt, zeigt die Auswahlleiste vorn zwei große Knöpfe:
  **„+ Unterpunkt“** und **„+ Daneben“** (am Kern nur „+ Ast“). Der neue Knoten entsteht, die Mindmap ordnet sich,
  das Schreibfeld ist sofort offen, der neue Knoten ist ausgewählt – so kann man ohne Umgreifen weitertippen.
- **Tastatur** (wenn das Schreibfeld eines Knotens offen ist oder ein Knoten ausgewählt ist): **Tab** = Unterpunkt,
  **Eingabe** = Daneben (Umschalt + Eingabe = neue Zeile im Knoten), **Esc** = Schreiben beenden.
  Ein leerer neuer Knoten wird beim Verlassen verworfen (wie beim Zettel).
- Die vier Plus-Griffe am Block bleiben; an Mindmap-Knoten erzeugen sie ebenfalls einen Unterpunkt.
- **Löschen** eines Knotens fragt nicht nach, nimmt aber seine Unterpunkte mit (ein Befehl, rückgängig zu machen);
  die Mindmap ordnet sich danach neu.
- **Zuklappen:** kleiner Kreis mit Zahl am Ende eines Asts („+5“), Tipp klappt auf/zu. Zugeklappte Unterpunkte werden
  nicht gezeichnet und nicht getroffen; Ordnen lässt ihren Platz frei. Feld `zu?: true` am Knoten (Version 23).
  Zuklappen ist ein Befehl (rückgängig zu machen) und wird mit der Tafel gespeichert und abgeglichen.

### Automatisch ordnen
- Nach jedem Hinzufügen, Löschen und Text-Ende eines Knotens wird **diese** Mindmap geordnet: Hauptäste abwechselnd
  rechts und links vom Kern (ausgeglichen nach Zahl der Blätter), Unterpunkte als Spalten nach außen, ohne
  Überlappung, Abstand nach Höhe der Teilbäume. Die Bewegung ist eine kurze, kritisch gedämpfte Fahrt (keine bei
  „Bewegung reduzieren“).
- Von Hand verschobene Knoten bleiben, wo sie sind, bis zum nächsten Ordnen (Entscheidung 2: „ordnet sich
  automatisch“ heißt nach jeder Strukturänderung, nicht dauerhaft festgenagelt). Knopf **„Ordnen“** in der
  Auswahlleiste ordnet sofort.
- Ordnen ist ein Befehl (`ersetzen`) und lässt sich zurücknehmen; Gesperrtes (`gesperrt`) wird nicht bewegt.

### Was „eine Mindmap“ ist (Technik)
- **Keine neue Elementart.** Knoten = Formen, Äste = Verbinder (`von` = Elternknoten, `nach` = Kind). Damit gelten
  Auswahl, Verschieben, Kopieren, Suche, Rückgängig, Stunde/Bibliothek, Abgleich und Schülerseiten ohne Zusatzcode.
- Den Baum liest `kern/mindmap.ts` aus den Verbindern: vom ausgewählten Knoten zurück zum Knoten ohne eingehenden
  Ast (Kern), dann alle Nachfahren. Ist das nicht eindeutig (Kreis, zwei Eltern), ist es keine Mindmap: keine
  Knöpfe, kein Ordnen.
- **Unterscheidung von gewöhnlichen Blöcken:** Damit nicht jede Kette aus Blöcken plötzlich „+ Unterpunkt“ zeigt und
  sich umordnet, trägt der Kern eine Markierung: optionales Feld `map?: 'kern'` an der Form →
  **Datenmodell Version 23** mit Umwandlung (Version 22 wird ohne Änderung übernommen). Grund wie bei Version 19/21:
  ein Gerät mit Version 22 würde das unbekannte Feld sonst still verwerfen. Mit derselben Version kommt
  `zu?: true` für zugeklappte Knoten.
- Logik und Tests in `src/kern/mindmap.ts` (Baum lesen, neuer Unterpunkt/Geschwister, Astfarbe, Layout,
  Löschen mit Unterpunkten) – ohne Browser getestet.

## Concept Map (K2)
- **Anlegen:** Abschnitt mit der Leitfrage als Titel (bzw. „Concept Map“), groß genug für die Begriffe. Die Begriffe
  liegen als **Begriffspool**: helle Blöcke der Form `rechteck` mit Text in einer Spalte links neben/in dem Abschnitt,
  bereit zum Hineinziehen. Ohne Begriffe: ein leerer Block in der Mitte mit offenem Schreibfeld.
- **Verbinden durch Tippen:** Ist genau ein Begriff ausgewählt, zeigt die Auswahlleiste **„Verbinden“**; danach Tipp
  auf einen zweiten Begriff → Pfeil von A nach B. Abbrechen mit Esc oder Tipp ins Leere. Ziehen aus den
  Plus-Griffen bleibt zusätzlich.
- **Beschriftung sofort:** Nach jeder neuen Verbindung in einer Concept Map öffnet sich das Feld für das
  Verbindungswort von selbst, darunter **Vorschläge zum Antippen** (fest: „ist ein“, „besteht aus“, „enthält“,
  „bewirkt“, „hemmt“, „fördert“, „wird zu“, „benötigt“, „gehört zu“, „führt zu“; dazu die zuletzt benutzten der Tafel).
- **Unbeschriftete Verbindungen** werden gestrichelt mit kleinem „?“ in der Mitte gezeichnet (nur Darstellung), damit
  man im Unterricht nachfragen kann.
- **„Aufräumen“** an der Auswahl: ordnet Begriffe im Abschnitt kraftbasiert (wenige Kreuzungen, gleiche Abstände),
  ohne Verbindungen zu ändern; ein Befehl.
- Erkennung „Concept Map“: Abschnitt mit Markierung `map?: 'concept'` (gleiche Version 23) – Verbinder zwischen
  Blöcken darin bekommen das Verhalten oben. Außerhalb bleibt alles wie bisher.

## Mitmachen (K3, umgesetzt 21.12.2026)
- Schüler bekommen die Seite mit Begriffspool über „Seite bearbeiten“ (oder „Seiten verteilen“) und bauen die Concept
  Map selbst; zurück auf die Klassentafel wie bisher. Keine neue Elementart, keine Formatänderung, keine Migration.
- Entscheidungen der Lehrkraft (21.12.2026), alle vier:
  1. **Rahmen gesperrt:** `fuerSchueler` sperrt Abschnitte mit `map: 'concept'` (Leitfrage nicht verschiebbar,
     löschbar, umschreibbar; Schüler können nicht entsperren). Begriffe und Pfeile bleiben frei. `seitenFuerKlassentafel`
     entsperrt sie wieder (auch einen Rahmen, den die Lehrkraft selbst gesperrt hatte).
  2. **Start mit der Auswahl** statt mit dem Stift, wenn die Seite eine Concept Map enthält.
  3. **Zeile für Schüler** unten mittig: „Noch 5 Begriffe ohne Pfeil · 2 Pfeile ohne Wort“ bzw. „Alle Begriffe verbunden
     und beschriftet“. Nur gezählt, nicht bewertet; leere Blöcke zählen nicht.
  4. **Übersicht der Lehrkraft:** an der Kachel „8/12 verbunden · 2 ohne Wort“ (über alle Seiten des Schülers).
- Code: `kern/conceptmap.ts` (`conceptStand`, `standText`, `standKurz`, `sperreRahmen`, `entsperreRahmen`),
  `kern/blatt.ts`, `kern/sitzung.ts`, `tafel/Tafel.tsx`, `schueler/Freigabefenster.tsx`, `schueler/schueler.css`.
- Liegt auf der gezeigten Seite eine Concept Map, ist „Die gezeigte Seite als Aufgabenblatt mitschicken“ im Fenster
  „Mitmachen“ schon angehakt; ohne Häkchen ein Hinweis (sonst bekommen die Schüler ein leeres Blatt).
- Handy: die Map erscheint dort sehr klein (≈ 17 %); Concept Maps sind fürs Tablet gedacht.

## Andocken: Begriff an einen anderen ziehen (Wunsch der Lehrkraft, umgesetzt 21.12.2026)
- Einen Begriff (allein) nah an einen anderen derselben Concept Map ziehen (Ränder höchstens 48 Bildschirm-Pixel
  auseinander oder überlappend) und **etwa eine halbe Sekunde halten**: das Ziel bekommt einen orangen Rahmen.
  Loslassen = **Pfeil vom gezogenen zum Ziel**, der gezogene Begriff **rückt auf Abstand** (waagerecht 170, senkrecht
  110 Einheiten zwischen den Rändern, auf der Seite, von der er kam; links/oben über den Rahmen hinaus: andere Seite;
  rechts/unten wächst der Abschnitt), danach öffnen sich die Wortvorschläge. Ein Rückgängig-Schritt.
- Nur kurz vorbeiziehen oder ordnen verbindet nicht. Gibt es den Pfeil in dieser Richtung schon, färbt sich nichts.
- Gilt an der Tafel der Lehrkraft und auf Schülergeräten. Code: `kern/conceptmap.ts` (`andockZiel`, `andockenBefehl`,
  `ANDOCK_HALTEN`, `ANDOCK_NAH`), `tafel/Zeichenflaeche.tsx` (Halten, Hervorhebung), `tafel/Tafel.tsx`.

## Nicht Teil dieser Spezifikation
- Mindmap/Concept Map auf der Bühne „Präsentieren“ (dort nur Stift, Radierer, Laser).
- Import/Export in Fremdformate (FreeMind, XMind, CmapTools).
- Automatisches Erzeugen von Maps aus Text (keine KI-Aufrufe).

## Tests und Prüfung
- Kern (`mindmap.test.ts`): Baum lesen, nicht eindeutige Bäume, Unterpunkt/Daneben, Astfarben, Layout ohne
  Überlappung und ausgeglichen, Löschen mit Unterpunkten, Gesperrtes bleibt, Umwandlung Version 22 → 23.
- Oberfläche (`maps.test.tsx`): Knopf und Feld, Anlegen als ein Befehl, Knöpfe an der Auswahl, Tab/Eingabe,
  Rückgängig, kein Knopf im Schülermodus/auf der Bühne.
- Im Browser (Chromium) iPad quer und Handy hell/dunkel ansehen. **Am iPad und SMART Board mit Finger und Stift
  ungeprüft**, bis die Lehrkraft es dort ausprobiert.

## Etappen
| Etappe | Inhalt | Format |
|---|---|---|
| K1 (umgesetzt 20.12.2026) | Knopf „Map“ mit Startfeld, Mindmap (Kern, Unterpunkt/Daneben, Astfarben, automatisch ordnen, Tastatur, Löschen mit Unterpunkten, Zuklappen) | Version 23 (`map`, `zu`) |
| K2 | Concept Map (Begriffspool, Verbinden durch Tippen, Beschriftung mit Vorschlägen, „?“ an unbeschrifteten, Aufräumen) – umgesetzt 20.12.2026 | gleiche Version 23 |
| K3 | Concept Map über Mitmachen auf Schülergeräten: Rahmen gesperrt, Start mit Auswahl, Zeile „was fehlt“, Zählung in der Übersicht – umgesetzt 21.12.2026 | keine Änderung |
