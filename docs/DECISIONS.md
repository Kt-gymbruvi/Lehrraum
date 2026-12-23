# Entscheidungen – Lehrraum

Neue Entscheidungen oben anfügen: Datum, Entscheidung, Grund, verworfene Alternativen.
Grundsatzentscheidungen zur Plattform stehen in `../Kt-gymbruvi.github.io/docs/DECISIONS.md` (11.11.2026).

## 2026-12-23 – Jedes Lehrkraft-Konto hat auf dem Gerät einen eigenen Speicher (Zustimmung der Lehrkraft)
- **Grund:** Prüfung mit zwei erfundenen Lehrkräften am selben PC: Klassen und Namen blieben nach dem Abmelden sichtbar, die zweite Lehrkraft sah sie, der Abgleich lud sie in ihr Konto, und Löschen dort entfernte sie aus dem Konto der ersten.
- **Eigene Datenbank je Konto** (`lehrraum-konto-<Kennung>`, `src/speicher/konto.ts`) statt einer Spalte „Konto“ an jedem Eintrag: Keine Abfrage kann vergessen werden. Ohne Anmeldung `lehrraum-ohne-konto` (freie Tafel), wird nie in ein Konto übernommen.
- **Kein Umkopieren:** Der bisherige Speicher `lehrraum` bekommt einen Besitzer (localStorage `lehrraum-altbestand`). Automatisch nur bei einem Beleg: leer, seit der Anmeldung geändert oder Kennungen daraus liegen auf dem Server dieses Kontos. Sonst fragt „Meine Klassen“, ohne Namen zu zeigen.
- **Das Konto steht beim Laden fest;** bei einem Wechsel lädt die Seite neu. Vor jedem Schreiben auf den Server wird das Konto noch einmal verglichen.
- **Abmelden (`#/abmelden`)** sichert erst, meldet dann ab und leert den Gerätespeicher nur, wenn alles auf dem Server liegt. Sonst Warnung und nach 30 s Abmelden ohne Löschen. Verworfen: Abmelden verweigern (dann bliebe das Konto am Schul-PC offen).
- **Der Schlüsselbund trägt das Konto** (`konto`, wahlfrei; Version bleibt 1).

## 2026-12-21 – Aufgabenblatt bei Concept Map vorbelegt
- Häkchen „als Aufgabenblatt mitschicken“ ist gesetzt, wenn auf der gezeigten Seite eine Concept Map liegt (sonst wie bisher aus). Grund: ohne Häkchen kam bei der Lehrkraft nur ein leeres Blatt an. Verworfen: Häkchen immer an (bei anderen Seiten soll weiter ein leeres Blatt möglich sein, ohne umzudenken).

## 2026-12-21 – Concept Map: Begriffe andocken (Wunsch der Lehrkraft)
- **Nah + kurz halten (0,5 s)** statt sofort bei Nähe – sonst entstehen beim Ordnen ungewollte Pfeile. **Begriff rückt auf Abstand** (Platz für Pfeil und Wort) statt liegen zu bleiben. **Pfeil vom gezogenen zum Ziel** wie beim Knopf „Verbinden“.
- Fangbereich 48 Bildschirm-Pixel (36 war im Browser zu knapp).

## 2026-12-21 – Concept Map auf Schülergeräten (SPEC-maps, Etappe K3)
- **Alle vier Verbesserungen** (Wahl der Lehrkraft): Rahmen sperren, Start mit Auswahl, Zeile „was fehlt“, Zählung in der Übersicht.
- **Sperre nur auf dem Aufgabenblatt** (`fuerSchueler`), beim Übernehmen wieder frei – ohne neues Feld im Format. Folge: Ein Rahmen, den die Lehrkraft selbst gesperrt hatte, kommt entsperrt zurück (selten, mit einem Tipp wieder zu sperren). Verworfen: eigene Marke „vom Aufgabenblatt gesperrt“ (Formatänderung).
- **Nur zählen, nicht bewerten:** keine Musterlösung, kein Vergleich der Inhalte (keine KI).

## 2026-12-20 – Mindmap: Umhängen durch Ziehen (Wunsch der Lehrkraft)
- **Ziehen auf einen Knoten = als letzten Unterpunkt einreihen**, Ziel hervorgehoben; verworfen: eigener Knopf „Verschieben nach …“ (umständlich am Board). Ablegen daneben verschiebt wie bisher.
- **Unterpunkte wandern beim Ziehen mit**, der Kern nimmt die ganze Mindmap mit – sonst sieht die Vorschau zerrissen aus.

## 2026-12-20 – Concept Map (SPEC-maps, Etappe K2)
- **Direkt nach K1 (Lehrkraft)**, Gerätetest für K1 und K2 zusammen.
- **Marke am Abschnitt in derselben Version 23:** K1 ist noch nicht veröffentlicht, also kein Gerät mit Version 23 ohne `map: 'concept'`. Verworfen: Version 24.
- **Auswahlleiste während „Verbinden“ ausblenden:** im Browser verdeckte sie den Zielbegriff, und der Tipp landete auf einem Knopf.
- **Aufräumen nur der verbundenen Begriffe**, Pool bleibt liegen; erst in die Fläche einpassen, der Abschnitt wächst nur notfalls. Verworfen: alle Begriffe ordnen (der Pool wäre zerstreut).
- **„?“ nur als Darstellung**, nichts am gespeicherten Pfeil.

## 2026-12-20 – Mindmap (SPEC-maps, Etappe K1)
- **Ein Knopf „Map“ mit zwei Kacheln (Lehrkraft)** in der rechten Leiste; verworfen: zwei eigene Knöpfe, Werkzeug in der linken Leiste.
- **Mindmap ordnet sich automatisch (Lehrkraft)**; Reihenfolge der Geschwister folgt der Lage, damit Umsortieren von Hand bleibt; gesperrte Knoten bleiben stehen. Verworfen: frei ohne Ordnen.
- **Keine neue Elementart:** Knoten = Formen, Äste = Verbinder; so gelten Verschieben, Farben, Stunde/Bibliothek, Export und Mitmachen ohne Zusatzcode. **Datenmodell Version 23 (Lehrkraft)** nur für die Marken `map: 'kern'` und `zu`, damit ältere Geräte sie nicht still verwerfen.
- **Zuklappen gleich in K1 (Lehrkraft)**, verborgene Unterpunkte als Plakette „+N“.
- **Zusammengesetzter Befehl `mehrere`:** Knoten anlegen und neu ordnen ist ein Rückgängig-Schritt.
- **Enges Maß und Hinweis statt Verkleinern:** Abstände knapp gewählt; ragt die Map über das Blatt, ein Hinweis auf „Unendlich“/Zuklappen. Verworfen: Schrift automatisch verkleinern (am Beamer unlesbar).
- **Esc übernimmt den Text** eines Knotens (nur ein leerer neuer Knoten wird verworfen) – im Browser ging sonst Getipptes verloren.

## 2026-12-17 – Zettel sammeln, dann abstimmen in einem Durchgang (SPEC-sammeln-dann-abstimmen)
- **Sitzungsdaten ändern statt neue Freigabe:** neue Funktion `lr_sitzung_daten` (Migration 026 – 025 war im Quizzo-Repo schon vergeben) ersetzt die verschlüsselten Daten der eigenen, laufenden Sitzung und zählt `runde` hoch; die Schüler erfahren es über den kleinen Stand. So bleiben QR-Code, Plätze und Namen. Verworfen: zweite Freigabe im Hintergrund (neuer Code, neue Namenswahl). Löst die frühere Festlegung „die Lehrkraft darf die Sitzungsdaten nicht ändern“ (11.12.2026) ab – der Server sieht weiter nur Verschlüsseltes.
- **Restzettel vorher legen (Lehrkraft):** Die Abstimmung ersetzt die Abgabe eines Schülers; ungelegte Zettel wären sonst verloren. Verworfen: Knopf sperren, bis alles liegt.
- **Nur die eingesammelten Zettel zur Wahl (Lehrkraft)**, mit ihrem aktuellen Text an der Tafel. Verworfen: Auswahl bzw. alle Zettel der Seite.
- **Zeit mindestens 5 Minuten (Lehrkraft).** Verworfen: Zeit unverändert; neue Dauer wählen.
- **Gelegte Zettel je Freigabe auf dem Gerät merken:** sonst legt „Jetzt abstimmen“ nach dem Schließen und Öffnen des Fensters alles doppelt (betraf auch „Auf die Tafel“ schon vorher).
- **„Punkte an die Zettel“ bleibt bei der gezeigten Seite:** Befehle wirken auf die gezeigte Seite; Suchen über alle Seiten hätte einen Seitenwechsel mitten im Befehl gebraucht. Abweichung von der ersten Spezifikation.
- **Auch am Zettel-Knopf vorbereitbar (Lehrkraft):** „danach abstimmen mit 1/3/5 Punkten“, Datenmodell Version 22; gestartet wird die Abstimmung immer von Hand. Verworfen: nur im Fenster; allgemeiner Wechsel aller Arten (später).

## 2026-12-17 – Mitmachen vorbereiten: Knopf „Zettel sammeln“, Quizzo/Klassenfunk-Knöpfe starten Mitmachen mit (SPEC-mitmachen-knoepfe)
- **Eigener Knopf „Zettel sammeln“ (Lehrkraft):** fünfte Art des Start-Knopfs (`ziel: 'zettel'`) mit Frage, Zettel je Schüler, Namen ja/nein; ein Tipp startet Mitmachen sofort damit. Als Start-Knopf statt eigener Elementart, damit Verschieben, Rückgängig, Stunde/Bibliothek und „nie auf Schülerseiten“ ohne Zusatzcode gelten. Verworfen: vorbereiteter leerer Abschnitt, aus dem die Frage übernommen wird (weniger klar beim Antippen).
- **Datenmodell Version 21**, damit ein Gerät mit Version 20 den Knopf nicht still verwirft.
- **Quizzo-/Klassenfunk-Knopf startet Mitmachen mit, beides sofort (Lehrkraft):** Lobby im neuen Tab und Mitmachen-QR-Code auf der Tafel gleichzeitig. Verworfen: erst Mitmachen, Quiz mit zweitem Tipp. Der Schnellstart im Feld „Unterricht“ bleibt unverändert.
- **Läuft schon ein Mitmachen, nur Hinweis (Lehrkraft)** – nie Schülerseiten durch einen Tipp verlieren. Verworfen: Rückfrage „beenden und neu“.
- **In „Präsentieren“ beendet ein Tipp, der Mitmachen startet, die Bühne (Lehrkraft)**; verworfen: Fenster über der Bühne.
- **Aussehen: gelbe Kachel mit Klebezettel (Lehrkraft)**; verworfen: dunkelgrün wie das Lernangebot.

## 2026-12-16 – Reihen an die Termine anpassen
- **Verhältnis statt fester Zahlen (Lehrkraft):** Lehrraum kennt die Termine jeder Klasse aus dem Stundenplan; die geschätzten Stunden der Vorlagen werden darauf gestreckt bzw. gestaucht. Feste Zahlen je Jahrgang wären bei jedem Stundenplanwechsel falsch.
- **10 % Puffer** für Ausfälle, Klausuren, Projekttage; **nur das offene Ende** jeder Reihe wird angepasst – Abgehaktes ist Geschichte.
- **Stichworte gehen nie verloren:** beim Stauchen zusammengelegt, beim Strecken verteilt (die Lehrkraft sieht, wo neue Stunden ohne Stichwort liegen).
- **Nur auf Knopfdruck mit Rückfrage (Lehrkraft):** zunächst war automatisches Anpassen beim Anlegen aus einer Schulvorlage gebaut. Anlass war Claudes falsche Angabe zu 10g2 (45 statt etwa 19 Termine, aus Testdaten). Mit den echten Zahlen passen die Vorlagen meist; deshalb kein automatisches Strecken.

## 2026-12-16 – Schulvorlagen aus den Curricula (SPEC-zeitstrahl, Z8)
- **Eigene Art „Schulvorlage“ statt Pläne ohne Klasse:** Ein Plan gehört immer zu Klasse und Schuljahr; Vorlagen als Schein-Pläne hätten überall Sonderfälle gebraucht (Jahresband, Zeitstrahl, Nachfolger).
- **Automatisch nur bei genau einer passenden Vorlage (Lehrkraft):** sonst müsste Lehrraum raten (z. B. gA/eA bei „Q1 Bio“).
- **Gleiche Kennung auf jedem Gerät** für automatisch angelegte Pläne: legen iPad und PC den Plan unabhängig an, führt der Abgleich sie zusammen statt zwei Pläne zu erzeugen.
- **Mitten im Jahr ab heute, ganzer Plan (Lehrkraft):** nichts wird gekürzt; der Stand zeigt, was nicht passt.
- **Inhalt nie im Repo:** Das Repo ist öffentlich; die Vorlagen kommen als Datei aus dem Arbeitsordner und liegen nur verschlüsselt auf dem Server.
- **Vorlage: die zuletzt geänderte gilt** im Abgleich – Vorlagen ändert man selten und als Ganzes (neue Datei).

## 2026-12-16 – Plan für eine neue Klasse übernehmen (SPEC-zeitstrahl, Z7)
- **Vorschlag statt Automatik (Lehrkraft):** Bei mehreren passenden Plänen (Parallelklasse, Vorjahr, gA/eA) müsste Lehrraum raten; ein Tipp ist billig.
- **Kopie, keine Verknüpfung:** Jede Klasse hat ihren eigenen Plan und Fortschritt; Änderungen an der Vorlage wirken nicht nach. Haken, Notizen und Klausurtermine sind klassenbezogen und bleiben weg, Tage aus einem anderen Schuljahr auch.
- **Zuordnung über Fach und Jahrgang,** der Jahrgang notfalls aus der Bezeichnung – Klassen aus dem Notenbuch haben das Feld oft leer.
- Kalender neuer Schuljahre weiter nur per Datei (Wahl der Lehrkraft).
- **Jede Klasse ohne Plan wird gezeigt** (Nachtrag nach Rückmeldung): Sonst bleibt eine Klasse ohne passende Vorlage unsichtbar und ist nur per Datei zu planen. Klassen ohne Vorlage stehen in einem eingeklappten Bereich, damit z. B. viele Sportklassen ohne Plan die Seite nicht füllen.

## 2026-12-16 – Stunden abhaken statt „Wir sind bei …“ (SPEC-zeitstrahl, Z6)
- **Die Lehrkraft hakt Stunden ab; die erste offene ist aktuell (Lehrkraft, nach Z4: „ist Mist“).** Der Fortschritt hängt nicht mehr am Kalender (vergangene Termine galten automatisch als gehalten), sondern an Haken je Stunde der Reihe. Das ersetzt „Wir sind bei …“ (Z4) und „Nicht fertig“ (Z2): Was nicht abgehakt ist, kommt beim nächsten Termin wieder.
- **Haken mit Tag:** Damit zeigt der Zeitstrahl im Rückblick, was an welchem Tag lief, und der heute abgehakte Termin bleibt stehen, statt dass die Karte nach dem Haken eine Stunde weiterspringt. Nachträgliches Abhaken vieler Stunden an einem Tag zeigt die letzte und verschiebt nichts.
- **Neue Version 2 mit Umwandlung** (Regel: nie still umdeuten): bis gestern Gehaltenes wird abgehakt (Wahl der Lehrkraft), `reiheId`/`verlaengert` im Protokoll entfallen.
- **Haken im Abgleich je Stunde zusammenführen,** nicht als Teil der ganzen Reihe – sonst würde ein Stichwort am PC einen Haken am iPad überschreiben.
- **Karte ohne Rollen:** Die Zahl der Zeilen wird gemessen; auf niedrigen Bildschirmen bleibt mindestens die aktuelle Stunde, der Rest per Pfeil.
- Verworfen: nur Fortschrittszähler je Reihe ohne Tage (kein Rückblick im Zeitstrahl); Abhaken nur der Reihe nach (eine vergessene Stunde müsste man sonst erst nachholen).

## 2026-12-16 – Stunden aus Dateien (SPEC-zeitstrahl, Z5)
- **Je Stunde und für die ganze Reihe (Lehrkraft).** Reihenfolge über die Dateinamen, weil Dateien aus OneDrive keine andere verlässliche Ordnung mitbringen.
- **Über die Bibliothek, nicht direkt in den Plan:** Die Stunde ist dann auf allen Geräten (verschlüsselt) und „Auf die Tafel“ im Zeitstrahl funktioniert wie bisher; im Plan steht nur der Verweis.
- **Kein OneDrive-Anschluss:** fremde Server sind ausgeschlossen; die Dateiauswahl des Geräts reicht.
- **Doppelte Stunden vermeiden:** gleicher Titel und gleiche Seiten → vorhandene Stunde wiederverwenden.

## 2026-12-16 – „Wir sind bei …“ statt Abhaken (SPEC-zeitstrahl, Z4)
- **Stand korrigieren statt einzelne Stunden abhaken (Lehrkraft):** Vergangene Termine gelten weiter automatisch als gehalten; wer vor oder hinter dem Plan ist, sagt am heutigen Termin einmal, wo er steht. Verworfen: Vergangenes einzeln nachtragen (mehr Tippen, Regeln für eingefrorene Tage).
- **Nur am ersten offenen Termin:** Davor ist alles eingefroren, also eindeutig zuzuordnen.
- **Hinterher = gehaltene Stunden umhängen und die Reihe verlängern, voraus = Übersprungenes streichen:** Die Planung bleibt eine Folge von Reihen mit Stundenkonto; keine neuen Felder, kein neues Format.
- **Voraus nur bis in die nächste Reihe:** Eine Reihe ohne Stunde wäre ungültig; zwei Reihen überspringen ist selten und geht über die Stundenzahl.

## 2026-12-16 – Abgleich der Jahresplanung (SPEC-zeitstrahl, Z3)
- **Zeilen in `lr_tafeln` (`k-jahresplan-…`, `k-kalender-…`) statt neuer Tabelle:** passt zur bestehenden Prüfung, keine Migration; verschlüsselt mit dem Tafel-Schlüssel wie die Bibliothek.
- **Drei-Wege-Zusammenführen statt „neuere Fassung gilt ganz“:** `rechne` friert täglich Vergangenes ein und setzt dabei `geaendertAm`. Mit „neuere gilt ganz“ hätte das Öffnen der Tafel am iPad einen am PC eingetragenen Ausfall überschrieben. Grundlage ist der zuletzt abgeglichene Stand je Gerät.
- **Kennung bleibt beim erneuten Einspielen:** spart Grabsteine; der neue Plan ersetzt den alten überall.
- **Stundenpläne nicht abgleichen:** kommen auf jedem Gerät aus dem Notenbuch-Auszug; keine zweite Quelle.

## 2026-12-16 – Zeitstrahl an der Tafel (SPEC-zeitstrahl, Z1)
- **Jahresplanung an der Tafel statt nur auf eigener Seite (Lehrkraft):** Streifen per Knopf „Jahresplan“ in der Tafel einer Klasse; die Seite „Jahresplanung“ bleibt die Werkstatt (Reihen, Stunden, Einspielen). Grund: Die Planung soll im Unterricht sichtbar sein.
- **Notizen nur nach einem Tipp (Lehrkraft):** Die Tafel ist das Beamerbild; Reihen und Stichworte dürfen Schüler sehen, Notizen nicht ungefragt.
- **Streifen im Fluss statt darübergelegt:** Das Blatt wird etwa 72 px kleiner; darübergelegt hätte er Werkzeugkapsel und Blattrand verdeckt. Bei „Präsentieren“ nie.
- **Kästchen 44 px statt 56 px:** Ein Schuljahr mit zwei Terminen je Woche hat rund 70 Kästchen; bei 56 px wäre kaum ein Monat auf einmal zu sehen. 44 px gilt schon für die Griffe der Auswahl.
- **Rollen des Browsers statt eigenem Schwung:** am iPad hat das Rollen Schwung und Gummiband vom System; eigener Code wäre hier nur doppelt.
- **Offen/zu je Klasse im `localStorage`** (`lehrraum-zeitstrahl:<Klasse>`), nur eine Ansichtseinstellung, wird nie gesendet.

## 2026-12-15 – Jahresplanung Etappe J5: Reihenplanung übernehmen
- **Beides (Lehrkraft):** Stichworte je Stunde auf der Seite bearbeiten **und** eine Reihe als Datei einspielen. Grund: Kleine Korrekturen gehen direkt, eine ausgearbeitete Reihenplanung (z. B. von Claude aus einem Entwurf) ersetzt nur diese Reihe statt den ganzen Klassenplan.
- **Je Stunde nur Stichwort plus Verweis auf eine Stunde der Bibliothek (Lehrkraft)**, kein eigener Stundenentwurf im Jahresplan: Material liegt schon in der Bibliothek; doppelte Ablage vermeiden.
- **`bibliothek` als optionales Feld in Version 1**, keine neue Version (wie `beginn`/`ende` in J4): alte Pläne bedeuten dasselbe. Ein älterer App-Stand verwirft das Feld.
- **Ersetzen über `id` oder gleichen Titel**, Kennung bleibt: so bleiben eingefrorene Termine der Reihe zugeordnet. Verworfen: immer anhängen (doppelte Reihen) oder nur über `id` (Claude kennt die Kennungen aus der App nicht immer).
- **Werte aus Eingabefeldern sofort lesen, nicht erst in der Warteschlange:** Gesteuerte Auswahlfelder springen bis zum Speichern zurück; dadurch gingen Farbe und „frühestens ab“ in J2 verloren (behoben).

## 2026-12-15 – Jahresplanung Etappe J4: Plan mitten im Schuljahr
- **Ab heute planen statt rückwirkend (Lehrkraft):** Erledigte Reihen fehlen im Plan, `beginn` schließt frühere Termine aus. Grund: Rückwirkendes Verteilen in Curriculum-Reihenfolge würde beim Einspielen eine Vergangenheit einfrieren, die so nicht stattgefunden hat. Ohne `beginn` zählten die vergangenen Termine als Reserve.
- **`beginn`/`ende` als optionale Felder in Version 1**, keine neue Version: alte Pläne bedeuten unverändert dasselbe (kein Umdeuten), und Pläne gab es bis dahin nur in Tests. Ein älterer App-Stand verwirft die Felder – deshalb erst veröffentlichen, dann die Datei einspielen.
- **Zuordnung über das Fach**, wenn eine Bezeichnung mehrfach vorkommt (Biologie und Sport in derselben Klasse). Verworfen: Kennungen in der Datei.

## 2026-12-15 – Jahresplanung Etappe J2: Oberfläche
- **Reihenfolge mit Knöpfen „früher/später“ statt Ziehen:** geht gleich mit Maus, Finger und Stift, auch auf dem Handy, und lässt sich ohne Ziehlogik testen. Verworfen: Ziehen im Jahresband (unpräzise bei schmalen Wochen).
- **Eigene Seite `#/jahresplan`, erreichbar aus „Meine Klassen“**, nicht in der Tafel: Planung ist Vorbereitung, nicht Unterricht. Das Thema an der Tafel kommt mit J3.
- **Vergangene Termine sind schreibgeschützt** (eingefroren); Ausfall und Notiz nur für heute und später.

## 2026-12-15 – Jahresplanung Etappe J1: Datei und Einfrieren
- **Datei nennt die Klasse beim Namen** (`klasse: "Q1 Bio"`), weil Claude die Kennungen der Klassen nicht kennt; zugeordnet wird beim Einspielen eindeutig über die Bezeichnung, der Rest wird gemeldet. Verworfen: Kennungen in die Datei (müssten erst aus der App herauskopiert werden).
- **Einfrieren bis gestern mit `eingefrorenBis`** statt nur einzelner Protokolleinträge: so ist auch ein Tag ohne Termin eindeutig „vorbei“, und ein später geänderter Stundenplan ändert die Vergangenheit nicht. Eingefrorene Termine behalten ihre Reihe, auch wenn die Reihen später umgeordnet werden.
- **Sondertermine „ausfall“/„klausur“ gelten für den ganzen Tag** der Klasse; „sonstiges“ ist nur ein Hinweis. Ausfall einzelner Termine (auch künftiger) steht im Protokoll.

## 2026-12-15 – Auszug „namen“ Version 2 (SPEC-auszug-namen-v2, Entwurf; Entscheidungen der Lehrkraft)
- **Stundenpläne mit „gültig ab“** im Notenbuch (aktueller und höchstens ein kommender, vergangene des Schuljahrs unsichtbar im Auszug); Startseite und Lehrraum wählen mit derselben Regel `planAm`. Grund: Halbjahreswechsel ohne Widerspruch zwischen den Apps und mit richtiger Vorschau. Verworfen: nur ein Plan wie bisher (Vorschau aufs 2. Halbjahr falsch), beliebiger Verlauf mit Oberfläche (zu viel Notenbuch-Oberfläche).
- **`vorgaenger` im Auszug:** „Als neues Halbjahr kopieren“ vergibt eine neue Kennung; Jahresplan und Protokoll folgen dem Vorgänger. **Die Tafel nicht** – neue, leere Tafel wie heute. Verworfen: von Hand neu verknüpfen.
- **Lehrstoff bleibt im Notenbuch**, Ausfall protokolliert nur Lehrraum; **Jahrgang und gA/eA pflegt Lehrraum.**
- **Stundenkonten schätzt Claude** beim Erzeugen des Jahresplans (die schuleigenen Curricula nennen keinen Umfang), die Lehrkraft korrigiert. Verworfen: Zahlen vorab von der Lehrkraft, gleichmäßige Verteilung.
- **Reihenfolge:** erst Leser (Startseite, Lehrraum) für Version 1 und 2, dann schreibt das Notenbuch Version 2.

## 2026-12-15 – Jahresplanung (SPEC-jahresplanung, Entwurf; Entscheidungen der Lehrkraft)
- **In Lehrraum, nicht als öffentliche Startseiten-Seite:** Pläne sind privat, änderbar am Gerät, verschlüsselt abgeglichen. Verworfen: öffentliche Datenseite im Startseiten-Repo (nur per Claude-Sitzung änderbar, für alle sichtbar); Planung einzelner Stunden mit Bibliothek/Unterrichtseinheiten (erst, wenn sich die Jahresplanung bewährt).
- **Claude erzeugt den Plan als Datei, die App ruft keine KI auf** (Plattformregel). Planungsebene ist die Reihe mit Stundenkonto; die Wochenansicht rechnet sie auf die Termine aus dem Notenbuch-Stundenplan um und rückt bei Ausfall nach. Verworfen: fest datierte Stundenthemen (nach dem ersten Ausfall falsch).
- **Grundlage ist der schulinterne Arbeitsplan**, das KC prüft die Abdeckung. Zuerst Biologie Sek II und Sek I; Sport später.

## 2026-12-13 – PowerPoint an der Tafel: über PDF und die Bühne
- **PowerPoint als PDF statt eigener Folienansicht** (Entscheidung der Lehrkraft): Eine Web-App kann PowerPoint nicht starten, und .pptx selbst darzustellen wäre ein wackliger Nachbau (Schriften, Layouts, Animationen). Als PDF wird jede Folie eine Seite zum Beschriften; gezeigt wird mit „Präsentieren“. Verworfen: .pptx-Darstellung in der Tafel. Vorerst nicht: ein Start-Knopf für PowerPoint auf der Tafel wie für Quizzo und Klassenfunk (Etappe K) – der würde nur ein fremdes Fenster öffnen und kann eine eigene Etappe werden.
- **Tasten wie in PowerPoint**, damit Funk-Presenter ohne Einstellung gehen (Bild ab/auf, B/., W/,, F5/Umschalt + F5). Leertaste und Eingabe bleiben frei (Leertaste hält die Ansicht zum Verschieben, Eingabe löst den fokussierten Knopf aus).
- **Blättern per Antippen nur neben dem Blatt**, nicht durch Wischen: Wischen mit einem Finger zeichnet an Geräten ohne Stift, mit zwei Fingern verschiebt und zoomt es – beides bliebe sonst nicht verlässlich.

## 2026-12-12 – Start-Knöpfe und gespeicherte Stunden (SPEC-stunden-und-startknoepfe, Entscheidungen der Lehrkraft)
- **Knopf startet sofort**, Modus beim Planen festgelegt. Verworfen: Rückfrage vor jedem Start (ein Tipp mehr).
- **Tippen startet bei jedem Werkzeug**, Strich bleibt Strich. Verworfen: Start nur mit dem Auswahlwerkzeug (im Unterricht umständlich).
- **Stunden erst als Datei, Bibliothek später.** Verworfen: beides zugleich (Migration, mehr Fehlerquellen), nur Bibliothek (keine Weitergabe).
- **Einspielen hängt Seiten hinter der aktuellen an** (rückgängig zu machen). Verworfen: Tafel ersetzen, jedes Mal nachfragen.

## 2026-12-12 – Rückweg zur Tafel (Etappe S8, Wunsch der Lehrkraft)
- **Knopf „‹ Tafel“ in Quizzo und Klassenfunk** (Entscheidung der Lehrkraft) statt gleichem Tab oder bloßem Tab-Wechsel; nach „Beenden“ automatisch zurück. Über die Adresse geht nur die Klassenkennung, die Ziel-Apps bauen die Tafel-Adresse selbst.

## 2026-12-12 – Schnellstart für Quizzo und Klassenfunk (SPEC-unterricht-steuern, Etappe S7)
- **Starten in der Tafel, steuern im neuen Tab:** Die Tafel listet Quizze/Präsentationen und startet über die vorhandenen Datenbankfunktionen (`spiel_erstellen`, `kf_sitzung_starten`); der Tab öffnet direkt die Lobby. Grund: zwei bis drei Schritte und ein Wechsel in die Startliste der anderen Anwendung fallen weg, ohne Quizzo oder Klassenfunk zu ändern. Verworfen: QR-Code zuerst in einem Fenster der Tafel (ein Wechsel mehr).
- **Quizzo-Modus als Pillen über der Liste (Einzeln voreingestellt)** statt Rückfrage nach jedem Antippen. Challenge bleibt in Quizzo selbst.
- **Klassenfunk-PIN automatisch an eine laufende Freigabe** statt eigenem Eintrag „mit Mitmachen“. Nur wenn die Freigabe auf diesem Gerät gemerkt ist und ihr Ende in der Zukunft liegt (der Server nimmt die PIN bis zum Löschen 48 h danach an). Fehler dabei bleiben still – der QR-Code am Beamer reicht.
- **Kein Vorname als Quizzo-Spitzname** (Datenschutzregel von Quizzo: keine Klarnamen); Quizzo über Mitmachen deshalb vorerst nicht.

## 2026-12-11 – Unterricht von der Tafel aus steuern (SPEC-unterricht-steuern)
- **Steuern statt einbetten:** Die Tafel schiebt Material und Klassenfunk-Beitritt über die laufende Mitmachen-Freigabe auf die Schülergeräte; Klassenfunk/Quizzo laufen im neuen Tab. Die Entscheidung vom 18.11.2026 (keine eingebetteten Anwendungen in der Tafel) bleibt.
- **Ein QR-Code je Stunde:** Transport über den kleinen Stand (`lr_mitmachen_stand`), den die Schülergeräte ohnehin alle 5 s abrufen.
- **Material unverschlüsselt, nur Ordnernamen:** Lernangebote sind öffentlich; Gruppenkennungen sind zufällig (`g1` …). Server und Client prüfen `^[a-z0-9-]{1,60}$`; die Adresse baut die Schülerseite selbst – so kann über den Server keine fremde Adresse auf Schülergeräte gelangen.
- **Empfänger:** alle oder eine Gruppe; einzelne Schüler vorerst nicht. „Für alle“ ersetzt Gruppeneinträge desselben Angebots.
- **Klassenfunk ohne Änderung am Klassenfunk:** Lehrraum ruft `kf_sitzung_starten` auf und öffnet dessen Beamer-Ansicht im neuen Tab; die PIN (ohnehin öffentlich am Beamer) steht unverschlüsselt an der Freigabe (Migration 023, noch nicht ausgeführt – deshalb dort ergänzt statt neuer Nummer). Schüler sehen einen Hinweis unten statt eines weiteren Knopfs in der Kopfzeile (Platz auf iPad hochkant und Handy) und öffnen den Klassenfunk als Blatt über ihrer Seite.

## 2026-12-11 – Seiten an Gruppen verteilen (SPEC-gruppenseiten.md)
- **Eigene Kopie je Schüler** statt eines gemeinsamen Gruppenblatts (Entscheidung der Lehrkraft): baut auf dem bestehenden Mitmachen auf; Echtzeit-Zusammenarbeit wäre deutlich aufwendiger und fehleranfälliger. **Ganze Seiten**, keine Bereiche. **Zuteilung je Freigabe wählbar:** durch die Lehrkraft (per Hand oder zufällig) oder Selbstwahl der Schüler.
- **Grenze für Bilder je Freigabe auf 30 anheben** (Entscheidung der Lehrkraft; braucht eine Migration im Quizzo-Repo, Etappe G4).
- **Sitzungsdaten und Abgaben Version 2 nur mit Verteilung:** Alle anderen Freigaben bleiben Version 1, damit noch nicht neu geladene Schülergeräte sie weiter öffnen. Ein altes Gerät lehnt Version 2 ab, statt nur die erste Seite zu zeigen.
- **Seitenkennung bleibt in der Kopie des Schülers**, damit die Lehrkraft jede Schülerseite der verteilten Seite zuordnen kann; die Elemente bekommen neue Kennungen. Beim Übernehmen auf die Klassentafel entstehen ohnehin neue Kennungen.
- **Zuteilung über Schüler-Kennungen, gespeichert als Platzkennungen:** Die Plätze entstehen erst beim Start mit zufälligen Kennungen; `neueSitzungsdaten` übersetzt. Schüler-Kennungen der Klasse gehen nie mit.
- **Gruppen liegen nur verschlüsselt** in Sitzungsdaten bzw. Abgabe; der Server sieht keine Gruppen und braucht dafür keine Migration.

## 2026-12-09 – Bewegung der Ansicht und Barrierefreiheit nach Apples Richtlinien
- **Grundlage:** Prüfung mit den Skills „apple-design“ (Human Interface Guidelines) und „apple-motion“ (Designing Fluid Interfaces). Für eine Web-App gelten nur Prinzipien und Grundlagen, nicht Apples Plattformregeln. Umfang von der Lehrkraft gewählt: Barrierefreiheit und Schliff, Schwung und weicher Rand, Fahren statt Springen.
- **Schwung nur beim Schwenken** (Hand-Werkzeug, Leertaste, Finger), nie beim Zeichnen; erst ab 0,25 px/ms (Handballen und langsames Absetzen werfen nichts), höchstens 4 px/ms. Abbremsen 0,995 je ms – zwischen Apples 0,998 (Rollen) und 0,99 (knapp), weil die Tafel nicht weit treiben soll. Jeder Tipp, das Mausrad oder eine neue Fahrt fängt die Ansicht auf.
- **Gummiband statt hartem Stopp** (`weichBegrenzt`), auch beim Zoomen über „ganzes Blatt“ hinaus. Die Zeichenfläche führt dafür die Ansicht „roh“ (ohne Grenze) mit und zeigt sie gedehnt; Tafel übernimmt Kameras der Zeichenfläche unverändert (`beiKamera = setKameraRoh`), die Zeichenfläche begrenzt selbst.
- **Feder kritisch gedämpft (kein Nachschwingen), Antwort 350 ms**, genau gelöst statt schrittweise – unabhängig von der Bildrate. Gefahren wird in Mitte und Logarithmus des Zooms, damit beim Zoomen nichts seitlich schlingert.
- **Gefahren wird bei „Ganzes Blatt zeigen“ und beim Suchsprung auf derselben Seite**; nach einem Seitenwechsel und bei den Zoom-Knöpfen bleibt der Sprung (neue Seite = neue Ansicht; schnelles Mehrfachdrücken bliebe sonst hinter dem Ziel zurück).
- **Unterbrechen jenseits des Rands** setzt die Ansicht sofort auf die Grenze, statt aus der gedehnten Lage weiterzuführen (selten, wenige Pixel, deutlich einfacher).
- **„Bewegung reduzieren“:** kein Schwung, keine Fahrt, kein Zurückfedern – die Ansicht springt. Das Nachgeben am Rand während des Ziehens bleibt (folgt dem Finger).
- **Weniger Transparenz / mehr Kontrast:** Glas wird zur vollen Fläche, keine Unschärfe; bei mehr Kontrast zusätzlich deutlichere Haarlinien und dunklerer bzw. hellerer Nebentext. **Schrift an der Tafel nicht unter 0,75 rem**, in der engen rechten Leiste nicht unter 11 px. Aufklappfelder erscheinen ohne Überschwingen (Apple: Nachschwingen nur nach einer Wurfbewegung).
- **Verworfen:** Vibration und Töne (im Browser des iPads nicht verlässlich, im Unterricht störend), mehr Glas-Effekte (die Tafel lebt von ihrer Ruhe).

## 2026-12-09 – Knopf „T“ an der Auswahl
- **Text schreiben ohne Doppeltippen** (Wunsch der Lehrkraft): Bei genau einem ausgewählten Element mit Text steht ein „T“ vorn in der Leiste an der Auswahl. Er gilt für alle Elemente mit Text (Abschnitt, Zettel, Form mit Text, Verbinder, Textfeld), nicht nur für Abschnitte (Entscheidung der Lehrkraft), damit es überall gleich geht. Tabellen bleiben beim Antippen der Zelle, weil der Knopf nicht wüsste, welche Zelle gemeint ist.

## 2026-12-09 – Whiteboard-Bausteine W5: Abstimmen mit Punkten (Datenmodell Version 17)
- **Neue Freigabe statt Umschalten in der laufenden Sitzung** (Entscheidung der Lehrkraft): Die Sitzungsdaten lassen sich ohne neue Migration nicht nachträglich ändern; ein Umweg über den Bildspeicher wäre fehleranfällig. Vorteil: Die Lehrkraft sortiert und fasst vorher an der Tafel zusammen, und es geht auch mit selbst geschriebenen Zetteln. Nachteil: noch einmal scannen.
- **Punkte am Zettel gespeichert** (`punkte?`, Version 17, Entscheidung der Lehrkraft): Sie bleiben nach dem Ende sichtbar, auf allen Geräten, und „Nach Punkten ordnen“ geht jederzeit. Plakette oben rechts, dunkelblau; 0 Punkte grau, damit man sieht, dass abgestimmt wurde.
- **Häufeln erlaubt** (Entscheidung der Lehrkraft): Punkte wie beim Punktekleben frei verteilen.
- **Zur Wahl steht, was ausgewählt ist** (Zettel und Inhalt ausgewählter Abschnitte), ohne Auswahl alle Zettel der Seite, in Lesereihenfolge, höchstens 40. Die Optionen tragen die Kennung des Zettels an der Tafel – so finden die Punkte ihren Zettel, auch wenn er inzwischen verschoben wurde. Liegt er nicht auf der gezeigten Seite, sagt das Fenster das.
- **Abgabe bleibt eine Seite** (Zettel mit Kennung und `punkte`), damit Senden, Verschlüsseln und Server unverändert bleiben. Gezählt wird nur Bekanntes, höchstens die erlaubte Zahl je Schüler.
- **Nur Summen zeigen:** Das Fenster zeigt, wer mitmacht, aber nie, wer wofür gestimmt hat; die einzelnen Abgaben bleiben im Speicher des Fensters.

## 2026-12-09 – Whiteboard-Bausteine W4: Zettel sammeln über Mitmachen (Datenmodell Version 16)
- **Vorname als Feld des Zettels (`autor?`) → Version 16**, statt als Textzeile im Zettel: Er bleibt klein und unten, wächst nicht mit dem Text und lässt sich nicht versehentlich überschreiben. Ein Gerät mit Version 15 hätte ihn beim Abgleich still verworfen, darum neue Version.
- **Keine neue Migration:** Die Abgabe bleibt eine verschlüsselte Seite (`lr_abgaben`), die nur Zettel enthält; die Sitzungsdaten tragen zusätzlich `sammeln` (Frage, Höchstzahl, Namen) – `SITZUNG_VERSION` bleibt 1, ältere Sitzungen haben das Feld einfach nicht.
- **Eingehende Zettel werden bereinigt** (`zettelAus`): nur Text und Farbe aus fünf festen Farben, höchstens die Höchstzahl, kein `autor`, kein `gesperrt`. Den Vornamen setzt erst die Tafel der Lehrkraft – eine veränderte Schülerseite kann so keinen fremden Namen unterschieben.
- **„Auf die Tafel“ legt nur Neues:** Bereits gelegte Zettel (erkannt an Platz, Kennung, Farbe und Text) werden nicht doppelt gelegt; ein geänderter Zettel gilt als neu. Jeder Druck ist ein eigener Abschnitt und ein Schritt im Verlauf.
- **Standard „ohne Namen“:** schützt Schüler bei Meinungsfragen; die Lehrkraft sieht im Fenster trotzdem, von wem ein Zettel ist. Höchstzahl als feste Stufen (1, 3, 5, 10) statt freiem Feld – große Knöpfe statt Tastatur am Board.

## 2026-12-09 – Whiteboard-Bausteine W3: Zellfarben, Wärmebild, Suchen, Sperren, Ausrichten (Datenmodell Version 15)
- **Alles noch in Version 15** (noch nicht veröffentlicht): `gesperrt?` an jedem Element, an der Tabelle `zellFarben?` (je Zelle heller Ton oder null, nur gespeichert, wenn eine Zelle gefärbt ist) und `waerme?` (`spalten` | `zeilen`). Unbekannte Werte fallen beim Prüfen weg.
- **Zellfarbe über das Füllwerkzeug**, nicht über einen neuen Knopf: Tippen in eine Zelle färbt sie im hellen Ton der gewählten Farbe (Text bleibt lesbar), dieselbe Farbe noch einmal nimmt sie weg. Eine eigene Zellfarbe geht dem Wärmebild vor.
- **Wärmebild nur aus Zahlen in der Zelle** (Komma, Tausenderpunkt, Minus, gängige Einheiten wie %, cm, kg); Kopfzeile und Text bleiben weiß; eine Spalte/Zeile braucht mindestens zwei Zahlen. Skala hellgelb → orange → rot (`#fff4c2` → `#f28b6b`), linear zwischen kleinstem und größtem Wert. Ein Knopf schaltet weiter: je Spalte → je Zeile → aus.
- **Gesperrtes gilt wie freie Fläche:** Ein Zug darauf zieht einen Auswahlrahmen auf, der Gesperrtes übergeht; ein bloßer Tipp zeigt kurz ein Schloss (der Hinweis zum Entsperren kommt nur einmal je Tafel). So stört ein gesperrtes Arbeitsblatt, das die ganze Seite bedeckt, nicht bei jedem Tipp. Schreiben darauf geht weiter (neue Striche sind eigene Elemente); Radierer, Schwamm, Kritzeln, Strg + A, Abschnitte (Mitnehmen) und „Seite leeren“ lassen Gesperrtes stehen. Entsperren nur über langes Drücken / Rechtsklick („Entsperren“ im Menü, danach ist es ausgewählt). Nicht im Schülermodus und nicht auf der Bühne (dort kein Menü).
- **Ausrichten als Unterreihe der Befehlsleiste** (Knopf „Ausrichten“, dann neun Befehle und „Zurück“) statt neun weiterer Knöpfe in der ohnehin langen Leiste. Gruppen bewegen sich als Ganzes, Verbinder laufen nur mit. Verteilen ab drei Einheiten; „Als Raster ordnen“: Spalten = aufgerundete Wurzel der Anzahl, Feldgröße = größtes Element, Lücke 40, Lesereihenfolge von oben links.
- **Suchen ändert nichts:** Funde werden mit einem kurz aufleuchtenden Ring gezeigt, nicht ausgewählt (gesperrte Funde ließen sich sonst anfassen). Auf einem Blatt fester Größe bleibt die eingepasste Ansicht, wenn der Fund ganz zu sehen ist; sonst führt die Ansicht hin (ohne näher heranzuzoomen). Das Suchfeld hängt an `body`, weil die Kopfgruppe eine Unschärfe hat, die ein festes Feld darin einschließen würde. Nicht im Schülermodus, nicht auf der Bühne.

## 2026-12-09 – Beschriftung neben dem Verbinder, Schriftgröße an der Auswahl (Datenmodell Version 15)
- **Beschriftung über bzw. rechts neben der Linie** (Wunsch der Lehrkraft nach dem Test am iPad): mittendurch war sie schwer zu lesen. Der Abstand richtet sich nach der Größe der Beschriftung, damit sie die Linie nie berührt.
- **Schrift kleiner/größer als zwei Knöpfe an der Auswahl** mit festen Stufen, jedes Element von seiner eigenen Größe aus: wirkt gleich für alle Textarten. Verworfen: die drei Stärke-Punkte der Kapsel (nur drei Größen, und bei Formen ändern sie die Linienbreite).
- **Neue Felder = neue Version (15)**, obwohl sie wegfallen dürften: Ein Gerät mit Version 14 hätte die Größen beim Abgleich sonst still verworfen.

## 2026-12-09 – Whiteboard-Bausteine W2: Verbinder und Abschnitte (Datenmodell Version 14)
- **Verlauf wird gespeichert, aber immer nachgezogen:** Jeder Verbinder trägt seine Punkte, damit Zeichnen, Treffer, Export und Prüfung ohne seine Enden auskommen. Nach jedem Befehl (auch Rückgängig/Wiederholen) berechnet `nachziehen` den Verlauf aus der Lage der Enden neu – so muss kein Befehl die Verbinder mitführen. Verworfen: Verlauf nur beim Zeichnen berechnen (dann bräuchten Treffer, Rahmen und PDF-Export jeweils die ganze Seite).
- **Verbinder ohne Ende verschwinden** beim Nachziehen und Laden; alle üblichen Löschwege nehmen die Verbinder deshalb gleich mit in den Befehl, damit Rückgängig beides zurückholt.
- **Biegung als Abstand quer zur Richtung** (nicht als fester Punkt): Beim Verschieben der Enden behält die Kurve ihre Form.
- **Abschnitte liegen immer hinten** (sichergestellt beim Nachziehen) und werden **nur an Rand und Titelleiste** getroffen, im Auswahlrahmen nur ganz umschlossen: Sonst wäre ihr Inhalt kaum noch anzutippen oder mit dem Rahmen zu wählen. Zugehörigkeit nur aus der Lage (Mitte darin), nicht gespeichert.
- **Plus-Griffe nur an Whiteboard-Blöcken** (Zettel, Blockformen, Formen mit Text oder Füllung): Ein leeres Rechteck im Matheunterricht soll keine Griffe bekommen, die beim Antippen daneben einen Block anlegen. Der obere Plus-Griff liegt über dem Drehgriff.
- **Doppeltippen auf den Biegegriff beschriftet:** Der Griff sitzt genau dort, wo die Beschriftung steht.

## 2026-12-09 – Whiteboard-Bausteine W1: Blöcke und Klebezettel (Datenmodell Version 13)
- **Keine zweite Farbpalette:** Fläche von Blöcken und Zettel nehmen den hellen Ton der gewählten Farbe (feste Töne je Farbe der Palette, Orange → Zettelgelb, fremde Farben mit Weiß gemischt). So färbt die Farbwahl an der Auswahl auch Zettel richtig um, und es gibt nichts Neues zu lernen. Verworfen: eigene Pastellpalette für Zettel.
- **Text als Eigenschaft der Form** (`text`, `textGroesse`) statt Gruppe aus Form und Text: Er wandert, dreht und wächst mit, und Verbinder (W2) hängen an genau einem Element.
- **Umbruch im Kern mit Messfunktion:** Die Zeichenfläche misst mit dem Canvas, ohne Browser wird geschätzt. Wachsen der Form rechnet mit der Schätzung – kleine Abweichungen sind möglich, die Form ist dann etwas zu groß oder zu klein.
- **Lange Wörter verkleinern die Schrift** (höchstens auf die Hälfte), bevor mitten im Wort getrennt wird: Fachwörter wie „Kohlenstoffdioxid“ sollen ganz bleiben.
- **Gedrehte Formen wachsen nicht:** Sonst wanderten sie beim Schreiben, weil die Drehung um die Mitte wirkt.
- **Blockformen hinter „Weitere Formen“**, Fläche und Linienart unter 80rem als weiterschaltende Knöpfe: Die Kapsel muss bei 1024 px (iPad quer) ohne Rollen passen.
- **Neuer Zettel ohne Text wird verworfen** (ein versehentliches Antippen hinterlässt nichts) und **nicht ausgewählt** (sonst färbte die nächste Farbwahl ihn um).

## 2026-11-18 – Stift schnell wieder aufgesetzt (iPad)
- **Berührungen auf den Ebenen der Tafel selbst abfangen** (`touchstart`/`touchmove` mit `preventDefault`, nicht passiv): Am iPad hielt Safari schnelles Absetzen und Wiederaufsetzen des Apple Pencil trotz `touch-action: none` manchmal für einen Doppeltipp und brach den zweiten Strich ab (`pointercancel`). Nur auf den `canvas`-Ebenen, damit Eingabefeld und Feld „Tabelle einfügen“ normal bedienbar bleiben.
- **Abgebrochener Stiftstrich bleibt stehen:** Der Browser bricht einen Stiftstrich nie auf Wunsch der Lehrkraft ab; was bis dahin geschrieben war, gilt (auch beim Radieren, Ziehen usw.). Bei Fingern heißt ein Abbruch meist „Geste“ – dort wird wie bisher verworfen.
- **Prüfansicht zählt Abbrüche** und zeigt den Abstand zum vorigen Strich, damit sich die Ursache am Gerät belegen lässt.

## 2026-11-18 – Gebogene Linien, Einrasten, rechte Leiste (Datenmodell Version 11)
- **Rechte Leiste immer einspaltig, Knöpfe schrumpfen** statt zwei Spalten: Am iPad nahm die zweite Spalte der Tafel zu viel Breite (Rückmeldung der Lehrkraft). Bei wenig Höhe nur noch Symbole – kleiner als 56 px, ausdrücklich so gewünscht.
- **Bogen als Punkt auf der Kurve** (nicht als Kontrollpunkt): Der Griff liegt genau dort, wo man die Linie sieht, und Verschieben/Drehen/Strecken behandeln ihn wie die Endpunkte.
- **Griffe an den Enden statt Rahmengriffe** bei einer einzelnen Linie: Rahmengriffe verzerren eine Linie nur indirekt, und ein Seitengriff läge bei einer Kurve auf dem Biegegriff.
- **Einrasten mit 3° Fang** statt immer: So bleiben schräge Linien frei möglich, und die üblichen Winkel (0°, 15°, 30°, 45°, 90° …) treffen sich ohne Taste – am iPad gibt es keine Umschalttaste.

## 2026-11-18 – Linienart und Pfeilspitzen (Datenmodell Version 10)
- **Eigenschaften der Formen statt neuer Werkzeuge:** „Doppelpfeil“ und „gestrichelte Linie“ sind Linie bzw. Pfeil mit einer Eigenschaft, gewählt im Feld des Werkzeugs. Die linke Leiste bleibt so lang wie bisher, und vorhandene Formen lassen sich an der Auswahl umstellen.
- **Eine Linienart für alle Formen** (wie die Strichstärke): Wer gestrichelt zeichnet, will das meist für mehrere Formen. Verworfen: je Werkzeug eine eigene Linienart (schwer zu durchschauen, welche gerade gilt).
- **Pfeilspitzen immer durchgezogen**, sonst zerfällt eine gestrichelte Spitze.
- **Neue Version 10** aus demselben Grund wie Version 9: Ältere Geräte sollen neuere Tafeln nicht annehmen und dabei Eigenschaften verlieren.

## 2026-11-18 – Ausgefüllte Formen (Datenmodell Version 9)
- **Deckend in der Randfarbe** statt durchscheinend: „ausgefüllt“ soll aussehen wie ausgemalt (Mengen, Punkte, Flächen in Skizzen). Wer etwas lesbar markieren will, nimmt den Textmarker.
- **Neue Version 9** statt stillem Zusatzfeld: Ein Gerät mit älterer Fassung würde die Füllung sonst beim Speichern verlieren; so lehnt es neuere Tafeln beim Abgleich ab, bis es neu geladen ist.
- **Eine Wahl für Rechteck und Ellipse** im Feld des Werkzeugs (wie Radierer/Auswahl) und ein Knopf an der Auswahl für vorhandene Formen – auch für Dreiecke aus dem Begradigen. Verworfen: eigene Werkzeuge „gefülltes Rechteck“ (linke Leiste würde länger).
- **Ausgefüllt trifft auch innen** (Auswahl, Radierer), leer nur am Rand – sonst könnte man in einem leeren Rechteck nicht schreiben, ohne es zu treffen.

## 2026-11-18 – Lasso-Auswahl
- **Lasso als zweite Art des Werkzeugs „Auswahl“**, nicht als eigenes Werkzeug: Die linke Leiste bleibt so kurz, und das Muster (gewähltes Werkzeug noch einmal antippen → Feld) kennt man schon vom Radierer.
- **Überwiegend innen statt berührt:** Beim Rechteck genügt Berühren (schnell viel erwischen); beim Lasso zählt, ob mehr als die Hälfte der kennzeichnenden Punkte innen liegt – sonst käme beim Umkreisen eines Wortes jeder Strich mit, der nur hineinragt. Verworfen: vollständig innen (zu streng bei krakeligen Schleifen).

## 2026-11-18 – Abdecken, Scheinwerfer, Geometrie, Arbeitsform, Geräuschampel, QR-Code
- **Arbeitsform, Geräuschampel, QR-Code als Fenster** (wie Uhr und Notiz): verschiebbar, vergrößerbar, mit der Tafel gemerkt. **Abdecken, Scheinwerfer und Geometrie als eigene Ebenen**, nicht als Fenster: Sie gehören zur ganzen Fläche bzw. zur Tafel und haben keine Titelzeile. Sie werden nicht gespeichert – nach dem Neuladen ist die Tafel frei. **Seit 17.12.2026 gilt die Abdeckung je Seite** (Wunsch der Lehrkraft): Sie bleibt auf der Seite, auf der sie eingeschaltet wurde; der Scheinwerfer gilt weiter für die ganze Tafel.
- **Geometrie-Werkzeuge in Tafel-Koordinaten:** Sie wachsen mit dem Zoom wie ein echtes Lineal und messen auf A4-Blättern echte Zentimeter. Verworfen: feste Bildschirmgröße (dann stimmte die Skala nie mit dem Blatt überein).
- **Anlegen nur beim Aufsetzen:** Liegt der Anfang eines Strichs dicht an einer Kante, folgt der ganze Strich dieser Kante. Verworfen: Einrasten mitten im Strich (überraschend beim Freihandschreiben neben dem Lineal).
- **Drehen um den Nullpunkt** (rot markiert), damit man den Nullpunkt auf einen Punkt legen und das Werkzeug darum drehen kann.
- **Geräuschampel misst nur den Pegel** und schaltet das Mikrofon nur auf Knopfdruck ein; beim Schließen wird es freigegeben. Leiser wird erst nach 1,5 s angezeigt, damit Rot nicht bei jeder Atempause verschwindet.
- **QR-Code nur für http/https-Adressen**, auf dem Gerät berechnet (Bibliothek `qrcode`, ohne Netz).

## 2026-11-18 – Keine eingebetteten Anwendungen mehr in der Tafel
- **Quizzo, Klassenfunk und Lernangebote aus der rechten Leiste entfernt** (Wunsch der Lehrkraft): Sie werden besser draußen auf der Startseite benutzt. Die rechte Leiste ist damit reine Werkzeugleiste für den Unterricht an der Tafel. Ersetzt die Entscheidung „Quizzo, Klassenfunk und Lernangebote in der Tafel (Etappe 5a)“.
- Gespeicherte Fenster dieser Arten fallen beim Laden still weg, ohne neue Datenversion: Fenster sind Ansichtszustand, kein Tafelinhalt.

## 2026-11-16 – Fenstergröße per Eckgriff
- **Der Inhalt wird gleichmäßig vergrößert (CSS `zoom` am Inhalt), nicht das Fenster in Breite und Höhe frei gezogen:** Uhr und Timer bestehen aus Schrift und Knöpfen – größer soll heißen „vom hinteren Platz lesbar“, wie bei einem Bild. `zoom` statt `transform: scale`, damit das Fenster seinen Platz behält und Verschieben/Begrenzen weiter stimmen.
- **Die Titelzeile wächst nicht mit:** Ihre Knöpfe bleiben handlich, und ein stark vergrößertes Fenster lässt sich weiter greifen.
- **Griff halb außerhalb der Ecke** (wie an Bildern), damit er keine Knöpfe im Fenster verdeckt.
- **Kein neues Datenmodell:** `skala` ist ein zusätzliches, freiwilliges Feld der Fenster; fehlt es, gilt 100 %. Fenster werden nicht abgeglichen (je Gerät).
- **Anwendungsfenster ausgenommen:** Sie haben schon „auf die ganze Fläche vergrößern“; ein Zoom der eingebetteten Seite würde deren eigenes Layout stören.

## 2026-11-16 – Aufklappfelder direkt an der Seite, Hover nur mit Maus
- **Aufklappfelder der Leisten per Portal an `document.body`** statt im `<aside>`: Die Leisten rollen (`overflow-y: auto`), und Safari am iPad schneidet feste Elemente in einem rollbaren Bereich ab – das Feld des Radierers erschien dann nicht. Verworfen: Leiste nicht rollbar machen (auf kleinen Bildschirmen passen nicht alle Werkzeuge).
- **Hover nur bei `(hover: hover)`, gewählt schlägt Hover und Drücken:** Am iPad blieb :hover nach dem Antippen hängen und machte das gewählte Werkzeug blass, so dass nicht zu erkennen war, ob es gewählt ist.


## 2026-11-15 – Ganzes PDF löschen, aufliegende Hand neben offenen Feldern
- **PDF-Kennung am Bild der PDF-Seite** (`Bild.pdf`, Datenmodell Version 8) statt am Hintergrund wie in Version 4/5: Die PDF-Seite bleibt ein gewöhnliches Bild (verschieben, drehen, einzeln löschen), aber die Seiten eines Imports gehören zusammen. Kennungen aus Version 4/5 gehen bei der Umwandlung ans Bild; PDF-Bilder aus Version 6/7 haben keine und werden nicht erraten.
- **„Ganzes PDF“ als dritte Antwort bei „Seite löschen“** (wie bis Version 5), nur bei mehrseitigen PDFs. Gelöscht werden alle Seiten, deren unterstes PDF-Bild zu diesem PDF gehört, mit allem darauf – wie „Seite löschen“ ohne Rückgängig, deshalb mit Rückfrage. Eine duplizierte Seite gehört dazu, ein über Kopieren/Einfügen eingefügtes PDF-Bild nicht (es wird ein gewöhnliches Bild). Verworfen: eigener Knopf an der Auswahl (zweiter Weg zum selben Ziel, Gefahr beim Antippen).
- **Aufklappfelder schließen nicht durch die aufliegende Hand:** Am iPad öffnete der Stift das Feld (Hintergrund, Radierer, Mehr Farben, Format), die aufliegende Hand galt als „außerhalb antippen“ und schloss es sofort – es schien, als gehe es nicht auf. Finger-Berührungen bis 2 s nach der letzten Stiftbewegung (auch schwebend) und zweite Finger zählen jetzt nicht (`tafel/handballen.ts`). Ebenso schließt die Hand kein offenes Textfeld und nicht „Tabelle einfügen“. Maus, Stift und ein Finger ohne Stift schließen wie bisher. Verworfen: Schließen erst beim Loslassen (Schreiben neben dem Feld soll es weiter sofort schließen).


## 2026-11-14 – Tafeln auf allen Geräten (Etappe C)
- **Nur der Inhalt wird abgeglichen** (Titel, Format, Seiten), nicht Ansicht, gezeigte Seite und offene Fenster: Sonst löste schon Verschieben oder Zoomen auf dem anderen Gerät „neuer Stand geladen“ aus. Ob sich etwas geändert hat, entscheidet eine Prüfsumme des Inhalts; der Änderungszeitpunkt der Tafel zählt nur noch Inhaltsänderungen.
- **Die zuletzt geänderte gilt, ohne Zusammenführen** (SPEC). Ausnahme nur beim allerersten Abgleich, wenn beide Seiten schon eine eigene Tafel haben: Die ältere wird angehängt statt verworfen. Das Anhängen wird erst hochgeladen, wenn die Tafel es zeigt (sonst könnte eine gleichzeitige Änderung es doppelt anhängen).
- **Ein Tafel-Schlüssel für alle Tafeln** im Klassen-Tresor plus Kopie auf dem Gerät: Eine Passwortänderung verschlüsselt nur den Klassen-Tresor neu. Ohne Kopie und mit unlesbarem Klassen-Tresor wird kein neuer Schlüssel erzeugt (sonst würden die Tafeln anderer Geräte unlesbar und überschrieben).
- **Dateien vor der Tafel hochladen, auf dem Server erst nach einem Tag löschen:** So zeigt keine Tafel auf eine fehlende Datei, und ein Gerät räumt nie eine Datei weg, deren Tafel gerade erst unterwegs ist. Fehlt beim Zeichnen ein Bild, versucht es die Tafel nach 20 Sekunden erneut.

## 2026-11-14 – Ein Passwort, ein Schlüsselbund (Etappe B)
- **Grundschlüssel statt abgeleiteter Schlüssel im Bund:** Gespeichert wird das Passwort als nicht exportierbarer PBKDF2-Schlüssel (`importKey(..., false, ['deriveKey'])`). Daraus entstehen für jedes Salz dieselben Schlüssel wie bisher aus dem Passwort – die Formate von Notenbuch, Namensliste und Klassen bleiben unverändert, und neue Salze (z. B. Klassen-Tresor nach Passwortänderung, später Tafel-Schlüssel) brauchen keine erneute Eingabe. Auslesen lässt sich das Passwort nicht; wer das Gerät entsperrt in der Hand hat, kann ohnehin alles öffnen – wie mit den bisher gespeicherten Schlüsseln.
- **Abmelden erkennt jede Anwendung selbst** am Fehlen der gemeinsamen Anmeldung im `localStorage` – Quizzo und Klassenfunk müssen dafür nicht geändert werden. Nur das Fehlen zählt, nicht eine ohne Netz abgelaufene Sitzung.
- **Die Namensliste ist der Maßstab:** Passt sie nicht zum Bund, ist der Bund veraltet (Passwort geändert) und wird gelöscht. Das Notenbuch verschlüsselt deshalb beim Passwortwechsel zuerst die Namensliste neu und ersetzt erst dann den Bund.
- **Keine Zeitsperre mehr im Notenbuch** (Wunsch der Lehrkraft): Schutz bieten Gerätesperre, „Auf diesem Gerät sperren“ und Abmelden. Ohne Anmeldung wird kein Bund angelegt; dann fragt das Notenbuch bei jedem Öffnen.

## 2026-11-14 – Tabelle (SPEC Etappe D)
- **Eigenes Element `tabelle`** mit gespeicherten Spaltenbreiten und Zelltexten; die Zeilenhöhe wird aus dem Text berechnet (Zeilenumbrüche), nicht gespeichert. So bleibt das Modell klein und es gibt keine Höhe, die nicht zum Text passt. Verworfen: Tabelle aus einzelnen Linien und Textfeldern (nicht als Ganzes zu ändern).
- **Kein automatischer Umbruch** langer Zellen: Text, der nicht passt, wird abgeschnitten; breiter ziehen oder Umschalt + Enter. Ein Umbruch nach Breite bräuchte eine Textmessung, die sich im Datenmodell (ohne Browser) nicht genau machen lässt.
- **Zeilen und Spalten am Ende** anfügen/entfernen statt „an der gewählten Zelle“: Die Auswahl kennt keine einzelne Zelle; am Ende ist auf dem Board am einfachsten zu treffen.
- **Datenmodell Version 7** statt mit Etappe A in Version 6, weil Etappe A schon veröffentlicht war.
- **Würfel entfernt** auf Wunsch der Lehrkraft (Platz für das Werkzeug; Zufall & Gruppen deckt das Auslosen ab).

## 2026-11-15 – Keine Textauswahl auf der Tafel
- **Die ganze Tafel sperrt die Textauswahl** (CSS `user-select: none` und `selectstart` verhindert), nur Eingabefelder erlauben sie. Verworfen: nur die Zeichenfläche sperren (so war es; der Handrücken trifft oft die Leisten oder den Rand).
- **Der Stift hebt eine bestehende Auswahl auf**, der Finger nicht – sonst würde jeder Handballen auch eine gewollte Auswahl in einem Feld löschen.

## 2026-11-14 – PDF-Seiten als Bild (SPEC Etappe A)
- **PDF-Seite = Bild-Element plus Blattmaß der Seite** (`Seite.blatt`) statt Hintergrund: So gilt alles, was Bilder können (drehen, verschieben, löschen, rückgängig), ohne eigene PDF-Knöpfe. Das Blatt behält das Maß der PDF-Seite, auch wenn das Bild gelöscht oder verschoben wird. Verworfen: PDF weiter als Hintergrund mit mehr Knöpfen (doppelte Bedienung).
- **Ältere PDF-Seiten werden beim Laden umgewandelt** (Version 5 → 6), so dass sie gleich aussehen; das Bild liegt zuunterst, das Geschriebene darüber bleibt unverändert. Die PDF-Kennung und „alle Seiten dieses PDFs löschen“ entfallen.
- **„Bild wählen …“ für alle Seiten lässt PDF-Seiten aus** – ein Hintergrundbild würde das Maß der PDF-Seite ändern.

## 2026-11-14 – Handballen: Stift hat Vorrang
- **Stift verwirft, was die Hand begonnen hat** (Geste oder Fingerstrich), statt übergangen zu werden.
- **Berührungen während und bis 1 s nach dem Stift sind Handballen.** Verworfen: Größe der Berührfläche auswerten (meldet Safari nicht verlässlich); Finger nach dem ersten Stift ganz abschalten (dann ginge Verschieben mit dem Finger nicht mehr).

## 2026-11-14 – Zufall & Gruppen (SPEC Etappe 4)
- **„Heute nicht da“ und „schon dran“ nicht speichern:** Das wären Anwesenheitsdaten; die gehören ins Notenbuch, nicht in die Tafel. Nach dem Schließen des Fensters ist alles weg.
- **Nur in der Klassentafel:** In der freien Tafel gibt es keine Namen; der Knopf erscheint dort nicht.
- **Gruppen als Text-Element an die Tafel:** ein Schritt im Verlauf, wie jeder andere Text verschieb- und löschbar. Verworfen: eigene Element-Art für Gruppen (mehr Code ohne Nutzen).
- **Gleichmäßige Gruppen:** Bei „Personen je Gruppe“ so viele Gruppen, dass keine größer ist als gewünscht; Größen unterscheiden sich höchstens um eins.

## 2026-11-14 – Klassen mit Namen und Abgleich (SPEC Etappe 3)
- **Notenbuch-Passwort, eigener Schlüssel:** Der Klassen-Tresor hat ein eigenes Salz; wer ihn öffnen kann, kann damit weder Notenbuch noch Namensliste öffnen. Gibt es eine Namensliste, muss das Passwort zu ihr passen – so kann kein zweites Passwort entstehen.
- **Schlüssel statt Passwort auf dem Gerät:** nicht exportierbarer `CryptoKey` in IndexedDB. Verworfen: Passwort in jedem Besuch neu fragen (lästig im Unterricht), Passwort speichern (unsicher).
- **Tafeln bleiben auf dem Gerät:** zu groß (Bilder, PDFs) und nicht gewünscht. Abgeglichen werden nur Klassen, Vorlage und Namen.
- **Kennung der Notenbuch-Klassen aus der Notenbuch-Kennung abgeleitet** (Hex-Zeichen): Zwei Geräte legen dieselbe Klasse an, ohne sich abzusprechen – keine Doppelten.
- **Neuere Änderung gewinnt je Klasse, Löschungen mit Zeitpunkt:** einfach und für eine Person mit wenigen Geräten ausreichend. Verworfen: feldweises Zusammenführen.
- **Im Notenbuch gelöscht → hier archiviert:** Die Tafel der Klasse soll nicht unbemerkt verloren gehen.
- **Namen von Notenbuch-Klassen nicht im Klassen-Tresor:** Sie stehen schon in der Namensliste; doppelt gespeichert könnten sie sich widersprechen.

## 2026-11-14 – Seitenübersicht: Umsetzung (Etappe 4)
- **Umsortieren nicht im Rückgängig-Verlauf:** Der Verlauf gehört je zu einer Seite; eine Reihenfolge der ganzen Tafel passt dort nicht hinein (wie schon „Seite nach vorne/hinten schieben“). Stattdessen „Reihenfolge zurücksetzen“, solange die Übersicht offen ist. Verworfen: eigener Verlauf für die Tafel (großer Umbau für einen seltenen Fall).
- **Finger und Stift: erst halten, dann ziehen.** Sonst ließe sich die Liste mit dem Finger nicht rollen. Die Maus zieht sofort.
- **Zeiger erst beim Ziehen einfangen:** Ein Einfangen schon beim Aufsetzen schickt den Klick an die Kachel statt an den Knopf darin – Antippen öffnete dann keine Seite.
- **Vorschaubilder nach und nach zeichnen** (je Bildwechsel höchstens 10 ms), nicht gespeichert: Die Übersicht geht sofort auf, auch mit vielen Seiten.

## 2026-11-14 – Eigenes Bild und Vorlage je Klasse: Umsetzung (Etappe 3)
- **Bild-Hintergrund wie eine PDF-Seite:** Die Seite bekommt das Seitenverhältnis des Bildes und füllt das Format aus, statt das Bild mittig mit weißem Rand zu setzen. So gibt es keinen Unterschied zwischen Bild und Blatt, und Drehen, Entfernen, Export funktionieren wie bei PDF-Seiten. Verworfen: Bild mittig im 16:9-Blatt (weißer Rand, zweite Größe zu verwalten).
- **Kein Muster auf Bildseiten:** Muster unter einem Bild wären unsichtbar, darüber störend.
- **„Als Hintergrund“ als ein Befehl:** Der Befehl `hintergrund` nimmt das Bild-Element mit (`entfernt`), damit Zurücknehmen beides in einem Schritt herstellt.
- **Vorlage bei der Klasse, nicht in der Tafel:** Klasse Version 2 mit `vorlage` (Format, Muster). Sie gilt beim ersten Anlegen der Klassentafel und für neue Seiten; das Format einer bestehenden Tafel ändert sie nicht (das ginge nur mit Rückfrage, siehe Format nicht im Verlauf). Eigene Bilder gehören nicht dazu.
- **Neue Seiten mit Vorlage bekommen deren Muster**, auch wenn die gezeigte Seite ein anderes hat: Die Vorlage ist der ausdrückliche Wunsch für diese Klasse.

## 2026-11-14 – Muster: Umsetzung (Etappe 2)
- **Muster noch in Version 5:** Version 5 (Format) ist noch nicht veröffentlicht; das Muster kommt deshalb ohne eigene Versionsnummer dazu. Ältere Tafeln (bis Version 4) haben kein Muster.
- **Gezeichnet, nicht gespeichert:** Muster sind eine Angabe an der Seite (`art`, `abstand`, `farbe`) und werden bei jedem Zeichnen berechnet – scharf bei jedem Zoom, kein Speicher, Radierer und Auswahl erfassen sie nie. Linien einer Farbe und Breite in einem Pfad, damit Verschieben flüssig bleibt.
- **Feld deckend statt Glas:** Das Feld „Hintergrund“ ist groß und voller Text; als Glas schien die Seitenleiste durch.
- **„Muster beim Export weglassen“ wird nicht gespeichert:** ein seltener Wunsch für einen einzelnen Export; nach dem Neuladen gilt wieder „mit Muster“.

## 2026-11-14 – Seitenformat: Umsetzung (Etappe 1)
- **Format nicht im Verlauf:** Der Rückgängig-Verlauf gehört je zu einer Seite, das Format zur ganzen Tafel. Das Format lässt sich stattdessen jederzeit zurückstellen, ohne dass etwas verloren geht; „Inhalt einpassen“ ist je Seite ein Schritt im Verlauf.
- **Abschneiden statt verbieten:** Elemente dürfen über den Blattrand ragen (z. B. beim Verschieben); gezeigt und exportiert wird nur, was auf dem Blatt liegt. Das Gespeicherte bleibt vollständig.
- **Blatt auf das Canvas gezeichnet** (statt eines eigenen HTML-Elements): so passen Zoom, Verschieben und Abschneiden ohne zweite Rechnung zusammen. Schatten ohne `shadowBlur`, damit Verschieben am SMART Board flüssig bleibt.
- **16:9 = 1600 × 900 Tafel-Einheiten:** bei Zoom 1 etwa so groß wie ein Laptop-Bildschirm; Strichstärken und Schriftgrößen behalten ihr gewohntes Verhältnis.

## 2026-11-14 – Umfang „Seitenformat und Hintergründe“ (Antworten der Lehrkraft)
- **Feste Seiten wie in GoodNotes, 16:9 als Standard:** passt genau auf das SMART Board; A4 hoch/quer und „Unendlich“ bleiben wählbar. Bestehende Tafeln werden zu „Unendlich“, damit sich an ihnen nichts ändert.
- **Gewünscht:** Muster wählbar (liniert, kariert …), für diese Seite oder alle Seiten; eigenes Bild als Hintergrund; Vorlage je Klasse; Seitenübersicht. Export ohne Muster nehme ich mit („wie du willst“).
- **Verworfen:** Sportfelder als Hintergrund, Taktiktafel mit Spielerplättchen, Abdecken/Aufdecken (vorerst), farbige Hintergründe – das Blatt bleibt weiß.

## 2026-11-14 – Aussehen im Stil von Apple (Wunsch der Lehrkraft)
- **Schwebende Leisten neben dem Blatt, nicht darüber:** Die Leisten behalten ihren eigenen Platz; das Blatt wird nicht unter sie gezogen. Sonst lägen der Anfang einer Seite und PDF-Seiten (beide oben links) unter der linken Leiste.
- **Glas nur, wo es trägt:** Halbdurchsichtige Flächen mit Unschärfe für alle Leisten; Fenster (Uhr, Timer, Quizzo …) bleiben deckend, damit ihr Inhalt am Beamer gut lesbar ist. Im dunklen Modus ist das Glas fast deckend (92 %), sonst wirkt es über dem weißen Blatt grau.
- **Eine kräftige Hervorhebung:** nur das gewählte Werkzeug. Farbe (Ring) und Stärke (leichte Fläche) zurückhaltender – so sieht man auf einen Blick, womit man gerade schreibt.
- **Türkis statt Gelb im dunklen Modus**, wie inzwischen in `tokens.css` der Startseite.
- **Systemschrift statt `ui-rounded`/Nunito:** wirkt auf Apple-Geräten wie eine Apple-App und braucht weiterhin keine geladene Schrift.

## 2026-11-14 – PDF-Seiten drehen und entfernen (Wunsch der Lehrkraft)
- **Drehen in 90°-Schritten mit dem Geschriebenen:** Das gedrehte Bild wird nicht neu gerechnet. Der Hintergrund merkt sich nur `drehung`, gezeichnet wird gedreht um die Mitte. Die Elemente werden um die Seitenmitte gedreht und so verschoben, dass die Seite wieder bei (0, 0) beginnt. Viermal Drehen ergibt genau den Anfang, ohne Rundungsfehler im Bild. Verworfen: ein neues, gedrehtes Bild speichern, weil das bei jedem Drehen an Schärfe verliert und mehr Speicher braucht.
- **Datenmodell Version 4** statt stillem Umdeuten: `drehung` und `pdf` sind neue Angaben am Hintergrund. Version 3 wird unverändert übernommen. Eine mit Version 4 gespeicherte Tafel kann die frühere Fassung nicht mehr öffnen, deshalb auf jedem Gerät einmal neu laden.
- **Neuer Befehl `hintergrund`** (vorher/nachher plus geänderte Elemente) statt neuer Signaturen für alle Befehle: Die bestehenden Funktionen bleiben, wie sie sind. Neue Hüllen `ausfuehrenAuf`/`rueckgaengigAuf`/`wiederholenAuf` arbeiten auf Elementen und Hintergrund. So sind Drehen und Entfernen je ein Schritt, den Rückgängig zurücknimmt.
- **„Alle Seiten dieses PDFs“ über eine Kennung je Import** (`pdf`) statt über den Dateinamen oder aufeinanderfolgende Seiten: Seiten können verschoben oder dupliziert sein, gehören aber weiter zusammen. Ältere PDF-Seiten haben keine Kennung und werden nicht erraten.
- **Seitenlöschen bleibt ohne Rückgängig** wie bisher (Seiten liegen außerhalb des Verlaufs je Seite). Dafür gibt es eine Rückfrage mit drei Antworten.

## 2026-11-14 – Laserpointer und Einstellungen merken (L1, E1)
- **Laserpointer, überarbeitet nach Rückmeldung der Lehrkraft („sieht nicht cool aus“, Vorbild GoodNotes):** statt einer flachen roten Linie, die als Ganzes verblasst, jetzt ein Schweif wie bei einem echten Laserpointer: Jeder Punkt altert für sich (0,7 s voll, nach 1,5 s weg – entspricht der Spezifikation „etwa 1,5 Sekunden nach dem Zeichnen“), der Schweif wird zum Ende dünner und blasser, beim Stillhalten bleibt nur der Leuchtpunkt. Verworfen: die ganze Geste bis zum Abheben stehen lassen – wirkt wie ein roter Stift, nicht wie ein Laser. Gezeichnet in vier Schichten (weiter Schein, Schein, Rot, fast weißer Kern) und ein Leuchtpunkt mit Farbverlauf; bewusst ohne `shadowBlur`, der langsame Geräte wie das SMART Board bremst. Für wenige Pfade je Bild wird der Schweif in zehn Helligkeitsstufen zusammengefasst. Breiten in Bildschirm-Pixeln (unabhängig vom Zoom).
- **Spur nur auf der oberen Ebene** der Zeichenfläche (kein Element, kein Befehl): so steht sie nie im Verlauf, nie im Gespeicherten oder im PDF, und der Speicherstand ändert sich nicht. Das Verblassen läuft mit höchstens einem Bild je Bildwechsel, solange etwas zu sehen ist.
- **Platz und Taste:** zwölfter Knopf in der untersten Reihe neben „Bild“ (W1: zwölf Knöpfe in sechs Reihen); Taste Z („zeigen“), weil L schon die Linie ist. Strg + Z bleibt Rückgängig.
- **Einstellungen getrennt von den Farbplätzen** unter eigenem Schlüssel `werkzeugwahl` mit Schema `lehrraum/einstellungen` Version 1; die Prüfung ersetzt Unbekanntes einzeln durch die Voreinstellung, statt alles zu verwerfen. Gemerkt wird sofort bei jeder Änderung (eine kleine Schreibaktion), ohne den Speicherstand der Tafel zu berühren.
- **Laden zusammen mit der Tafel:** sonst könnten die gemerkten Einstellungen eine Wahl überschreiben, die schon vor dem Ende des Ladens getroffen wurde.
- **Start mit dem Stift** nach Radierer, Laserpointer oder Hand (Vorschlag der Spezifikation); Auswahl, Text und Formwerkzeuge bleiben erhalten. Gespeichert wird trotzdem das tatsächliche Werkzeug, damit Art und Größe des Radierers erhalten bleiben.

## 2026-11-14 – Stift, Teil 2: Begradigen durch Halten (S3)
- **Haltezeit 0,6 s, Zittern bis 8 Bildschirm-Pixel** zählt als Stillstehen (Vorschlag aus der Spezifikation; am SMART Board und iPad nachprüfen). Die Form erscheint noch vor dem Abheben. Bewegt sich der Stift danach weiter, gilt die Form nicht mehr und der Strich bleibt freihändig – so wird beim Schreiben mit Denkpause nichts begradigt.
- **Erkennung ohne Lernverfahren, nur Geometrie** (keine KI-Aufrufe): erst die Linie (alle Punkte höchstens 7 % der Länge von der Strecke, kein Hin und Her). Sonst muss der Strich fast geschlossen sein (Lücke höchstens 20 % des Wegs); dann werden Rechteck (kleinstes umschließendes, auch schräg), Ellipse (im selben Rahmen) und Dreieck (größtes Dreieck in der konvexen Hülle) verglichen und die Form mit dem kleinsten mittleren Abstand genommen, wenn dieser höchstens 6 % der Größe beträgt. Fünfecke und ähnlich runde Vielecke werden dadurch zum Kreis; Herz, Stern, „8“ und offene Bögen bleiben Striche.
- **Einrasten:** bis 5° Abweichung werden Linien waagerecht/senkrecht und Rechtecke, Ellipsen und Dreiecke gerade gestellt; darüber bleiben sie schräg (Spezifikation: „Schräg gezeichnete Rechtecke bleiben schräg“). Fast runde Ellipsen (Achsen höchstens 10 % verschieden) werden zum Kreis, Dreiecke mit fast mittiger oder fast rechtwinkliger Spitze genau so.
- **Zwei Schritte im Verlauf mit vorhandenen Befehlen:** „hinzufügen“ (der freihändige Strich), dann „ersetzen“ (die Form mit derselben Kennung). Rückgängig bringt so zuerst den Strich zurück (Spezifikation). Kein neuer Befehl, kein neues Datenmodell – das Dreieck mit `spitze` gab es schon seit Version 3.
- **Textmarker** wird nur zur geraden Linie (ein Strich mit zwei Punkten) und bleibt Textmarker.
- **Stärke der Form = eingestellte Stärke** wie beim Formwerkzeug; der freihändige Stiftstrich wirkt etwas breiter. Bewusst nicht angeglichen, damit Formen aus Werkzeug und Begradigen gleich aussehen; nach der Prüfung am Gerät ggf. nachjustieren.

## 2026-11-14 – Stift, Teil 1: mehr Farben, eigene Farbplätze, Stärke-Regler (S1, S2, W1)
- **Aufteilung:** Teil 1 baut S1, S2 und den Knopf „Mehr“ (W1). Das Begradigen durch Halten (S3, Formerkennung) folgt als Teil 2. Den Laserpointer (zweites neues Werkzeug aus W1) bringt Etappe 5.
- **Ein Feld „Mehr“ für Farben und Stärke**, als siebter Knopf in der Farbgruppe; es öffnet sich wie das Radierer-Feld rechts neben der Leiste und schließt sich beim Antippen außerhalb, mit Escape und beim Werkzeugwechsel. Liegt Farbe oder Stärke außerhalb der Leiste, ist „Mehr“ gedrückt und zeigt einen Punkt in Farbe und Stärke (S1, S2: „erkennbar“, „als Punkt“).
- **Palette mit 18 Farben**, die sechs der Leiste zuerst, dazu u. a. Gelb, Hellgrün, Rosa, Hellblau (Textmarker) und Weiß (für Bilder und PDF-Seiten).
- **Eigene Farbplätze nur aus dem Farbwähler des Geräts** (Palettenfarben brauchen keinen Platz), neueste vorne, höchstens sechs, gespeichert in IndexedDB (Lager `einstellungen`, Schlüssel `farbplaetze`, Schema `lehrraum/farbplaetze` Version 1, beim Laden geprüft). Verworfen: `localStorage` – die Tafel speichert alles Übrige ebenfalls in IndexedDB.
- **Farbwähler und Regler wirken erst beim Loslassen** (Ereignis „change“ des Browsers), sonst entstünde bei jeder Bewegung ein Schritt im Verlauf, wenn etwas ausgewählt ist. Der Regler zeigt den Wert schon beim Ziehen.
- **Leiste bei 700 px sichtbarer Höhe:** Mit dem Knopf „Mehr“ ragte sie 27 px über den Rand. Unter 47rem Höhe werden Abstände und Farbknöpfe etwas dichter (Farbknöpfe 32 statt 36 px hoch); dann passt sie bei 1024 × 700 genau. Am echten iPad nachsehen (Spezifikation 7.2).

## 2026-11-13 – Radierer, Teil 1: Schwamm, Teilstücke, Größen (R1–R3)
- **Aufteilung:** Teil 1 baut R1–R3. R4 (Radieren mit Faust oder Handrücken) folgt als Teil 2 erst nach der Messung am SMART Board – ob und wie die Faust beim Browser ankommt und wie sie sich vom Handballen am iPad unterscheiden lässt, ist noch offen (Spezifikation 7.1).
- **Schnitt genau am Rand des Schwamms:** Jede Teilstrecke eines Strichs wird gegen die Bahn des Schwamms seit der letzten Meldung (Kreis, entlang einer Strecke gezogen) geprüft; der Abstand ändert sich entlang einer Strecke konvex, darum lässt sich der überwischte Teil genau eingrenzen und dort ein Schnittpunkt einsetzen (Druck dazwischen gemittelt). So bleiben die Reste an ihrem Platz, auch bei Strichen mit wenigen Punkten und schneller Bewegung. Verworfen: nur Punkte wegnehmen (Lücken je nach Punktabstand, lange gerade Stücke würden ganz verschwinden) und alle Striche vorher fein unterteilen (macht gespeicherte Tafeln größer).
- **Berührt heißt: der Kreis berührt den sichtbaren Strich** (Radius + halbe Strichbreite) – wie beim Element-Radierer. Beim breiten Textmarker wird dadurch auch eine etwas breitere Lücke gewischt.
- **Neuer Befehl `zerlegen`** (je Strich: Stelle, Original, Teile) statt Entfernen + Hinzufügen: die Teile liegen an der Stelle des Originals in der Reihenfolge (wichtig für Textmarker über Text), ein Wischzug ist ein Schritt im Verlauf, Zurücknehmen setzt das Original wieder an seine Stelle. Kein neues Datenmodell nötig: Teile sind gewöhnliche Striche mit neuen Kennungen (Gruppe bleibt).
- **Art und Größe im Aufklappfeld am Radierer** (zweites Antippen, wie in W1 vorgesehen; kleines Dreieck am Knopf als Hinweis). Das Feld steht rechts neben der Leiste und schließt sich beim Antippen außerhalb, mit Escape und beim Werkzeugwechsel; das Antippen der Tafel radiert dabei gleich. Der Knopf zeigt Schwamm oder Radierer. Größen 8, 18 und 40 px Radius (Bildschirm).
- **Kreis auch beim Schweben** von Maus oder Stift, nicht nur beim Radieren – so sieht man die Größe vor dem Aufsetzen.
- Art und Größe werden erst mit E1 (Etappe 5) über das Neuladen hinweg gemerkt; bis dahin startet der Radierer als Schwamm, mittel.

## 2026-11-13 – Auswahl, Teil 3: Kopieren, Gruppieren, Reihenfolge, Auswahlleiste
- **Die Kopie liegt in IndexedDB** (Lager `einstellungen`, Schlüssel `ablage`, eigenes Schema `lehrraum/ablage` Version 1, Elemente wie im Tafel-Datenmodell, beim Laden geprüft). So gilt sie für alle Tafeln, übersteht das Neuladen und bleibt auf dem Gerät. Verworfen: die Zwischenablage des Systems – dort lassen sich keine eigenen Daten zuverlässig ablegen, und Kopieren nach außen ist nicht vorgesehen.
- **Hinweistext in der Zwischenablage des Systems beim Kopieren:** Sonst läge dort noch ein früher kopiertes Bild, und Strg + V (das zuerst nach Dateien von außen schaut) würde dieses einfügen. Was danach in einem anderen Programm kopiert wird, ersetzt den Hinweis und wird wie bisher eingefügt. Strg + C/X/V werden nicht verhindert, damit der Browser seine Ereignisse schickt; kommt keines (manche Geräte, Bildschirmtastaturen), geschieht es nach 150 ms trotzdem – nie doppelt.
- **Gruppe als Kennung am Element** (`gruppe`, schon in Version 3), keine eigene Gruppen-Liste: Speichern, Kopieren, PDF und Radierer brauchen dafür nichts Neues. Gruppen in Gruppen gibt es nicht (Spezifikation). Kopien bekommen eigene, neue Gruppen-Kennungen.
- **Reihenfolge als eigener Befehl `ordnen`** (Liste der Kennungen vorher/nachher) statt Entfernen + Hinzufügen: ein Schritt im Verlauf, und Elemente, die zwischendurch hinzukommen, bleiben, wo sie sind.
- **Auswahlleiste** unter der Auswahl (unter den Griffen), sonst über dem Drehgriff, immer in der Fläche; während des Ziehens ausgeblendet, damit sie nicht an der alten Stelle im Weg steht. „Ausschneiden“ ist zusätzlich zur Spezifikation in der Leiste, weil es sonst nur über die Tastatur ginge.
- **Aufräumen der Bilddateien bricht ab, wenn die Tafel schon geschlossen ist** (z. B. schneller Wechsel zwischen Klassentafeln); beim nächsten Öffnen wird aufgeräumt.

## 2026-11-13 – Auswahl, Teil 2: Drehen und Datenmodell Version 3
- **Winkel in Grad, im Uhrzeigersinn, auf −180 bis 180 gebracht**; 0 wird nicht gespeichert. Grad statt Bogenmaß, weil sich Einrasten und Prüfen so lesbar schreiben lassen und die gespeicherten Werte verständlich bleiben.
- **Wer dreht wie:** Striche, Linien und Pfeile drehen ihre Punkte (kein eigener Winkel – sie sind schon frei geformt). Text und Bild drehen um ihre linke obere Ecke, Rechteck, Ellipse und Dreieck um ihre Mitte. Beim Drehen einer Auswahl wandert der jeweilige Drehpunkt um die Mitte der Auswahl und der Winkel kommt hinzu – das Ergebnis ist für jeden Drehpunkt dasselbe. Linke obere Ecke bei Text, damit das gerade Eingabefeld beim Ändern dort beginnt, wo der Text anfängt, und die geschätzte Textbreite den Drehpunkt nicht verschiebt.
- **Der Auswahlrahmen bleibt achsparallel** und umschließt das Gedrehte. Verworfen: ein mitgedrehter Rahmen für einzelne Elemente – mehr Aufwand bei den Griffen, für den Unterricht kein erkennbarer Gewinn.
- **Gedrehte Rechtecke, Ellipsen, Texte und Bilder nur mit Eckgriffen:** In einer Richtung gestreckt würde ein gedrehtes Rechteck zum Parallelogramm, das sich im Modell nicht abbilden lässt.
- **Drehgriff 48 px über den oberen Griffen** (bei kleinen Auswahlen über den nach außen gerückten Ecken), damit sich die 44-px-Trefferflächen nicht überlappen. Er bleibt oben, auch wenn die Auswahl am oberen Rand liegt (dann erst die Ansicht verschieben).
- **Einrasten am Gesamtwinkel** eines einzelnen Elements (±5° um Vielfache von 45°), bei mehreren am Drehwinkel. So wird ein schräg stehendes Bild mit einem Zug wieder gerade.
- **Version 3 auf einmal:** `drehung`, `gruppe` und die Formart `dreieck` kommen gemeinsam, auch wenn Gruppen erst in Teil 3 und Dreiecke erst mit dem Begradigen (Etappe 4) benutzt werden – so gibt es nur einen Formatwechsel. Das Dreieck wird als Rahmen mit Grundseite unten, Lage der Spitze (`spitze`, 0–1) und Drehung gespeichert: Damit lässt sich jedes Dreieck darstellen (längste Seite als Grundseite), und Strecken, Drehen und Treffer funktionieren wie bei Rechteck und Ellipse.
- **Folge für das Veröffentlichen:** Die bisher veröffentlichte Fassung lehnt Version 3 ab. Ein Gerät, das noch die alte Fassung geladen hat, fände eine schon als Version 3 gespeicherte Tafel nicht und legte eine neue an (die alte bliebe im Speicher erhalten). Deshalb nach dem Veröffentlichen die Seite auf jedem Gerät einmal neu laden.

## 2026-11-13 – Auswahl, erster Teil (Spezifikation A1–A3, H1)
- **Etappe 2 in drei Teilen** (Lehrkraft: „Etappe 2 starten“, vor dem Test am SMART Board): 1. Rahmen, mehrere Elemente, Größe ändern, Hand-Werkzeug; 2. Drehen mit Datenmodell Version 3; 3. Kopieren/Einfügen, Gruppieren, Reihenfolge, Auswahlleiste. Grund: Teil 1 braucht keine Änderung am gespeicherten Format und lässt sich für sich prüfen; Version 3 kommt in einem Schritt mit allen neuen Feldern statt in zwei Versionen.
- **„Berührt“ heißt: die sichtbare Linie liegt im Rahmen** (Strich mit halber Breite, Formen als Strecken, die Ellipse als 32-Eck), bei Text und Bild genügt der umschließende Rahmen. Ein Rahmen im leeren Inneren eines großen Rechtecks wählt es nicht – sonst ließe sich darin Geschriebenes nicht für sich auswählen. Verworfen: Treffer über den umschließenden Rahmen (wählt bei schrägen Strichen zu viel).
- **Griffe:** gezeichnet 16 px, greifbar 44 × 44 px (Quadrat um den Griff, bei Überlappung der nächste). Seitengriffe nur, wenn die Auswahl auf dem Bildschirm mindestens 88 px breit und hoch ist; sonst rücken die Eckgriffe auf 44 px Abstand nach außen. Griffe gehen vor allem anderen; mit Umschalt werden sie übergangen (dann gilt Hinzunehmen/Herausnehmen).
- **Am Eckgriff zählt der Zug entlang der Diagonale**, damit das Verhältnis bleibt und die Auswahl dem Zeiger ruhig folgt. Strichstärke wächst mit (bis 200), Schriftgröße bleibt in den Grenzen der Prüfung (6–400). Mindestgröße: keine Richtung kleiner als 8 Einheiten, was schon kleiner ist, wird nicht noch kleiner.
- **Ziehen im Auswahlrahmen verschiebt die Auswahl**, auch über nicht ausgewählten Elementen darin; ein bloßes Antippen eines solchen Elements wählt dann nur dieses. Antippen einer freien Stelle im Rahmen lässt die Auswahl stehen (zwischen Buchstaben soll sie nicht verloren gehen).
- **Leertaste** verschiebt am Laptop die Ansicht und wird dafür abgefangen; Knöpfe lösen sich dann nicht mehr mit der Leertaste aus (Eingabetaste geht). Verworfen: nur auf der Zeichenfläche hören – dort hat die Tastatur nie den Fokus.
- **Finger nach einem Stift** verschieben weiter nur die Ansicht, auch auf Griffen (Handballen-Schutz unverändert). Ob das am iPad stört, zeigt die Prüfung am Gerät.

## 2026-11-13 – Erste Messung am SMART Board, Prüfansicht überarbeitet
- **Befund:** Am SMART Board MX (Windows, Firefox 140, 4K bei Faktor 3) braucht die Tafel 0,4–0,6 ms je Bild bei 60 Bildern je Sekunde – sie ist nicht der Engpass. Alle gemessenen Striche kamen als „Finger“ an; Stiftschrift ließ sich nur mit der Faust löschen, nicht mit dem Radierer der Tafel. Vermutung: SMART Ink fängt Stift und Faust ab und zeichnet in eine eigene Schicht über dem Browser. Wird am Gerät geprüft, bevor daraus Folgen gezogen werden.
- **Keine weiteren Eingriffe ins Zeichnen** (Auflösung begrenzen, Vorhersage, langen Strich teilweise berechnen), solange die Werte das nicht verlangen.
- **Schalter „Schärfe voll/halb“ entfernt:** Er brachte am Board keinen Unterschied in der Rechenzeit, und die Lehrkraft sah damit dickere Striche, die sich hier nicht nachstellen ließen. Ein Prüfwerkzeug, das selbst Fragen aufwirft, hilft nicht.
- **Lücke zählt nur bei Bewegung** (mindestens 6 px zwischen zwei Meldungen): Ein stillstehender Finger meldet nichts; das wurde bisher als rote „längste Pause“ angezeigt, obwohl nichts hakte.
- **Zähler je Eingabeart und Verlauf der letzten acht Striche mit Nummer:** Die Lehrkraft konnte die Fotos den Handlungen nicht mehr zuordnen. Jetzt zeigt ein Foto nach dem ganzen Durchgang alles – und „Stift 0“ zeigt sofort, dass ein Stift die Seite nicht erreicht.
- **Prüfansicht zweispaltig**, damit sie bei 720 px Höhe ohne Rollen passt (rollen geht nicht, weil sie Berührungen an die Tafel durchlässt).

## 2026-11-12 – Schreiben am SMART Board, erster Teil (Spezifikation P1, P2)
- **Gezeichnet wird höchstens einmal je Bildwechsel** (`requestAnimationFrame`): Stiftmeldungen sammeln nur Punkte, das Zeichnen folgt gebündelt. Beim Aufsetzen und Abheben wird sofort gezeichnet. Grund: Bisher wurde bei jeder Meldung der ganze Strich neu berechnet und die Ebene neu gezeichnet; ein langsames Gerät kommt damit nicht hinterher.
- **Auch die Ansicht wird gebündelt weitergemeldet** (Verschieben mit Finger, Auswahl-Werkzeug, Mausrad): Jede Änderung der Ansicht zeichnet alle Elemente neu, das soll nicht öfter als einmal je Bild geschehen. Beim Loslassen gilt sofort der letzte Stand.
- **Die untere Ebene wird ergänzt, wenn nur etwas hinzukommt.** Erkannt wird das daran, dass die bisherigen Elemente unverändert vorne in der Liste stehen und sich sonst nichts geändert hat (Ansicht, Größe, Verstecktes, Bilder). Der beim Abheben schon eingezeichnete Strich wird nicht doppelt gezeichnet; nach jedem vollständigen Neuzeichnen gilt dieser Merker nicht mehr (sonst fehlte der Strich nach Rückgängig + Wiederholen).
- **Prüfansicht als eigene Adresse `#/pruefen`** auf der freien Tafel statt als Knopf in der Leiste: Sie wird selten gebraucht und soll im Unterricht nicht im Weg sein. Sie misst über eigene Zuhörer am Fenster und greift nicht in die Eingabe ein. Die Zeichenfläche meldet ihre Rechenzeiten nur, solange die Prüfansicht offen ist (`tafel/messung.ts`).
- **Messwerte nur auf dem Bildschirm**, kein Speichern, kein Senden, kein Kopier-Knopf – die Lehrkraft fotografiert sie. So bleibt es bei „keine Trackingdienste“.
- **Schalter „Schärfe voll/halb“ nur in der Prüfansicht:** ein Versuch am Gerät, ob die Auflösung der Zeichenfläche (4K) bremst. Erst wenn das Messwerte zeigen, wird die Auflösung im Normalbetrieb begrenzt. (Am 13.11.2026 wieder entfernt, siehe oben.)
- Zurückgestellt, bis Messwerte vom SMART Board vorliegen: langen Strich nur am Ende neu berechnen (Gefahr sichtbarer Nahtstellen), Vorhersage der Stiftposition, Zeichenebene ohne Abgleich mit dem Bildaufbau (`desynchronized`, kann flackern).

## 2026-11-12 – Spezifikation Zeichenwerkzeuge und Auswahl freigegeben
Einzelheiten und Abnahmekriterien in `docs/SPEC-zeichenwerkzeuge-und-auswahl.md`. Entschieden von der Lehrkraft:
- **Zuerst das Schreiben am SMART Board**, dann Auswahl, Radierer, Stift, Laserpointer und Einstellungen. Grund: Die Verzögerung dort stört den täglichen Gebrauch am meisten.
- **Mehrfachauswahl per Rahmen** mit dem Auswahl-Werkzeug; ausgewählt wird, was der Rahmen berührt. Ziehen auf freier Fläche verschiebt die Ansicht dann nicht mehr – dafür ein eigenes **Hand-Werkzeug**. Verworfen: Lasso.
- **Größe ändern:** Eckgriffe proportional, Seitengriffe frei; Bilder und Text immer proportional; die Strichstärke wächst am Eckgriff mit. **Drehen** über einen Drehgriff.
- **Griffe an der Auswahl: mindestens 44 px Trefferfläche** (neue Regel neben den 56 px für Knöpfe, auch in `CLAUDE.md`).
- **Kopieren und Einfügen auch zwischen Tafeln**, die Kopie bleibt auf dem Gerät. Nicht nach außen in andere Programme.
- **Zwei Radierer:** Schwamm (Teilstücke von Handschrift, lässt Text, Formen und Bilder stehen) und Element-Radierer (wie bisher), Größe wählbar.
- **Am SMART Board schreibt der Stift immer und die Faust radiert immer**; am iPad löscht der Handballen nie. Wie die Tafel beides unterscheidet, wird am Gerät geklärt; notfalls ein Schalter je Gerät.
- **Farben:** sechs in der Leiste, dazu „Mehr“ mit größerer Palette, Farbwähler und eigenen Plätzen. **Stärken:** drei Knöpfe plus Regler.
- **Begradigen durch Halten** zu Linie, Rechteck, Kreis/Ellipse und Dreieck.
- Außerdem: Gruppieren, Reihenfolge, Laserpointer, Einstellungen merken.
- Nicht gewünscht: eigene Farbe und Stärke je Werkzeug, Radieren über Stifttaste, automatischer Wechsel zur Auswahl nach einer Form.

## 2026-11-12 – Meine Klassen und eine Tafel je Klasse (Etappe 4.1)
- **Klassen sind ein eigenes Datenmodell** (`lehrraum/klasse`, Version 1) im IndexedDB-Lager `klassen` (Datenbank-Version 3): Bezeichnung, Fach, Jahrgang, archiviert, `tafelId`. Nur auf dem Gerät. Schülernamen kommen später in dasselbe Modell (neue Version).
- **Die Klasse zeigt auf ihre Tafel** (`tafelId`), nicht umgekehrt – eine Tafel bleibt ein eigenständiges Dokument. Angelegt wird sie erst beim ersten Öffnen.
- **Adresse `#/tafel?klasse=<Kennung>`:** So kann die Startseite direkt in die Tafel einer Klasse verlinken. In die Adresse gelangt nur die zufällige Kennung, kein Name.
- **Die freie Tafel wird festgehalten** (`freie-tafel` in den Einstellungen). Ohne Festlegung gilt die zuletzt benutzte Tafel, sofern sie keiner Klasse gehört – so bleibt erhalten, was vor den Klassen gezeichnet wurde. Vor dem Anlegen einer Klassentafel wird die freie Tafel festgehalten.
- **Gleichzeitiges Öffnen derselben Klasse teilt sich ein Ergebnis** (`oeffneKlassenTafel`). Beim Ausprobieren waren sonst zwei Tafeln für eine Klasse entstanden (doppelt ausgeführte Ladeschritte).
- **Aufräumen der Bilddateien berücksichtigt alle Tafeln**, nicht mehr nur die geöffnete – sonst hätte das Öffnen einer Tafel die Bilder der anderen gelöscht.
- **Löschen einer Klasse löscht ihre Tafel** (mit Rückfrage); Archivieren behält sie. Kopieren übernimmt nur die Angaben, nicht die Tafel (gedacht fürs neue Schuljahr).
- **Die Startseite liest die Klassen mit** (`gemeinsam/klassen.js` dort): gleiche Adresse, gleiche Datenbank, nur lesend, und sie schließt die Verbindung sofort wieder. Ändert sich das Format der Klassen, muss das Skript der Startseite mitgeändert werden.

## 2026-11-11 – Bilder und PDF (Rest von 2b, Etappe 2c)
- **Bilddaten getrennt vom Tafelbild:** IndexedDB-Lager `dateien` (Datenbank-Version 2), das Tafelbild speichert nur `dateiId`. So bleibt das automatische Speichern klein und schnell, auch mit vielen Bildern.
- **Aufräumen nur beim Öffnen der Tafel:** Dann gibt es keinen Rückgängig-Verlauf, der ein gelöschtes Bild zurückholen könnte.
- **PDF-Seiten werden als Bild (JPEG, doppelte Auflösung) zum Seitenhintergrund** (`Seite.hintergrund`). Der Hintergrund ist kein Element: nicht auswählbar, nicht radierbar, „Seite leeren“ lässt ihn stehen. Verworfen: das PDF bei jedem Zeichnen neu rendern (langsam, PDF.js müsste immer geladen sein).
- **Export als Bild je Seite** (JPEG in pdf-lib) statt als Vektoren: ein Zeichenweg für Tafel und Export (`zeichnen.ts`), dafür nicht durchsuchbar und größer. Reicht für Goodnotes und zum Ausdrucken.
- **PDF.js und pdf-lib werden erst bei Bedarf geladen** (eigene Dateien im Paket, zusammen rund 2 MB) – die Tafel startet ohne sie. Beide stammen aus dem eigenen Paket, nichts von fremden Servern.
- **Seitengröße beim Export:** PDF-Seiten behalten ihre Größe; Seiten ohne Hintergrund sind mindestens A4 quer ab der Ecke (0, 0) und wachsen mit dem Gezeichneten. Solange es kein sichtbares Seitenformat gibt, geht so nichts verloren.
- **Goodnotes über das Teilen-Menü** (`navigator.share` mit Datei) – die dokumentierte Betriebssystemfunktion. Der Knopf erscheint nur, wo das Gerät Dateien teilen kann; sonst bleibt „Als PDF speichern“.
- **Große Bilder werden auf 2400 px verkleinert**, SVG wird beim Einfügen in ein Pixelbild umgewandelt (kein fremder Code im Speicher).
- **Bild- und PDF-Verarbeitung stecken in `tafel/bilder.ts` und `tafel/pdf.ts`**; Tests ersetzen beide Module, weil die Testumgebung weder Bilder entschlüsseln noch PDFs zeichnen kann. Der echte Weg wurde von Hand im Browser geprüft.

## 2026-11-11 – Text, Formen, Auswahl und Seiten (Etappe 2b)
- **Datenmodell Version 2:** Ein Tafelbild hat Seiten (`seiten`, `seiteNr`), jede mit eigenen Elementen. `pruefeTafel` versteht Version 1 und wandelt sie in eine Seite um; die alte Fassung wird erst beim nächsten Speichern überschrieben. Elemente sind `strich`, `text`, `form`.
- **Neuer Befehl `ersetzen`** (vorher/nachher mit gleicher Kennung) für Verschieben, Umfärben, Größe und Textänderung – ein Schritt im Verlauf, Reihenfolge der Elemente bleibt.
- **Verlauf je Seite**, nicht je Tafel: „Rückgängig“ wirkt immer auf das, was man sieht. Seitenoperationen (anlegen, löschen, schieben) stehen nicht im Verlauf; Löschen einer beschriebenen Seite fragt nach.
- **Text wird in einem Eingabefeld über der Fläche geschrieben** und erst beim Verlassen als Element auf die Tafel gelegt. So funktionieren Bildschirmtastatur, Korrektur und Markieren wie gewohnt. Gezeichnet wird der Text auf dem Canvas in derselben Schrift.
- **Textgröße wird ohne Browser geschätzt** (0,55 × Schriftgröße je Zeichen), damit Auswahl und Radierer in `kern/` testbar bleiben. Ungenau bei ungewöhnlichen Buchstabenbreiten – bewusst in Kauf genommen.
- **Rechteck und Ellipse zählen nur am Rand als getroffen:** Man soll hineinschreiben und innen radieren können, ohne die Form zu erwischen.
- **Strichstärke und Schriftgröße teilen sich die drei Knöpfe** (fein/mittel/breit = 24/36/56) – keine vierte Knopfgruppe in der Leiste.
- **Farbe und Stärke wirken auf die Auswahl**, wenn etwas ausgewählt ist; sonst gelten sie für Neues.
- **Linke Leiste zweispaltig**, weil neun Werkzeuge einspaltig auf einem iPad im Querformat nicht ohne Rollen passen (Vorgabe: Leisten dauerhaft sichtbar).
- **Der Handballen-Schutz gilt für die ganze Sitzung** (Merker außerhalb der Komponente), nicht nur bis zum nächsten Seitenwechsel.
- Zurückgestellt: Bilder (brauchen Dateispeicher), Mehrfachauswahl per Rahmen, Skalieren, Miniaturen der Seiten.

## 2026-11-11 – Quizzo, Klassenfunk und Lernangebote in der Tafel (Etappe 5a)
- **Einbetten statt nachbauen:** Lehrraum startet Spiel bzw. Sitzung über die vorhandenen Funktionen (`spiel_erstellen`, `kf_sitzung_starten`) und zeigt dann die unveränderte Beamer-Ansicht der jeweiligen Anwendung in einem iframe. Quizzo und Klassenfunk bleiben unberührt und testen sich weiter selbst.
- **Gleiche Datenbank, gleiches Konto:** `@supabase/supabase-js` mit dem publishable-Schlüssel wie Quizzo. Die Anmeldung liegt im `localStorage` derselben Adresse und gilt damit für alle drei Anwendungen. Deshalb kein „Abmelden“ in Lehrraum.
- **Der ganze Serverzugriff steht in `src/speicher/server.ts`**; Tests ersetzen dieses Modul und sprechen nie mit dem echten Server. Lehrraum liest nur Titel eigener Quizze/Präsentationen – keine Schülerdaten.
- **Das laufende Spiel wird im Fenster gemerkt** (`ziel`), damit ein Neuladen der Tafel das Spiel nicht verliert. In eine Adresse gelangen nur Kennungen aus Buchstaben, Ziffern und Bindestrich (`istZiel`).
- **Beenden mit Rückfrage**, weil dabei die Spieldaten gelöscht werden.
- **Lernangebote aus `lernen/angebote.js` der Startseite** (als Skript der eigenen Plattform geladen) statt aus der Tabelle `lernangebote`: Nur die Datei enthält alle Angebote; die Tabelle enthält nur geänderte Einträge. Verworfen: Liste in Lehrraum kopieren (würde bei jedem neuen Angebot veralten).
- **`.env.development` ist eingecheckt** (nur öffentlicher Schlüssel), damit die Vorschau ohne Handarbeit läuft. Im Testmodus wird keine Verbindung eingerichtet.
- **QR-Code** mit der Bibliothek `qrcode` (MIT) als eingebettetes SVG-Bild.

## 2026-11-11 – Fenster über der Tafel (Etappe 3a)
- **Fenster sind eine eigene Ebene über der Zeichenfläche** und gehören nicht zu den Tafelelementen: Sie werden nicht mitgezoomt, nicht radiert und stehen nicht im Rückgängig-Verlauf. Gespeichert werden sie aber mit der Tafel (`fenster` im Tafelbild), damit die Aufstellung beim nächsten Öffnen wieder da ist.
- **Die Ebene fängt keine Eingaben ab** (`pointer-events: none`), nur die Fenster selbst – so bleibt die Tafel daneben beschreibbar.
- **Uhr, Timer, Stoppuhr, Würfel je einmal** (der Leistenknopf schaltet ein/aus), **Notizen beliebig oft** (höchstens 12 Fenster).
- **Eingeklappte Fenster bleiben eingebaut**, nur versteckt – ein laufender Timer läuft weiter.
- **Timer als eigene Komponente** statt das Werkzeug der Startseite per iframe einzubetten: Ein kleines Fenster braucht eine andere Aufteilung als die Beamer-Seite, und so bleibt die Tafel ohne zweite Seite ladbar. Der Timer der Startseite bleibt unverändert bestehen.
- **Laufende Zeiten werden nicht gespeichert:** Ein Timer, der nach dem Neuladen „irgendwo“ weiterläuft, wäre verwirrender als einer, der neu gestellt wird.
- **Würfel mit `crypto.getRandomValues` und Verwerfen schiefer Werte** – jede Augenzahl gleich wahrscheinlich.

## 2026-11-11 – Zeichenfläche (Etappe 2a)
- **Eigene Zeichenfläche auf Canvas**, Striche mit `perfect-freehand` (MIT). Zwei Ebenen: unten alle fertigen Striche, oben nur der entstehende Strich – so muss beim Schreiben nicht alles neu gezeichnet werden.
- **Pointer Events für Maus, Finger und Stift.** Druck nur vom Stift (`pointerType: 'pen'`); bei Maus/Finger schätzt die Bibliothek ihn aus dem Tempo. Zwischenpunkte über `getCoalescedEvents`.
- **Handballen-Schutz:** Sobald einmal ein Stift benutzt wurde, verschieben Finger nur noch. Verworfen: Finger immer zeichnen lassen (Handballen malt mit) oder nie (dann wäre die Tafel am Smartboard ohne Stift unbenutzbar).
- **Radierer löscht ganze Striche.** Einfach, schnell, sauber rückgängig zu machen. Teilweises Radieren würde Striche zerschneiden; bei Bedarf später.
- **Textmarker als gleichmäßig breite, durchscheinende Linie** statt als Umriss – sonst entstehen dunkle Stellen, wo sich der Umriss überlappt.
- **Eine Kamera für alles:** Koordinaten der Striche sind Tafel-Einheiten, die Ansicht (Verschieben, Zoom 20–500 %) ist getrennt. Damit sind Seiten- und Whiteboardmodus später dieselben Daten.
- **Rückgängig über Befehle** (hinzufügen/entfernen mit Stelle), nicht über Kopien des ganzen Bildes; der Verlauf wird nicht gespeichert.
- **Speicher:** IndexedDB `lehrraum` (`tafeln`, `einstellungen`), Speichern 0,7 s nach der letzten Änderung und beim Wegschalten. `localStorage` wäre für Tafelbilder zu klein.
- **Noch keine Anmeldung und kein Supabase:** Die Tafel braucht beides nicht; es kommt mit dem ersten Baustein, der Serverdaten liest (Quiz starten, Phase 5a).

## Schülerseiten per QR-Code (20.11.2026)
- **Der Sitzungsschlüssel steht im `#`-Teil der Adresse im QR-Code** und geht nie an einen Server. Namensliste und Schülerseiten werden damit auf dem Gerät verschlüsselt (AES-256-GCM, gleiche Hilfen wie `tresor.ts`); der Server sieht nur zufällige Platzkennungen und verschlüsselte Daten.
- **Die Platzkennung steckt auch im verschlüsselten Inhalt der Seite**, damit der Server keine Seite unter einem fremden Platz unterschieben kann; ein steigender `stand` verhindert, dass ein älterer Stand einen neueren ersetzt.
- **Schülerseiten und Vorlagen enthalten keine Bilder** (kein Speicherbereich nötig); größer als 2 Mio. Zeichen JSON wird abgewiesen.
- **Aufbewahrung 48 Stunden** nach Ende, Schüler sehen nur die eigene Seite, die Übersicht der Lehrkraft ruft alle paar Sekunden ab, die Vorlage ist je Freigabe wählbar.
- **Server (Migration 017, Etappe 2):** Schüler gehen nie an die Tabellen, nur über vier Funktionen (`lr_mitmachen_laden`, `lr_platz_belegen`, `lr_abgabe_laden`, `lr_abgabe_speichern`), die Code (128 Bit) und fürs Schreiben das Platzgeheimnis (nur der Hash liegt auf dem Server) und eine offene Zeit verlangen. Die Lehrkraft liest das Hash nicht (Spaltenrechte, daher bei `lr_abgaben` nie `select *`). Abgelaufene Sitzungen sind sofort unsichtbar; gelöscht wird alle 15 Minuten per pg_cron (wenn verfügbar) und bei jeder neuen Freigabe. Grenzen: 3 Stunden ab jetzt, 60 Plätze, 10 offene Freigaben je Lehrkraft, 3 Mio. Zeichen je Seite. Ein Anfragenlimit gegen Durchprobieren gibt es nicht; der Code ist dafür zu lang zum Raten.
- **Schülermodus der Tafel (Etappe 3):** Die Schülerseite nutzt `Tafel.tsx` mit der Eigenschaft `schueler` statt einer Nachbildung: eine Seite im Format A4 quer, ohne Klassen, Fenster, Lineal und Co., PDF, Bilder, Seitenleiste und Abgleich. Jede Änderung am Inhalt geht an `abgabe.ts` (verschlüsselt, gebündelt nach 1,5 s, Wiederholung nach Fehlern, steigender Stand). `istGast()` gilt auch für `#/mitmachen/…`, damit Schüler-Geräte in der Gast-Datenbank arbeiten (nichts von der Lehrkraft, nichts bleibt). Auf dem Gerät liegen nur Platz und Geheimnis (localStorage), damit Neuladen den Platz wiederfindet.
- **Abweichung von der SPEC:** Die Vorlage („Aufgabenblatt“) kommt als **Kopie** auf die Seite des Schülers und lässt sich dort ändern oder radieren, nicht als gesperrter Hintergrund (das Modell kennt nur Bilder als festen Hintergrund). Ein gesperrter Hintergrund ist eine spätere Erweiterung.
- **Freigabefenster der Lehrkraft (Etappe 4):** Eigenes Vollbild-Fenster über der Klassentafel, kein Fenster der Fensterebene (es verändert beim Übernehmen die Tafel; Fenster dürfen das nie). Der Sitzungsschlüssel steht nur im QR-Code; damit die Lehrkraft die Freigabe nach einem Neuladen wiederfindet, liegen Code und Schlüssel im localStorage dieses Geräts (`lehrraum-freigabe-<Klasse>`) und werden mit dem Löschen der Freigabe vergessen. Die Übersicht ruft alle 5 Sekunden ab und lädt nur Seiten mit höherem Stand nach. Übernommene Seiten hängt die Tafel wie ein PDF-Import an (nicht über den Rückgängig-Verlauf); beschriftet mit „Name, Datum“.
- **Rücknehmbares Übernehmen (21.11.2026):** Die Tafel führt für „Seiten übernehmen“ einen eigenen Schritt-Verlauf (Seiten vorher und nachher). Rückgängig und Wiederholen nehmen zuerst diese Schritte, danach die Schritte der Elemente. Jede andere Änderung an den Seiten leert diesen Verlauf (sonst ließen sich spätere Änderungen mit zurückholen oder gingen verloren).
- **Fotos der Schüler liegen in der Datenbank, nicht im Speicherbereich (21.11.2026):** Ein Löschen per SQL entfernt Dateien im Speicherbereich nicht zuverlässig; in der Tabelle `lr_bilder` löscht „on delete cascade“ sie sicher mit der Freigabe. Fotos sind unveränderlich je Kennung, Platz und Kennung sind in die Verschlüsselung eingebunden (zusätzliche Angabe bei AES-GCM). Schüler-Fotos sind immer JPEG.
- **Gäste (21.11.2026):** Gast-Plätze sind gewöhnliche Plätze mit zufälliger Kennung; „Gast“ steht nur in der verschlüsselten Namensliste. Namen tippen die Gäste nicht ein (keine zusätzlichen Personendaten); die Lehrkraft sieht „Gast 1“ und kann die Seite so beschriften lassen.
- **Aufgabenblatt mit Bildern (21.11.2026):** Eigene Tabelle `lr_vorlagebilder` (an der Sitzung, löscht mit ihr), nicht `lr_bilder`: Die Bilder gehören der Freigabe, nicht einem Platz. Die Lehrkraft schreibt über eine Funktion (nur eigene Freigaben), Schüler lesen einzeln mit dem Sitzungscode; der Schlüssel steht nur im QR-Code. Alles wird vor dem Anlegen der Freigabe verschlüsselt, damit Zu-Großes früh scheitert. Bildart (PNG/JPEG) wird an den ersten Bytes erkannt, weil die Verschlüsselung nur Bytes kennt.

## 2026-11-22 – QR-Code-Fenster aus der Tafel entfernt
- **Das Fenster „QR-Code“ (frei wählbare Adresse) ist raus**; gespeicherte Fenster dieser Art fallen beim Laden weg. Die Funktion liegt jetzt als Werkzeug auf der Startseite (`werkzeuge/qr-code/` im Repo Kt-gymbruvi.github.io): braucht weder Konto noch Klasse und läuft auf jedem Gerät. `src/kern/qrcode.ts` bleibt für das Freigabefenster „Mitmachen“.

## 2026-12-03 – Einfügen an der Stelle (langes Drücken, Rechtsklick)
- **Langes Drücken nur mit dem Finger, nur ohne Bewegung:** Halten mit dem Stift ist das Begradigen; ein Finger, der schon eine Linie zieht, soll weiter begradigen können. Daher öffnet das Menü nur ein Finger, der von Anfang an stillliegt (500 ms, 10 px Spielraum) – kürzer als das Begradigen (600 ms). Was er bis dahin begonnen hat (Punkt, Form ohne Größe, Auswahlrahmen, Verschieben), wird verworfen. Nicht beim Radieren (schon radiert) und nicht beim Anfassen der Auswahl.
- **Rechtsklick nur nach der Maus:** Windows meldet langes Halten des Stifts als Rechtsklick – das würde das Begradigen stören.
- **Ein eigenes Menü statt direkt einfügen:** Safari erlaubt das Lesen der Zwischenablage nur direkt in einem Antippen, und das Menü bietet zugleich die Dateiwahl (für PDFs, die die Browser aus der Zwischenablage nicht herausgeben) und „Tabelle hier“.
- **Text schlägt Bild:** Word und Excel legen zum kopierten Text ein Bild der Auswahl in die Zwischenablage; eingefügt werden soll der Text. Ein Bild mit bloßer Adresse daneben bleibt ein Bild.
- **Text ohne Formatierung, ohne neues Datenformat:** Der Text auf der Tafel hat keine feste Breite; lange Zeilen werden beim Einfügen nach 60 Zeichen umbrochen. Excel-Zellen werden (noch) keine Tabelle.

## 2026-12-11 – Mitmachen: Namen freigeben
- **Eine Auswahl im Kopf des Fensters statt eines Knopfs an jeder Kachel:** So geht es bei allen Arten gleich, auch beim Abstimmen, das bewusst keine Kacheln je Schüler zeigt. Die Wahl des Namens ist der bewusste Schritt; eine zweite Rückfrage gibt es nicht, weil nichts verloren geht (die Seite bleibt, nur das Gerät wird getrennt).
- **Schülerliste fragt alle 5 Sekunden neu** statt eines Knopfs „Neu laden“: Der Schüler, der gewartet hat, muss nichts tun. Abgefragt wird nur, solange die Liste offen und die Seite sichtbar ist.

## 2026-12-11 – Mitmachen: „Fertig“/„Hilfe“, Filter, „Alle Augen nach vorn“
- **Meldung in der verschlüsselten Abgabe statt eigener Spalte:** Der Server erfährt nicht, wer Hilfe braucht; keine Migration nötig. Optionales Feld ohne neue Version, weil nichts Bestehendes umgedeutet wird (fehlt es, gilt keine Meldung); Unbekanntes fällt beim Öffnen weg.
- **Pause als Spalte `pause` + kleiner Abruf `lr_mitmachen_stand`:** Die Lehrkraft darf die verschlüsselten Sitzungsdaten nicht ändern, und der große Abruf (`lr_mitmachen_laden`, mit Aufgabenblatt bis 4 Mio. Zeichen) wäre für 30 Geräte alle 5 s zu schwer. Der kleine Abruf liefert nur Ende, Pause und belegte Plätze – keine Namen, keine Inhalte.
- **Pause sperrt nur die Anzeige:** Gespeichert wird weiter, damit nichts verloren geht, wenn die Lehrkraft mitten im Strich pausiert.
- **Fallback ohne Migration 022:** Die App läuft auch, bevor 022 ausgeführt ist (Namensliste über den großen Abruf), damit Veröffentlichen und Migration nicht auf die Minute zusammenfallen müssen.


## 11.12.2026 – „Mitmachen“ nur einmal in der Kopfzeile
Das Feld „Unterricht“ zeigt keinen eigenen Eintrag „Mitmachen“ mehr; dafür gibt es den orangen Knopf daneben (Entscheidung der Lehrkraft, doppelt war verwirrend). „Klassenfunk mit Mitmachen“ bleibt als Hinweis, wie Schüler ohne zweiten QR-Code in den Klassenfunk kommen.

## 12.12.2026 – Kopfzeile: „PDF ▾“ und Zoom als Menüs
Drei PDF-Symbole wurden zu einem beschrifteten Knopf „PDF ▾“ mit Menü (Entscheidung der Lehrkraft): Die Symbole unterschieden sich nur durch die Pfeilrichtung; bei selten gebrauchten Befehlen ist ein Wort schneller erfasst. Zoom −/+ sind ins Menü der %-Anzeige gewandert, weil am iPad mit zwei Fingern gezoomt wird. Format, Präsentieren, Unterricht und Mitmachen bleiben direkt erreichbar; Startseite und Klassen bleiben getrennt.

## 12.12.2026 – Stunde als Datei: „Datei ▾“, von–bis, eigenes Dateiformat
- **„Datei ▾“ statt „PDF ▾“** (Entscheidung der Lehrkraft): Öffnen und Speichern bleiben an einem Ort; kein weiterer Knopf in der vollen Kopfzeile.
- **Seiten von–bis mit Vorschau, voreingestellt alle** (Entscheidung der Lehrkraft): Eine Stunde ist fast immer ein zusammenhängender Block; Mehrfachauswahl in der Seitenübersicht wäre mehr Bedienung für einen seltenen Fall.
- **Eigenes einfaches Format statt ZIP:** Kennung + JSON-Kopf + Bild-Bytes lässt sich in wenigen Zeilen ohne neue Abhängigkeit schreiben und streng prüfen; ZIP brächte Kompression nicht nennenswert weiter (Bilder sind schon komprimiert) und mehr Angriffsfläche beim Lesen.
- **Unverschlüsselt, mit Hinweis:** Die Datei soll weitergegeben werden können (Kollegium, anderes Gerät ohne Anmeldung). Deshalb Vornamen an Zetteln entfernen und vor Namen der Klasse auf den Seiten warnen, statt zu verschlüsseln. Die verschlüsselte Ablage folgt mit der Bibliothek.
- **Dateikennungen bleiben beim Einspielen gleich:** Dieselben Bilder werden nicht doppelt abgelegt; Seiten und Elemente bekommen neue Kennungen, damit zweimal eingespielte Stunden unabhängig bleiben.

## 12.12.2026 – Bibliothek der Stunden ohne Migration
- **Feld im Menü „Datei ▾“, Liste mit Fach/Jahrgang, „In die Bibliothek“ als Hauptknopf** (Entscheidungen der Lehrkraft).
- **Zeilen `k-stunde-<Kennung>` in `lr_tafeln` statt eigener Tabelle** (Entscheidung der Lehrkraft): keine Migration im Supabase-Dashboard, dieselbe geprüfte Verschlüsselung, Konfliktbehandlung (`lr_tafel_speichern` mit erwarteter Fassung) und dasselbe Aufräumen der Dateien. Die Prüfung der Tabelle (`k-[0-9a-z-]{4,64}`) lässt die Kennung zu; Klassen haben reine Hex-Kennungen, eine Verwechslung ist ausgeschlossen. **Merken:** „k-“ heißt in `lr_tafeln` nicht mehr zwingend „Klasse“ – wer künftig alle `k-`-Zeilen als Klassentafeln behandelt, muss `idAusKennung` beachten.
- **Auf dem Gerät im Lager `einstellungen`** (Schlüssel `stunde:<Kennung>`) statt in einem neuen Lager: Ein neues Lager bräuchte eine neue Datenbank-Version, und die Startseite öffnet dieselbe Datenbank.
- **Grabsteine statt Löschen auf dem Server:** Ein anderes Gerät, das die Stunde noch hat, würde sie sonst wieder hochladen.
- **„Zuletzt benutzt“ nur je Gerät:** Einfügen soll keinen Abgleich und keine neue Fassung auslösen.
- **Abgleich beim Öffnen des Felds und nach jeder Änderung**, nicht beim Start der Tafel: Die Bibliothek kann groß werden, und im Unterricht soll die Tafel schnell bereit sein.

## 12.12.2026 – Lernangebot als Knopf auf der Tafel
Kein eigenes Element, sondern eine dritte Art des Start-Knopfs (`ziel: 'lernangebot'`): Anlegen, Verknüpfen, Tipp-Erkennung, Auswahlleiste, Stunden und Schülerseiten gelten damit wie bei Quizzo und Klassenfunk. Ein Tipp öffnet am Beamer und gibt bei laufendem Mitmachen an alle frei (Entscheidung der Lehrkraft) – analog zur Klassenfunk-PIN. Freigabe nur „für alle“; für einzelne Gruppen bleibt das Feld „Material“ im Fenster „Mitmachen“. Neue Version 19, weil ein Gerät mit Version 18 den unbekannten Knopf sonst still verwerfen und beim Speichern löschen würde.

## 12.12.2026 – Schüler können ihre Seite als PDF behalten
Entscheidung der Lehrkraft: Knopf „PDF“ in der Kopfzeile der Schülerseite (Seite bearbeiten, Seiten verteilen), **jederzeit** – auch nach Ablauf der Zeit, ohne Schalter der Lehrkraft. Das PDF entsteht nur auf dem Schülergerät (gleiche Funktion wie bei der Lehrkraft, `exportierePdf`, A4 quer bzw. Blattmaß der PDF-Seite) und geht nicht über den Server. Wo das Gerät es kann, öffnet sich das Teilen-Menü (GoodNotes, Notability, Dateien), sonst wird heruntergeladen. Bei verteilten Seiten gehen alle Seiten der Gruppe in ein PDF. Grund: Nach Mitmachen bleibt nichts auf dem Schülergerät – der Export ist der einzige Weg, die eigene Arbeit zu behalten.

## 12.12.2026 – Quizzo über Mitmachen (SPEC-unterricht-steuern, Etappe S9)
Entscheidungen der Lehrkraft: Die Spiel-PIN geht **immer** an eine laufende Freigabe der Klasse, gleich wo das Quiz gestartet wird (wie beim Klassenfunk); Schüler tippen ihren **Spitznamen selbst** (kein Vorname aus Mitmachen, keine Änderung an Quizzo, keine echten Namen automatisch auf der Rangliste); Quizzo öffnet sich **als Blatt über der Seite**. Eigene Spalte `quizzo` neben `klassenfunk` (Migration 024) statt eines gemeinsamen Felds: beide können gleichzeitig laufen, der Hinweis zeigt das zuletzt Gestartete. Im Fenster „Mitmachen“ startet ein Quiz einzeln; Teams bleiben im Feld „Unterricht“, damit das Fenster schlank bleibt.

## 15.12.2026 – YouTube-Video auf der Tafel (Etappe V1)
Ausnahme von „im Betrieb wird nichts von fremden Servern geladen“ (Entscheidung der Lehrkraft, wie im Klassenfunk): Ein Video-Knopf lädt den Player von **youtube-nocookie.com**, aber **erst nach dem Tipp** und **nur auf dem Gerät der Lehrkraft**; vorher keine Verbindung, deshalb kein YouTube-Vorschaubild, sondern eine eigene neutrale Kachel. Wieder kein eigenes Element, sondern eine Art des Start-Knopfs (`ziel: 'video'`) – wie beim Lernangebot-Knopf gelten Verschieben, Stunden und Schülerseiten damit ohne Zusatzcode. Player als eigene Ebene über der Tafel (nicht als Fenster: Fenster werden nicht mit der Tafel gespeichert und gehören nicht in Stunden). Kein Titel-Abruf bei YouTube (oEmbed wäre eine Verbindung vor dem Tipp); den Titel gibt die Lehrkraft selbst ein. MP4 folgt als eigene Etappe, weil Dateien bis 30 MB (Bucket) bzw. 150 MB (Stunde) begrenzt sind.

## 17.12.2026 – Mehrere Seiten für alle bei „Seite bearbeiten“
Seiten von–bis gehen als Verteilung mit **einer** Gruppe statt als neues Feld (z. B. `vorlagen: Seite[]`): Blättern, Abgabe mit mehreren Seiten, Prüfung, Bilder und Übernehmen gibt es dort schon, die Sitzungsdaten bleiben Version 2 und ältere Freigaben unverändert. Eine Gruppe heißt ab jetzt „für alle“: jeder Platz gehört zu ihr (`gruppeVonPlatz`), wählen darf niemand (`darfGruppeWaehlen`). Eine einzelne Seite geht weiter als `vorlage` (Version 1).
