# SPEC: Zeitstrahl der Jahresplanung an der Tafel (freigegeben 16.12.2026)

Wunsch der Lehrkraft: In jeder Klassentafel lässt sich per Knopf eine Zeile mit der Jahresplanung einblenden – ein
Zeitstrahl von links nach rechts, auf dem zu sehen ist, in welcher Doppelstunde man gerade steht. Dazu der Abgleich der
Jahresplanung zwischen den Geräten (bisher J3). Grundlage: `SPEC-jahresplanung.md` (Modell, Termine, Einfrieren).

## Entscheidungen der Lehrkraft (16.12.2026)
1. **Am Beamer** dauerhaft sichtbar: Reihen, Ferien, „Du bist hier“, Stichwort der Stunde. **Notizen nur nach einem
   Tipp** auf die Doppelstunde (Schüler lesen mit).
2. **Aktionen am Zeitstrahl:** verknüpfte Bibliotheksstunde auf die Tafel; „Fällt aus“ / „Nicht fertig“. Alles
   andere (Stundenkonten, Reihenfolge, Stichworte, Einspielen) bleibt auf der Seite „Jahresplanung“.
3. **Position:** oben, unter der Kopfzeile; Knopf zum Ein-/Ausblenden in der Kopfzeile.
4. **Zeitstrahl und Abgleich zusammen**, in Etappen nacheinander, veröffentlicht erst nach Zustimmung.

## Aussehen und Verhalten
- Nur in der **Tafel einer Klasse** (die freie Tafel hat keinen Plan), nicht im Schülermodus, ausgeblendet bei
  „Präsentieren“. Knopf „Jahresplan“ (eigenes Symbol) in der Kopfzeile, nur wenn die Tafel zu einer Klasse gehört.
  Ob der Streifen offen ist, merkt sich die Tafel je Klasse (Ansichtszustand, wird nicht abgeglichen).
- **Streifen** als Glasleiste wie die übrigen Leisten, etwa 72 px hoch, volle Breite unter der Kopfzeile. Umgesetzt
  (Z1): Der Streifen steht im Fluss, das Blatt wird entsprechend kleiner – darüber gelegt hätte er Kapsel und
  Blattrand verdeckt.
- **Inhalt von links nach rechts:** jede Doppelstunde ein Kästchen in der Farbe ihrer Reihe; Ferien als schmale graue
  Lücke mit Namen; ausgefallene Termine schraffiert; Reserve gestrichelt; Monatsnamen klein darüber. Reihentitel über
  dem Abschnitt, solange Platz ist.
- **„Du bist hier“:** die heutige bzw. nächste Doppelstunde mit Ring in Orange (Fokusfarbe) und Text
  „Ernährung · Stunde 3/4 · Enzyme“. Beim Öffnen steht der Streifen so, dass „heute“ sichtbar ist (etwa ein Drittel von
  links). Waagerecht wischen mit dem eigenen Rollen des Browsers (am iPad mit Schwung und Gummiband wie im System),
  Mausrad senkrecht rollt waagerecht. Kästchen 44 × 44 px (Trefferfläche wie die Griffe der Auswahl; bei 56 px wäre
  ein Schuljahr kaum zu überblicken), Nummer der Stunde in der Reihe, Monatsname im ersten Kästchen eines Monats.
- **Tipp auf eine Doppelstunde** öffnet darunter eine kleine Karte: Datum, Uhrzeit, Reihe n/m, Stichwort, Notiz (nur
  hier), verknüpfte Bibliotheksstunde. Knöpfe (mind. 56 px):
  - **„Auf die Tafel“** – fügt die verknüpfte Stunde als neue Seiten ein (wie „Bibliothek“ → Einfügen, also
    rückgängig zu machen); fehlt sie auf dem Gerät, Hinweis statt Knopf.
  - **„Fällt aus“ / „Findet statt“** – nur heute und künftig (wie auf der Seite); alles rückt nach.
  - **„Nicht fertig“** – nur für den heutigen Termin: siehe unten.
  - „Jahresplanung öffnen“ (Seite `#/jahresplan`).
- **Ohne Plan / ohne Stundenplan:** Streifen mit einem Satz („Für diese Klasse gibt es noch keinen Jahresplan.“ bzw.
  „Kein Stundenplan aus dem Notenbuch – in ‚Meine Klassen‘ abgleichen.“) und Link zur Jahresplanung.
- Bewegung reduzieren, weniger Transparenz, mehr Kontrast, hell/dunkel wie die übrige Tafel. Bedienbar mit Maus,
  Finger und Stift; die aufliegende Hand schließt die Karte nicht (`handballen.ts`).
- Die Karte steht immer ganz im Fenster, ohne Rollen (Wunsch der Lehrkraft, 16.12.2026): unter dem Streifen, wenn sie
  dort passt, sonst so weit nach oben verschoben wie nötig (gemessen in `Zeitstrahl.tsx`). Die Liste zum Abhaken (Z6)
  zeigt so viele Stunden (1–6, je 56 px), wie neben dem Rest der Karte ins Fenster passen – gemessen, nicht geschätzt –,
  dazu Pfeile zum Blättern. Lange Titel und Stichworte werden gekürzt, nie die Karte. Geprüft von 320 × 568 bis
  1920 × 1080, hoch und quer.
- Der Streifen verändert die Tafel nie selbst – nur „Auf die Tafel“ fügt Seiten ein, als Befehl über `befehle.ts`.

## Stunden abhaken (Z6, Wunsch der Lehrkraft vom 16.12.2026) – ersetzt „Nicht fertig“ (Z2) und „Wir sind bei …“ (Z4)
- Anlass: „Das ganze System, wie ich ‚wir sind bei‘ bestimmen kann, ist Mist. Ich möchte einfach nur die Stunden der
  Reihe als gemacht abhaken, dann sehe ich, was aktuell ist.“ Entscheidungen der Lehrkraft: abhaken im Zeitstrahl und
  auf der Seite; offene Stunden rücken nach; „Wir sind bei …“ und „Nicht fertig“ entfallen; bis gestern Gehaltenes wird
  als abgehakt übernommen.
- **Modell:** Jede Reihe hat je Stunde einen Haken mit dem Tag, an dem sie abgehakt wurde (`erledigt`, '' = offen).
  Die erste offene Stunde (in der Reihenfolge der Reihen) ist die aktuelle.
- **Verteilen** (`verteile(plan, termine, heute)`): Termine **vor heute** zeigen, was an ihrem Tag abgehakt wurde
  (sonst „nichts abgehakt“, gestrichelt). **Ab heute** bekommen die Termine die offenen Stunden der Reihe nach; ist
  heute schon etwas abgehakt, bleibt es auf dem heutigen Termin stehen (damit springt die Karte nach dem Haken nicht
  weiter). Hat ein Tag mehrere Termine, bekommen sie die letzten Haken des Tages. Nicht abgehakt = am nächsten Termin
  wieder dran (ersetzt „Nicht fertig“). „Frühestens ab“ und Ausfälle wie bisher.
- **Wo:** in der Karte einer Doppelstunde die Stunden ihrer Reihe (bei einer leeren Doppelstunde die aktuelle Reihe),
  „aktuell“ markiert; der Haken bekommt den Tag der Doppelstunde, bei einer künftigen den letzten Termin bis heute. Auf
  der Seite: Haken in der Stundenliste jeder Reihe (Tag: letzter Termin bis heute) und in der Woche an Terminen bis
  heute („Stunde n abgehakt“).
- **Stand und Bilanz:** Reserve = Termine ab heute ohne Abgehaktes minus offene Stunden; die Zahl an der Reihe ist
  „abgehakt/geplant“.
- **Format:** Jahresplan **Version 2**. Umwandlung von Version 1 in `pruefeJahresplan`: jede bis `eingefrorenBis`
  gehaltene Stunde einer Reihe (Protokoll mit `reiheId`) wird der Reihe nach abgehakt, am Tag ihres Termins.
  `reiheId` und `verlaengert` verschwinden aus dem Protokoll; das Einfrieren hält nur noch fest, welche Termine
  stattfanden. Dateien (`jahresplan-datei`, `reihe-datei`) bringen keine Haken mit; eine ersetzte Reihe und ein neu
  eingespielter Plan behalten die Haken gleichnamiger Reihen.
- **Abgleich:** Reihen ohne Haken im Drei-Wege-Vergleich wie bisher, die Haken je Stunde für sich – abhaken auf dem
  iPad und ein Stichwort am PC gehen nicht verloren. Restrisiko: Ein noch nicht neu geladener alter App-Stand kennt
  Version 2 nicht und überspringt solche Pläne; nach dem Neuladen ist alles gleich.

## Plan für eine neue Klasse (Z7, Wunsch der Lehrkraft vom 16.12.2026)
- Anlass: „Wenn ich eine Klasse 8 neu eröffne – ist die Jahresplanung von Klasse 8 dann auch dort?“ Bisher nein: Ein
  Plan gehört zu einer Klasse und einem Schuljahr und kam nur über die Datei oder beim Halbjahreswechsel (Nachfolger
  im Notenbuch). Entscheidung der Lehrkraft: Vorschlag zum Übernehmen, nicht automatisch; Kalender weiter per Datei.
- **Laufendes Schuljahr:** das, dessen Kalender heute umfasst; sonst das nächste (Sommerferien), sonst das letzte.
- **Vorschlag** (`vorlagenFuer`): für jede nicht archivierte Klasse ohne Plan in diesem Schuljahr die Pläne anderer
  Klassen mit gleichem Fach („Bio“ = „Biologie“) und gleichem Jahrgang (Feld „Jahrgang“, sonst aus der Bezeichnung:
  „8b“ → 8, „Q1“ → 12, „Q2“ → 13; „12/13“ passt zu beiden), bei gA/eA in der Bezeichnung nur gleiches oder kein
  Niveau. Zuerst Parallelklassen dieses Schuljahrs, dann frühere Jahre; Pläne ohne Reihen nicht.
- **Wo:** oben auf der Seite Jahresplanung „Klassen ohne Jahresplan“: Klasse, Auswahl des Plans (bei mehreren),
  „Übernehmen“. Im Zeitstrahl einer Klasse ohne Plan ein Hinweis darauf.
- **Übernehmen** (`uebernehmeVorlage`): neuer Plan mit eigener Kennung; Reihen mit Stunden, Farben, KC, Stichworten
  und Stunden der Bibliothek. Nicht übernommen: Haken, Protokoll (Ausfälle, Notizen), Sondertermine (Klausuren sind je
  Klasse), Einfrieren, Beginn. Aus einem anderen Schuljahr auch keine Tage (frühester Beginn der Reihen, Ende).
- **Nachtrag 16.12.2026 (Rückmeldung: „neue 10 Bio taucht in der Jahresplanung gar nicht auf“):** Es erscheint jede
  nicht archivierte Klasse ohne Plan (`klassenOhnePlan`), nicht nur die mit passender Vorlage. Ohne Vorlage stehen sie
  unter „Ohne passenden Plan zum Übernehmen (n)“ (aufgeklappt, wenn es nur solche gibt) mit „Leeren Plan anlegen“
  (`leererPlan`: Fach, Jahrgang und Niveau aus der Klasse, keine Reihen); mit Vorlage gibt es in der Auswahl zusätzlich
  „keinem – leerer Plan“. Reihen kommen dann über „Reihe hinzufügen“ oder „Datei einspielen“.
- Kein neues Format: der neue Plan ist ein gewöhnlicher Jahresplan Version 2 und wird wie jeder abgeglichen.

## Schulvorlagen aus den Curricula (Z8, Wunsch der Lehrkraft vom 16.12.2026)
- Anlass: „Mach doch für alle Klassen einen Jahresplan fertig, und sobald ich eine Klasse hinzufüge, gibt es einen
  fertigen Jahresplan.“ Entscheidungen der Lehrkraft: Biologie 5–10 und Q-Phase; automatisch anlegen, wenn genau eine
  Vorlage passt; mitten im Schuljahr der ganze Plan ab heute (Erledigtes wird abgehakt).
- **Schulvorlage** (`kern/schulvorlage.ts`, Schema `lehrraum/schulvorlage` Version 1): Kennung (z. B. `bio-12-ea`),
  Fach, Jahrgang, Niveau, Quelle, Reihen wie im Jahresplan (ohne Haken, Bibliothek, Tage). Gehört zu keiner Klasse.
- **Datei** `lehrraum/schulvorlagen-datei` Version 1, über „Datei einspielen“; gleiche Kennung ersetzt. Claude erzeugt
  sie aus den schuleigenen Curricula (Skript und Datei nur im Arbeitsordner, nie im Repo – das Repo ist öffentlich).
- **Gerät und Abgleich:** Lager `einstellungen` unter `schulvorlage:<Kennung>`; verschlüsselt als Zeile
  `k-jpvorlage-<Kennung>` in `lr_tafeln` (passt zur Prüfung `k-[0-9a-z-]{4,64}`, keine Migration); die zuletzt
  geänderte Fassung gilt. Das Aufräumen der Dateien übergeht diese Zeilen.
- **Zuordnung** (`passendeSchulvorlagen`): wie bei Parallelklassen – Fach, Jahrgang (auch aus der Bezeichnung), Niveau
  nur, wenn die Klasse gA/eA nennt. „Q1 Bio“ passt also zu 12 gA und 12 eA.
- **Automatisch** (`automatischePlaene`, aufgerufen beim Öffnen der Jahresplanung und des Zeitstrahls): jede nicht
  archivierte Klasse ohne Plan im laufenden Schuljahr, zu der genau eine Schulvorlage passt, bekommt ihren Plan.
  Kennung aus Klasse und Schuljahr (`autoPlanId`) – auf jedem Gerät dieselbe, der Abgleich erzeugt keinen zweiten.
  Läuft das Schuljahr schon, ist `beginn` heute. Nachfolger-Lerngruppen aus dem Notenbuch werden übergangen (sie
  bekommen den Plan des Vorgängers). Bei mehreren passenden Vorlagen stehen sie zuerst in der Auswahl „Plan übernehmen von“.
- **Leerer Plan füllen:** Ein Plan ohne Reihen (z. B. vorher über „Leeren Plan anlegen“) zeigt unter „Reihen“ die passenden Schulvorlagen und Pläne anderer Klassen; „Reihen übernehmen“ füllt ihn (`fuelleLeerenPlan`), Ausfälle, Notizen und Klausurtermine bleiben. Pläne mit Reihen werden nie überschrieben.
- **An Termine anpassen (16.12.2026):** Die Stundenzahlen der Vorlagen sind geschätzt. Beim Anlegen aus einer Schulvorlage – und auf Knopfdruck „An Termine anpassen …“ für jeden Plan – werden die offenen Stunden nach der letzten abgehakten Stunde jeder Reihe im Verhältnis auf die freien Termine ab heute verteilt (`passeAnTermine`): 10 % bleiben Puffer, jede Reihe behält mindestens eine Stunde, Abgehaktes und Lücken davor bleiben. Strecken: Stichworte und Bibliotheksstunden gleichmäßig verteilt, neue Stunden ohne Stichwort; Stauchen: benachbarte Stunden zusammengelegt („a · b“). Ohne Termine (Klasse noch nicht im Stundenplan) bleibt der Plan, wie er ist.
- **Annahmen in den Vorlagen** (Termine = Doppelstunden): Jg. 5 und 9 ganzjährig 1 Doppelstunde/Woche (≈ 30),
  Jg. 6, 7, 8, 10 epochal ein Halbjahr (≈ 15), Q-Phase gA ≈ 2, eA ≈ 3 Termine/Woche; 12 = QP1 und QP2, 13 = QP3 und
  QP4 (das Curriculum legt keine Semester fest). eA-Inhalte nach dem Fettdruck der Oberstufen-PDF. Ob es passt, zeigt
  der Stand (Reserve bzw. „nicht ganz untergebracht“).

## „Nicht fertig“ (Z2, abgelöst durch Z6)
- Nur am **heutigen** Termin einer Reihe (in der Karte des Zeitstrahls und in der Woche der Seite): Die Stunde wird
  beim nächsten Termin fortgesetzt. Die Reihe bekommt eine Stunde mehr; hinter der heutigen Stunde wird ein Eintrag
  eingeschoben (Stichwort „<Stichwort> (Fortsetzung)“, nie doppelt angehängt; gleiche Bibliotheksstunde). Alles
  Folgende rückt nach, die Reserve wird kleiner.
- Im Protokoll des Termins steht `verlaengert: { reiheId, nr }`; der Knopf heißt dann „Doch fertig“ und nimmt beides
  zurück (eine Notiz bleibt). „Fällt aus“ ist dann ausgeblendet. Ab morgen ist der Termin eingefroren: die Reihe
  bleibt verlängert, zurücknehmen geht nicht mehr (über −/+ auf der Seite schon).
- Formatänderung: optionales Feld im Protokolleintrag, weiter Version 1 (wie `beginn`/`ende`, `bibliothek`): alte
  Pläne bedeuten dasselbe; ein älterer App-Stand verwirft nur das Feld.

## Abgleich zwischen den Geräten
- Wie die Bibliothek: je Jahresplan eine Zeile `k-jahresplan-<Kennung>` und je Schuljahr `k-kalender-<JJJJ-JJ>` in
  `lr_tafeln`, verschlüsselt mit dem Tafel-Schlüssel aus dem Klassen-Tresor. Passt zur bestehenden Prüfung der
  Spalte (`^k-[0-9a-z-]{4,64}$`) – **keine neue Migration**. Kennungen von Plänen werden dafür auf `[0-9a-z-]` geprüft
  (bisherige erfüllen das).
- **Zusammenführen statt „zuletzt geändert gilt ganz“ (umgesetzt in Z3):** Jedes Gerät merkt sich den zuletzt
  abgeglichenen Stand. Haben beide Geräte geändert, wird Feld für Feld (Reihen als Ganzes, Sondertermine, Klasse …)
  und im Protokoll Termin für Termin entschieden: Hat nur eine Seite etwas geändert, gilt diese; haben beide dasselbe
  geändert, gilt die zuletzt geänderte Fassung (`geaendertAm`). Eingefroren ist bis zum späteren Tag. So überschreibt
  das tägliche Einfrieren auf einem Gerät keinen Ausfall, den ein anderes eingetragen hat. Kalender: als Ganzes; haben
  beide geändert, gilt der Kalender dieses Geräts.
- Stundenpläne und Vorgänger liest jedes Gerät selbst aus dem Notenbuch-Auszug – sie werden nicht abgeglichen.
- **Keine Grabsteine:** Pläne werden in der App nicht gelöscht. Spielt man eine Datei für dieselbe Klasse und dasselbe
  Schuljahr neu ein, behält der neue Plan die Kennung des alten (vorher: Kennung aus der Datei, alter Plan gelöscht) –
  so ersetzt er ihn auf allen Geräten.
- Pläne mit einer Kennung außerhalb von `[0-9a-z-]` (z. B. mit Großbuchstaben aus einer Datei) bleiben auf dem Gerät.
- Restrisiko: Ändern zwei Geräte vor dem Abgleich dieselbe Reihe bzw. denselben Termin, gilt die spätere Änderung.
- Das Aufräumen der Dateien auf dem Server (`raeumeServerAuf`) übergeht diese Zeilen (sie haben keine Dateien); ohne
  das hätte ein älterer App-Stand das Aufräumen nur ausgelassen, nie etwas gelöscht.
- Abgleich beim Öffnen von Tafel und Jahresplanung und nach Änderungen (gebündelt), nur mit Anmeldung und
  Notenbuch-Passwort auf dem Gerät. Ohne beides bleibt alles wie bisher auf dem Gerät.
- Die Kopfzeile der Seite „Jahresplanung“ zeigt den Stand („Auf allen Geräten · 10:42“ bzw. die Meldung) statt „Nur auf
  diesem Gerät“. Der Abgleich nach Änderungen wartet 1,5 s, damit schnelle Tipps zusammen hochgehen.

## „Wir sind bei …“ (Z4, abgelöst durch Z6)
- Frage: Wie hake ich ab, was ich schon unterrichtet habe? Bisher indirekt: Jeder vergangene Termin gilt als
  gehalten, wie geplant; korrigieren ging nur über die Stundenzahl der Reihe. Gewählt: eine direkte Korrektur am
  heutigen Termin (Alternativen „Vergangenes nachtragen“ und „beides“ verworfen – mehr Tippen, mehr Regeln).
- Knopf „Wir sind bei …“ in der Karte des Zeitstrahls und in der Woche, nur am ersten offenen Termin (vor ihm ist alles
  eingefroren). Wahl: Reihe und Stunde (mit Stichwort). „Übernehmen“ setzt den Stand, alles Weitere rückt nach.
- Wählbar: die laufende Reihe (jede Stunde), frühere Reihen (hinterher) und die nächste Reihe (voraus), solange von
  der laufenden mindestens eine Stunde bleibt und sie kein späteres „frühestens ab“ hat.
- Wirkung (`setzeStand` in `kern/jahresplan.ts`):
  - **hinterher:** Die gehaltenen Stunden der Reihen danach zählen zur gewählten Reihe (im Protokoll umgehängt). Die
    Reihe bekommt so viele Stunden mehr, wie gehalten wurden, ohne voranzukommen; die eingeschobenen Stunden tragen
    „(Fortsetzung)“ des Stichworts davor.
  - **voraus in derselben Reihe:** die übersprungenen Stunden (Stichwort, Bibliotheksstunde) fallen weg.
  - **voraus in die nächste Reihe:** die letzten gehaltenen Stunden zählen schon zu ihr; die laufende endet mit dem,
    was gehalten ist (spätere Stichworte fallen weg).
- Kein neues Format: geändert werden nur Reihen und `reiheId` im Protokoll. Nicht zurückzunehmen außer durch eine
  neue Wahl.

## Stunden aus Dateien (Z5, Wunsch der Lehrkraft vom 16.12.2026)
- Fertige Doppelstunden liegen als `.lehrraum`-Dateien z. B. in OneDrive. Gewählt: **beides** – je Stunde „Datei …“
  und an der Reihe „Stunden aus Dateien …“ für mehrere auf einmal.
- Kein Zugriff auf OneDrive selbst (keine fremden Server): gewählt wird über die Dateiauswahl des Geräts; am iPad
  erscheint OneDrive dort, wenn die OneDrive-App installiert ist. Die Dateiauswahl hat kein `accept`, weil iPadOS
  Dateien mit unbekannter Endung sonst ausgraut; erkannt wird am Inhalt (wie „Stunde einspielen“).
- Jede Datei wird geprüft (`entpacke`), als Stunde in die Bibliothek gelegt (Fach und Jahrgang des Plans, Bilder auf
  das Gerät, verschlüsselter Abgleich wie jede Bibliotheksstunde) und mit der Stunde der Reihe verknüpft. Liegt
  dieselbe Stunde (gleicher Titel, gleiche Seiten) schon in der Bibliothek, wird sie wiederverwendet.
- Mehrere Dateien: nach Dateinamen natürlich geordnet (2 vor 10), Vorschau „Stunde n ← Titel (Datei)“, wählbar
  „ab Stunde“; reichen die Stunden der Reihe nicht, wird sie länger. Was keine Stunde ist, wird genannt und übergangen.
- Kein neues Format: nur `bibliothek` und `stunden` der Reihe ändern sich.

## Etappen
- **Z1 – Zeitstrahl ansehen (umgesetzt 16.12.2026):** Logik in `kern/zeitstrahl.ts` (Kästchen, Ferienlücken, Monate, Position „heute“ aus
  `termine`/`verteile`), Komponente `tafel/Zeitstrahl.tsx`, Knopf in der Kopfzeile, Karte mit „Auf die Tafel“ und
  „Fällt aus“. Tests in `src/test/`.
- **Z2 – „Nicht fertig“ (umgesetzt 16.12.2026, durch Z6 ersetzt):** `verlaengere`/`nimmVerlaengerungZurueck` in `kern/jahresplan.ts`, Knopf in Karte und auf der
  Seite (Woche). Tests.
- **Z3 – Abgleich (umgesetzt 16.12.2026):** `speicher/jahresplanabgleich.ts` nach dem Muster von `speicher/bibliothek.ts`,
  Zusammenführen in `kern/jahresplan.ts` (`fuehrePlaeneZusammen`, `fuehreKalenderZusammen`), Tests mit dem ersetzten
  `server.ts` (`jahresplanabgleich.test.ts`).
- **Z4 – „Wir sind bei …“ (umgesetzt 16.12.2026, durch Z6 ersetzt):** `standIndex`, `standOptionen`, `setzeStand` in `kern/jahresplan.ts`,
  `setzeStandGespeichert` in `speicher/jahresplan.ts`, Baustein `jahresplan/Standwahl.tsx`. Tests `stand.test.ts`.
- **Z5 – Stunden aus Dateien (umgesetzt 16.12.2026):** `nachDateiname`, `verknuepfeStunden` in `kern/jahresplan.ts`,
  `leseStundendatei`, `legeStundeInBibliothek` in `speicher/bibliothek.ts`, Knöpfe in der Stundenliste der Seite.
- **Z6 – Stunden abhaken (umgesetzt 16.12.2026):** `erledigt` an der Reihe, `verteile(…, heute)`, `hakeAb`,
  `abhakDatum`, `ersteOffene`, `abgehakt`, `aktuelleReihe`, Umwandlung Version 1 → 2 in `kern/jahresplan.ts`; Liste
  in der Karte (`tafel/Zeitstrahl.tsx`), Haken auf der Seite. `Standwahl.tsx`, `setzeStand`, `verlaengere` entfernt.
  Tests `stand.test.ts`, `zeitstrahl.test.tsx`, `jahresplanung.test.tsx`, `jahresplan.test.ts`.
- **Z7 – Plan für eine neue Klasse (umgesetzt 16.12.2026):** `jahrgangVon`, `vorlagenFuer`, `uebernehmeVorlage`,
  `laufendesSchuljahr` in `kern/jahresplan.ts`; Abschnitt „Klassen ohne Jahresplan“ in `jahresplan/Jahresplanung.tsx`,
  Hinweis in `tafel/Zeitstrahl.tsx`. Tests `vorlage.test.ts`, `jahresplanung.test.tsx`, `zeitstrahl.test.tsx`.
- **Z8 – Schulvorlagen (umgesetzt 16.12.2026):** `kern/schulvorlage.ts`; `ladeSchulvorlagen`, `speichereSchulvorlage`,
  `legePlaeneAusVorlagenAn`, `spieleVorlagenEin` in `speicher/jahresplan.ts`; dritte Art im Abgleich; Einspielen und
  Auswahl in `Jahresplanung.tsx`, Anlegen auch beim Öffnen des Zeitstrahls. Tests `schulvorlage.test.ts`,
  `jahresplanabgleich.test.ts`, `jahresplanung.test.tsx`.
- Nach jeder Etappe `npm test`, `npm run build`, Ansicht im Browser; Wischen und Tippen mit Finger/Stift nur am Gerät
  zu beurteilen.

## Nicht Teil dieser SPEC
- Thema der Stunde auf der Startseite (später, eigener Leser im Startseiten-Repo).
- Klausuren in der Woche eintragen, Kalender auf der Seite bearbeiten, Einfügen statt Datei (Vorschläge vom 16.12.).
