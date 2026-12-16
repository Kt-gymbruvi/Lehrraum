// Seite „Jahresplanung“ (#/jahresplan, SPEC-jahresplanung Etappe J2): Jahresband je Klasse, Woche mit allen Terminen,
// Termin ausgefallen und Notiz, Reihen bearbeiten, Datei einspielen; Abgleich zwischen Geräten (Z3). Die Logik liegt in kern/jahresplan.ts, das Speichern
// in speicher/jahresplan.ts. Der Stundenplan kommt aus dem Notenbuch-Auszug (über den Abgleich der Klassen).
import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { PALETTE } from '../kern/farben.ts'
import {
  abgehakt, abhakDatum, aendereReihe, entferneReihe, ersteOffene, hakeAb, markiere, nachDateiname, verknuepfeStunden, setzeStunde, montagVon, neueReihe, notiere, plusTage, klassenOhnePlan, fuelleLeerenPlan, laufendesSchuljahr, passeAnTermine, leererPlan, stand, uebernehmeVorlage, verschiebeReihe, vorlagenFuer, wochen,
  type Jahresplan, type Reihe, type Zuteilung,
} from '../kern/jahresplan.ts'
import { klassenName, type Klasse } from '../kern/klassen.ts'
import { neueId } from '../kern/modell.ts'
import { alsPlan, passendeSchulvorlagen, vorlagenName } from '../kern/schulvorlage.ts'
import { isoWoche } from '../kern/stundenplan.ts'
import { gleicheAb } from '../speicher/abgleich.ts'
import { geordnet, type BibStunde } from '../kern/bibliothek.ts'
import { ladeBibliothekLokal, ladeKlassen } from '../speicher/datenbank.ts'
import {
  ladeAlleKalender, ladeAusNotenbuch, ladeJahresplaene, leseEinspielDatei, legePlaeneAusVorlagenAn, ladeKalender, passePlanAn, ladeSchulvorlagen, rechne, speichereJahresplan, spieleEin, spieleReiheEin, spieleVorlagenEin,
  type AusNotenbuch, type Einspielergebnis, type Einspielung, type Wochenstand,
} from '../speicher/jahresplan.ts'
import { gleicheJahresplanAb, type JahresplanAbgleich } from '../speicher/jahresplanabgleich.ts'
import { Symbol } from '../ui/Symbol.tsx'
import type { Stunde } from '../kern/stunde.ts'
import { gleicheBibliothekAb, legeStundeInBibliothek, leseStundendatei } from '../speicher/bibliothek.ts'
import { standText, useAbgleich } from '../klassen/Abgleich.tsx'
import '../klassen/klassen.css'
import './jahresplan.css'

const zwei = (n: number) => String(n).padStart(2, '0')
/** Heute als JJJJ-MM-TT (Ortszeit) */
export const heuteISO = (d = new Date()) => `${d.getFullYear()}-${zwei(d.getMonth() + 1)}-${zwei(d.getDate())}`
const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const MONATE = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez']
const kurz = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`
const tag = (d: string) => TAGE[new Date(d + 'T12:00:00').getDay()]
/** Platz im Notenbuch = Doppelstunde: 0 → „1./2.“ */
const platzName = (p: number) => `${2 * p + 1}./${2 * p + 2}.`

/** `vorlagen`: nur bei einem Plan ohne Reihen – Schulvorlagen und Pläne anderer Klassen, aus denen er sich füllen lässt */
type Eintrag = { plan: Jahresplan; klasse?: Klasse; rechnung: Wochenstand | null; vorlagen: { plan: Jahresplan; name: string }[] }
/** Klasse ohne Plan im laufenden Schuljahr, für die es passende Pläne zum Übernehmen gibt (Z7) */
type Angebot = { klasse: Klasse; schuljahr: string; vorlagen: { plan: Jahresplan; name: string }[] }


export default function Jahresplanung() {
  const [eintraege, setEintraege] = useState<Eintrag[] | null>(null)
  const [angebote, setAngebote] = useState<Angebot[]>([])
  const [nb, setNb] = useState<AusNotenbuch | null>(null)
  const [fehler, setFehler] = useState('')
  const [heute] = useState(heuteISO)
  const [montag, setMontag] = useState(() => montagVon(heuteISO()))
  const [einspielen, setEinspielen] = useState<Einspielung | null>(null)
  const [bibliothek, setBibliothek] = useState<BibStunde[]>([])
  const [notizOffen, setNotizOffen] = useState<string | null>(null)
  const [notizText, setNotizText] = useState('')
  const datei = useRef<HTMLInputElement>(null)
  const lebt = useRef(true)
  const abgleich = useAbgleich()
  const [planAbgleich, setPlanAbgleich] = useState<(JahresplanAbgleich & { um: Date }) | null>(null)
  const spaeter = useRef<ReturnType<typeof setTimeout> | null>(null)

  // Speichern und Neuberechnen laufen nacheinander: sonst kann ein älteres Rechnen (mit Einfrieren) eine neuere Änderung überschreiben
  const kette = useRef<Promise<unknown>>(Promise.resolve())
  function inReihe<T>(fn: () => Promise<T>): Promise<T> {
    const naechster = kette.current.then(fn, fn)
    kette.current = naechster.catch(() => undefined)
    return naechster
  }
  const laden = () => inReihe(ladenJetzt)

  /** Jahrespläne und Kalender mit den anderen Geräten abgleichen (in der Reihe, damit keine Änderung dazwischenfunkt) */
  const planAbgleichen = () =>
    inReihe(async () => {
      if (!lebt.current) return
      const r = await gleicheJahresplanAb()
      if (!lebt.current) return
      setPlanAbgleich({ ...r, um: new Date() })
      if (r.art === 'ueberall' && r.geaendert) await ladenJetzt()
    })
  /** Nach einer Änderung: kurz warten, damit schnelle Tipps zusammen hochgehen */
  function baldAbgleichen() {
    if (spaeter.current) clearTimeout(spaeter.current)
    spaeter.current = setTimeout(() => {
      spaeter.current = null
      void planAbgleichen()
    }, 1500)
  }

  async function ladenJetzt() {
    try {
      await legePlaeneAusVorlagenAn(heute)
      const [klassen, plaene, aus, kalender, schulvorlagen] = await Promise.all([ladeKlassen(), ladeJahresplaene(), ladeAusNotenbuch(), ladeAlleKalender(), ladeSchulvorlagen()])
      const name = (id: string) => { const k = klassen.find((x) => x.id === id); return k ? klassenName(k) : 'frühere Klasse' }
      /** Vorlagen für eine Klasse im Schuljahr (ohne ihren eigenen Plan): zuerst Schulvorlagen, dann Pläne anderer Klassen */
      const vorlagenFuerKlasse = (k: Klasse, sj: string) => [
        ...passendeSchulvorlagen(k, schulvorlagen).map((v) => ({ plan: alsPlan(v), name: vorlagenName(v) })),
        ...vorlagenFuer(k, plaene.filter((x) => !(x.klasseId === k.id && x.schuljahr === sj)), sj).map((x) => ({ plan: x, name: `${name(x.klasseId)} (${x.schuljahr})` })),
      ]
      const liste: Eintrag[] = []
      for (const p of plaene) {
        if (!lebt.current) return // Seite verlassen: nichts mehr rechnen und einfrieren
        const klasse = klassen.find((k) => k.id === p.klasseId)
        const vorlagen = klasse && p.reihen.length === 0 ? vorlagenFuerKlasse(klasse, p.schuljahr) : []
        liste.push({ plan: p, klasse, rechnung: klasse ? await rechne(p, heute, klasse) : null, vorlagen })
      }
      liste.sort((a, b) => (a.klasse ? klassenName(a.klasse) : '').localeCompare(b.klasse ? klassenName(b.klasse) : '', 'de', { numeric: true }))
      setEintraege(liste)
      const schuljahr = laufendesSchuljahr(kalender, heute)
      setAngebote(schuljahr ? klassenOhnePlan(klassen, plaene, schuljahr)
        .map((k) => ({ klasse: k, schuljahr, vorlagen: vorlagenFuerKlasse(k, schuljahr) }))
        .sort((a, b) => klassenName(a.klasse).localeCompare(klassenName(b.klasse), 'de', { numeric: true })) : [])
      setNb(aus)
      setBibliothek(geordnet((await ladeBibliothekLokal().catch(() => [])).filter((b) => !b.geloescht)))
    } catch {
      setFehler('Der Speicher dieses Geräts lässt sich nicht lesen.')
    }
  }
  useEffect(() => {
    lebt.current = true
    void laden()
    void planAbgleichen()
    void gleicheAb()
    return () => {
      lebt.current = false
      if (spaeter.current) clearTimeout(spaeter.current)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])
  // Nach dem Abgleich (Stundenplan aus dem Notenbuch kann neu sein) neu rechnen
  useEffect(() => {
    if (abgleich.stand === 'bereit') {
      void laden()
      void planAbgleichen() // erst jetzt kann der Tafel-Schlüssel da sein
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [abgleich])

  /** Neuer Plan für eine Klasse aus einer Vorlage (Z7: Reihen ja, Haken und Notizen nein) oder leer (`null`) */
  function uebernimm(a: Angebot, vorlage: Jahresplan | null) {
    return inReihe(async () => {
      try {
        if ((await ladeJahresplaene()).some((p) => p.klasseId === a.klasse.id && p.schuljahr === a.schuljahr)) return
        let neu = vorlage ? uebernehmeVorlage(vorlage, a.klasse.id, a.schuljahr, neueId()) : leererPlan(a.klasse, a.schuljahr, neueId())
        // Schulvorlage mitten im Schuljahr: ab heute geplant (wie beim automatischen Anlegen)
        const kal = vorlage && !vorlage.klasseId ? await ladeKalender(a.schuljahr) : null
        if (kal && heute > kal.von && heute <= kal.bis) neu = { ...neu, beginn: heute }
        await speichereJahresplan(neu)
        if (kal) await passePlanAn(neu.id, heute) // Stunden der Schulvorlage auf die Termine der Klasse anpassen
      } catch {
        setFehler('Das Speichern hat nicht geklappt.')
      }
      await ladenJetzt()
      baldAbgleichen()
    })
  }

  /** Plan ohne Reihen aus einer Vorlage füllen; Schulvorlage: mitten im Schuljahr ab heute und an die Termine angepasst */
  function fuellen(id: string, v: Jahresplan) {
    return inReihe(async () => {
      setFehler('')
      try {
        const aktuell = (await ladeJahresplaene()).find((x) => x.id === id)
        if (aktuell) {
          const schulvorlage = !v.klasseId
          const kal = schulvorlage ? await ladeKalender(aktuell.schuljahr) : null
          await speichereJahresplan(fuelleLeerenPlan(aktuell, v, kal && heute > kal.von && heute <= kal.bis ? heute : null))
          if (schulvorlage) await passePlanAn(id, heute)
        }
      } catch {
        setFehler('Das Speichern hat nicht geklappt.')
      }
      await ladenJetzt()
      baldAbgleichen()
    })
  }
  /** Stunden der Reihen an die Termine ab heute anpassen */
  function anpassen(id: string) {
    return inReihe(async () => {
      setFehler('')
      try {
        await passePlanAn(id, heute)
      } catch {
        setFehler('Das Speichern hat nicht geklappt.')
      }
      await ladenJetzt()
      baldAbgleichen()
    })
  }

  /** Ändert den gespeicherten Stand des Plans (nicht den angezeigten – der kann bei schnellen Tipps veraltet sein) */
  function aendere(id: string, aenderung: (p: Jahresplan) => Jahresplan) {
    return inReihe(async () => {
      setFehler('')
      try {
        const aktuell = (await ladeJahresplaene()).find((x) => x.id === id)
        if (aktuell) await speichereJahresplan(aenderung(aktuell))
      } catch {
        setFehler('Das Speichern hat nicht geklappt.')
      }
      await ladenJetzt()
      baldAbgleichen()
    })
  }

  async function dateiGewaehlt(e: ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    setFehler('')
    try {
      setEinspielen(await leseEinspielDatei(await f.text()))
    } catch (err) {
      setFehler(err instanceof Error ? err.message : 'Die Datei lässt sich nicht lesen.')
    }
  }
  async function uebernehmen() {
    if (!einspielen) return
    const e = einspielen
    await inReihe(async () => {
      try {
        if (e.art === 'reihe') await spieleReiheEin(e)
        else if (e.art === 'vorlagen') await spieleVorlagenEin(e)
        else await spieleEin(e)
        setEinspielen(null)
        await ladenJetzt()
        baldAbgleichen()
      } catch (err) {
        setFehler(err instanceof Error && e.art === 'reihe' ? err.message : 'Das Einspielen hat nicht geklappt.')
      }
    })
  }

  // ---------- Woche ----------
  const sonntag = plusTage(montag, 6)
  const dieseWoche = (eintraege ?? []).flatMap((e) =>
    (e.rechnung?.zuteilung ?? []).filter((z) => z.termin.datum >= montag && z.termin.datum <= sonntag).map((z) => ({ e, z })),
  )
  dieseWoche.sort((a, b) => (a.z.termin.datum === b.z.termin.datum ? a.z.termin.platz - b.z.termin.platz : a.z.termin.datum < b.z.termin.datum ? -1 : 1))
  const wechsel = (nb?.stundenplaene ?? []).find((p) => p.ab && p.ab >= montag && p.ab <= sonntag)
  const naechsterWechsel = (nb?.stundenplaene ?? []).find((p) => p.ab && p.ab > heute)

  const bibTitel = (id: string) => bibliothek.find((b) => b.id === id)?.titel ?? ''
  const reiheVon = (p: Jahresplan, id: string | null) => (id ? p.reihen.find((r) => r.id === id) : undefined)

  const terminZeile = ({ e, z }: { e: Eintrag; z: Zuteilung }) => {
    const t = z.termin
    const r = reiheVon(e.plan, z.reiheId)
    const schluessel = `${e.plan.id}|${t.datum}|${t.platz}`
    const zeit = nb && planZeit(nb, t.datum, t.platz)
    return (
      <li key={schluessel} className={'jp-termin' + (t.status !== 'gehalten' ? ' aus' : '') + (t.datum === heute ? ' heute' : '')}>
        <div className="jp-wann">
          <b>
            {tag(t.datum)} {kurz(t.datum)}
          </b>
          <span>
            {platzName(t.platz)}
            {zeit ? ` · ${zeit}` : ''}
          </span>
        </div>
        <div className="jp-was">
          <b>{e.klasse ? klassenName(e.klasse) : 'Klasse'}</b>
          {t.status === 'klausur' ? (
            <span>Klausur{t.sonder ? ` – ${t.sonder}` : ''}</span>
          ) : t.status === 'ausgefallen' ? (
            <span>fällt aus{t.sonder ? ` – ${t.sonder}` : ''}</span>
          ) : r ? (
            <span>
              <i className="jp-punkt" style={{ background: r.farbe }} aria-hidden="true" />
              {`${r.titel} · Stunde ${z.nr}/${z.von}${z.stichwort ? ` · ${z.stichwort}` : ''}${z.bibliothek && bibTitel(z.bibliothek) ? ` · Bibliothek: ${bibTitel(z.bibliothek)}` : ''}`}
            </span>
          ) : (
            <span>{z.vergangen ? 'nichts abgehakt' : 'Reserve'}</span>
          )}
          {r && t.status === 'gehalten' && t.datum <= heute && (
            <label className="jp-abhaken">
              <input
                type="checkbox"
                checked={!!z.erledigt}
                onChange={() => {
                  const reiheId = r.id
                  const nr = z.nr
                  const an = !z.erledigt
                  void aendere(e.plan.id, (q) => hakeAb(q, reiheId, nr, an ? t.datum : null))
                }}
              />
              Stunde {z.nr} abgehakt
            </label>
          )}
          {t.notiz && <small className="jp-notiz">{t.notiz}</small>}
          {notizOffen === schluessel && (
            <form
              className="jp-notizform"
              onSubmit={(ev) => {
                ev.preventDefault()
                setNotizOffen(null)
                void aendere(e.plan.id, (q) => notiere(q, t.datum, t.platz, notizText))
              }}
            >
              <input aria-label="Notiz zum Termin" value={notizText} maxLength={200} autoFocus onChange={(ev) => setNotizText(ev.target.value)} />
              <button type="submit" className="f-knopf haupt">
                Speichern
              </button>
            </form>
          )}
        </div>
        {!t.eingefroren && !t.sonder && (
          <div className="reihe klein jp-aktionen">
            <button type="button" className="f-knopf" onClick={() => void aendere(e.plan.id, (q) => markiere(q, t.datum, t.platz, t.status !== 'ausgefallen'))}>
              {t.status === 'ausgefallen' ? 'Findet statt' : 'Fällt aus'}
            </button>
            <button
              type="button"
              className="f-knopf"
              onClick={() => {
                setNotizOffen(notizOffen === schluessel ? null : schluessel)
                setNotizText(t.notiz ?? '')
              }}
            >
              Notiz
            </button>
          </div>
        )}
      </li>
    )
  }

  return (
    <div className="klassen-seite jahresplan-seite">
      <header className="tafel-kopf">
        <a className="kopf-knopf" href="/" aria-label="Zur Startseite Lehrraum" title="Zur Startseite">
          <Symbol name="haus" />
        </a>
        <div className="jp-kopfmitte">
          <h1>Jahresplanung</h1>
          <span className={'speicherstand' + (abgleich.stand === 'fehler' || planAbgleich?.art === 'fehler' ? ' fehler' : '')} role="status">
            {planAbgleich?.art === 'ueberall'
              ? `Auf allen Geräten · ${planAbgleich.um.toLocaleTimeString('de-DE', { hour: '2-digit', minute: '2-digit' })}`
              : planAbgleich?.art === 'fehler'
                ? planAbgleich.meldung
                : standText(abgleich)}
          </span>
        </div>
        <div className="jp-kopfrechts">
          <a className="kopf-knopf breit" href="#/klassen">
            Meine Klassen
          </a>
          <button type="button" className="kopf-knopf breit" onClick={() => datei.current?.click()}>
            Datei einspielen
          </button>
        </div>
        <input ref={datei} type="file" accept=".json,application/json" hidden data-testid="jahresplan-datei" onChange={(e) => void dateiGewaehlt(e)} />
      </header>
      <main>
        {fehler && (
          <p className="fehler" role="alert">
            {fehler}
          </p>
        )}
        {einspielen && (
          <section className="klassen-karte jp-einspielen" aria-label="Datei einspielen">
            {einspielen.art === 'reihe' ? (
              <>
                <h2>{`Reihe „${einspielen.datei.reihe.titel}“ einspielen`}</h2>
                {einspielen.planId ? (
                  <p>{`${einspielen.klasse}, ${einspielen.datei.schuljahr}: ${einspielen.datei.reihe.stunden} ${einspielen.datei.reihe.stunden === 1 ? 'Stunde' : 'Stunden'} mit ${einspielen.datei.reihe.stichworte.filter(Boolean).length} Stichworten. ${einspielen.ersetzt ? `Ersetzt die Reihe „${einspielen.ersetzt}“ an ihrer Stelle.` : 'Kommt als neue Reihe ans Ende.'} Die übrigen Reihen, Ausfälle und Notizen bleiben.`}</p>
                ) : (
                  <p className="fehler">{`Für „${einspielen.klasse}“ gibt es in ${einspielen.datei.schuljahr} keinen Jahresplan (oder die Klasse ist nicht eindeutig). Erst den Jahresplan einspielen.`}</p>
                )}
              </>
            ) : einspielen.art === 'vorlagen' ? (
              <>
                <h2>Schulvorlagen einspielen</h2>
                <p>{`${anzahl(einspielen.vorlagen.length, 'Vorlage', 'Vorlagen')}: ${einspielen.vorlagen.map((v) => `${v.fach} ${v.jahrgang}${v.niveau ? ` ${v.niveau}` : ''}`).join(', ')}${einspielen.ersetzt ? ` – ${einspielen.ersetzt} ersetzen bisherige` : ''}. Klassen ohne Jahresplan, zu denen genau eine Vorlage passt, bekommen ihren Plan sofort; bestehende Pläne bleiben, wie sie sind.`}</p>
              </>
            ) : (
              <>
                <h2>{`Jahresplan ${einspielen.kalender.schuljahr} einspielen`}</h2>
                <p>{einspielText(einspielen)}</p>
                {einspielen.offen.length > 0 && <p className="fehler">{`Ohne passende Klasse (Bezeichnung wie in „Meine Klassen“?): ${einspielen.offen.join(', ')}`}</p>}
              </>
            )}
            <div className="reihe">
              <button type="button" className="f-knopf haupt" disabled={einspielen.art === 'reihe' && !einspielen.planId} onClick={() => void uebernehmen()}>
                Übernehmen
              </button>
              <button type="button" className="f-knopf" onClick={() => setEinspielen(null)}>
                Abbrechen
              </button>
            </div>
          </section>
        )}
        {eintraege === null && !fehler && <p className="hinweis">Jahresplanung wird geladen …</p>}
        {angebote.length > 0 && (
          <section className="jp-neu" aria-labelledby="jp-neu-titel">
            <h2 id="jp-neu-titel">Klassen ohne Jahresplan</h2>
            {angebote.some((a) => a.vorlagen.length > 0) && (
              <>
                <ul>
                  {angebote.filter((a) => a.vorlagen.length > 0).map((a) => <Angebotszeile key={a.klasse.id} angebot={a} beiUebernehmen={(p) => void uebernimm(a, p)} />)}
                </ul>
                <p className="jp-neu-hinweis">Übernommen werden die Reihen mit Stunden, Stichworten und Stunden der Bibliothek – keine Haken, Notizen oder Klausurtermine.</p>
              </>
            )}
            {angebote.some((a) => a.vorlagen.length === 0) && (
              <details className="jp-neu-weitere" open={!angebote.some((a) => a.vorlagen.length > 0)}>
                <summary>{`Ohne passenden Plan zum Übernehmen (${angebote.filter((a) => a.vorlagen.length === 0).length})`}</summary>
                <ul>
                  {angebote.filter((a) => a.vorlagen.length === 0).map((a) => <Angebotszeile key={a.klasse.id} angebot={a} beiUebernehmen={(p) => void uebernimm(a, p)} />)}
                </ul>
                <p className="jp-neu-hinweis">Ein leerer Plan bekommt seine Reihen unten über „Reihe hinzufügen“ oder über „Datei einspielen“.</p>
              </details>
            )}
          </section>
        )}
        {eintraege && eintraege.length === 0 && (
          <p className="hinweis">
            Noch kein Jahresplan. Claude erzeugt ihn als Datei <code>jahresplan-2026-27.json</code> aus Arbeitsplan, Kerncurriculum, Ferien und Stundenplan – hier über „Datei
            einspielen“ übernehmen.
          </p>
        )}
        {eintraege && eintraege.length > 0 && (
          <>
            <section aria-labelledby="jp-woche-titel">
              <div className="jp-wochenkopf">
                <h2 id="jp-woche-titel">
                  KW {isoWoche(montag)} · {kurz(montag)}–{kurz(plusTage(montag, 4))}
                </h2>
                <div className="reihe klein">
                  <button type="button" className="f-knopf" aria-label="Vorige Woche" onClick={() => setMontag(plusTage(montag, -7))}>
                    <Symbol name="links" />
                  </button>
                  {montag !== montagVon(heute) && (
                    <button type="button" className="f-knopf" onClick={() => setMontag(montagVon(heute))}>
                      Diese Woche
                    </button>
                  )}
                  <button type="button" className="f-knopf" aria-label="Nächste Woche" onClick={() => setMontag(plusTage(montag, 7))}>
                    <Symbol name="rechts" />
                  </button>
                </div>
              </div>
              {wechsel && <p className="hinweis jp-wechsel">Ab {kurz(wechsel.ab!)} gilt ein neuer Stundenplan aus dem Notenbuch – die Termine danach sind neu zugeordnet.</p>}
              {dieseWoche.length ? <ul className="jp-termine">{dieseWoche.map(terminZeile)}</ul> : <p className="hinweis">In dieser Woche keine Termine.</p>}
            </section>

            <section aria-labelledby="jp-band-titel">
              <h2 id="jp-band-titel">Jahresband</h2>
              <div className="jp-band-rahmen">
                {eintraege.map((e) => (
                  <Band key={e.plan.id} e={e} heute={heute} />
                ))}
              </div>
            </section>

            <section aria-labelledby="jp-reihen-titel">
              <h2 id="jp-reihen-titel">Reihen</h2>
              {eintraege.map((e) => (
                <Reihen key={e.plan.id} e={e} heute={heute} aendere={(f) => void aendere(e.plan.id, f)} bibliothek={bibliothek} fuellen={(v) => void fuellen(e.plan.id, v)} anpassen={() => void anpassen(e.plan.id)} />
              ))}
            </section>
            <p className="hinweis fuss">
              Ein Termin ist ein Platz im Stundenplan des Notenbuchs (meist eine Doppelstunde). Fällt einer aus, rücken alle Reihen nach. Vergangene Termine bleiben, wie sie waren
              {naechsterWechsel ? `; ab ${kurz(naechsterWechsel.ab!)} gilt ein neuer Stundenplan aus dem Notenbuch` : ''}. Mit Anmeldung und Notenbuch-Passwort gleicht sich die Jahresplanung verschlüsselt zwischen deinen Geräten ab (ohne die Stundenpläne – die kommen auf jedem Gerät aus dem Notenbuch).
            </p>
          </>
        )}
      </main>
    </div>
  )
}

const anzahl = (n: number, eins: string, mehr: string) => `${n} ${n === 1 ? eins : mehr}`
/** Zusammenfassung vor dem Einspielen */
function einspielText(e: Einspielergebnis): string {
  const k = e.kalender
  const kal = `Kalender ${kurz(k.von)}–${kurz(k.bis)} mit ${anzahl(k.ferien.length, 'Ferienabschnitt', 'Ferienabschnitten')} und ${anzahl(k.frei.length, 'freiem Tag', 'freien Tagen')}.`
  if (!e.plaene.length) return kal + (e.offen.length ? ' Keiner der Pläne passt zu einer deiner Klassen.' : ' Die Datei enthält nur den Kalender; Pläne kommen später aus den Schulvorlagen oder einer weiteren Datei.')
  const ersetzt = e.ersetzt ? ` – ${e.ersetzt === 1 ? 'einer ersetzt einen bisherigen Plan' : `${e.ersetzt} ersetzen bisherige Pläne`} (Ausfälle und Notizen bleiben)` : ''
  return `${kal} Pläne für ${anzahl(e.plaene.length, 'Klasse', 'Klassen')}${ersetzt}.`
}

/** Uhrzeit des Platzes am Tag aus dem gültigen Stundenplan, z. B. „07:45“ */
function planZeit(nb: AusNotenbuch, datum: string, platz: number): string {
  let gilt: AusNotenbuch['stundenplaene'][number] | null = null
  for (const p of nb.stundenplaene) if (p.ab === null || p.ab <= datum) gilt = p
  return gilt?.stunden[platz]?.von ?? ''
}

function Band({ e, heute }: { e: Eintrag; heute: string }) {
  const name = e.klasse ? klassenName(e.klasse) : 'Klasse fehlt'
  if (!e.rechnung)
    return (
      <div className="jp-band">
        <b className="jp-band-name">{name}</b>
        <p className="hinweis jp-band-leer">{!e.klasse ? 'Die Klasse gibt es auf diesem Gerät nicht.' : !e.klasse.herkunft ? 'Nur Klassen aus dem Notenbuch haben einen Stundenplan.' : 'Kalender fehlt.'}</p>
      </div>
    )
  const { kalender, zuteilung, plan } = e.rechnung
  const ws = wochen(kalender)
  const s = stand(plan, zuteilung, heute)
  const n = s.naechster
  const nr = n && reiheVonPlan(plan, n.reiheId)
  return (
    <div className="jp-band" style={{ ['--wochen' as string]: ws.length }}>
      <div className="jp-band-name">
        <b>{name}</b>
        <small>{n ? (nr ? `Stunde ${n.nr}/${n.von} ${nr.titel}` : 'Reserve') : zuteilung.length ? 'Schuljahr vorbei' : 'Nicht im Stundenplan des Notenbuchs'}</small>
      </div>
      <ol className="jp-wochen" aria-label={`Jahresband ${name}`}>
        {ws.map((w, i) => {
          const ende = plusTage(w.montag, 6)
          const drin = zuteilung.filter((z) => z.termin.datum >= w.montag && z.termin.datum <= ende)
          const monat = i === 0 || w.montag.slice(5, 7) !== ws[i - 1].montag.slice(5, 7) ? MONATE[Number(w.montag.slice(5, 7)) - 1] : ''
          const titel = `KW ${w.kw}${w.ferien ? ` – ${w.ferien}` : ''}${drin.length ? ': ' + drin.map((z) => (z.termin.status !== 'gehalten' ? 'fällt aus' : reiheVonPlan(plan, z.reiheId)?.titel ?? 'Reserve')).join(', ') : ''}`
          return (
            <li key={w.montag} className={'jp-woche' + (w.ferien ? ' ferien' : '') + (heute >= w.montag && heute <= ende ? ' jetzt' : '')} title={titel} data-monat={monat}>
              {drin.map((z) => {
                const r = reiheVonPlan(plan, z.reiheId)
                return <i key={z.termin.datum + z.termin.platz} className={z.termin.status !== 'gehalten' ? 'aus' : r ? '' : 'frei'} style={r && z.termin.status === 'gehalten' ? { background: r.farbe } : undefined} />
              })}
            </li>
          )
        })}
      </ol>
      <b className={'jp-bilanz' + (s.reserve < 0 ? ' rueckstand' : '')}>{s.reserve < 0 ? `${-s.reserve} fehlen` : `${s.reserve} Reserve`}</b>
    </div>
  )
}
/** Stunden der Reihe im gespeicherten Stand (zwei schnelle Tipps auf „+“ zählen beide) */
const stundenVon = (q: Jahresplan, r: Reihe) => q.reihen.find((x) => x.id === r.id)?.stunden ?? r.stunden
const reiheVonPlan = (p: Jahresplan, id: string | null | undefined): Reihe | undefined => (id ? p.reihen.find((r) => r.id === id) : undefined)

function Reihen({ e, heute, aendere, bibliothek, fuellen, anpassen }: {
  e: Eintrag; heute: string; aendere: (f: (p: Jahresplan) => Jahresplan) => void; bibliothek: readonly BibStunde[]
  fuellen: (vorlage: Jahresplan) => void; anpassen: () => void
}) {
  const [wahl, setWahl] = useState(0)
  const [anpassenFrage, setAnpassenFrage] = useState(false)
  const [loeschen, setLoeschen] = useState<string | null>(null)
  const [stundenOffen, setStundenOffen] = useState<string | null>(null)
  // Stunden aus Dateien (Z5): eine Datei für eine Stunde oder mehrere für die Reihe
  const einzeln = useRef<HTMLInputElement>(null)
  const mehrere = useRef<HTMLInputElement>(null)
  const ziel = useRef<{ reiheId: string; nr: number } | null>(null)
  const [vorschau, setVorschau] = useState<{ reiheId: string; stunden: { name: string; stunde: Stunde }[]; kaputt: string[]; ab: number } | null>(null)
  const [dateiStand, setDateiStand] = useState<{ reiheId: string; text: string; fehler?: boolean } | null>(null)
  const p = e.plan
  const angaben = { fach: p.fach, jahrgang: p.jahrgang }

  /** Stunden in die Bibliothek legen und ab Stunde `ab` der Reihe verknüpfen */
  async function uebernimmStunden(reiheId: string, ab: number, stunden: readonly Stunde[]) {
    setDateiStand({ reiheId, text: 'Wird übernommen …' })
    try {
      const ids: string[] = []
      for (const st of stunden) ids.push((await legeStundeInBibliothek(st, angaben)).id)
      aendere((q) => verknuepfeStunden(q, reiheId, ab, ids))
      setDateiStand({ reiheId, text: ids.length === 1 ? `„${stunden[0].titel}“ liegt in der Bibliothek und ist mit Stunde ${ab} verknüpft.` : `${ids.length} Stunden liegen in der Bibliothek und sind ab Stunde ${ab} verknüpft.` })
      void gleicheBibliothekAb().catch(() => undefined)
    } catch (err) {
      setDateiStand({ reiheId, text: err instanceof Error ? err.message : 'Das Übernehmen hat nicht geklappt.', fehler: true })
    }
  }
  async function einzelnGewaehlt(ev: ChangeEvent<HTMLInputElement>) {
    const d = ev.target.files?.[0]
    ev.target.value = ''
    const z = ziel.current
    if (!d || !z) return
    try {
      await uebernimmStunden(z.reiheId, z.nr, [await leseStundendatei(d)])
    } catch (err) {
      setDateiStand({ reiheId: z.reiheId, text: err instanceof Error ? err.message : 'Die Datei lässt sich nicht lesen.', fehler: true })
    }
  }
  async function mehrereGewaehlt(ev: ChangeEvent<HTMLInputElement>) {
    const liste = nachDateiname([...(ev.target.files ?? [])])
    ev.target.value = ''
    const z = ziel.current
    if (!liste.length || !z) return
    setDateiStand({ reiheId: z.reiheId, text: 'Dateien werden gelesen …' })
    const stunden: { name: string; stunde: Stunde }[] = []
    const kaputt: string[] = []
    for (const d of liste) {
      try {
        stunden.push({ name: d.name, stunde: await leseStundendatei(d) })
      } catch {
        kaputt.push(d.name)
      }
    }
    setDateiStand(null)
    setVorschau({ reiheId: z.reiheId, stunden, kaputt, ab: 1 })
  }

  const name = e.klasse ? klassenName(e.klasse) : 'Klasse fehlt'
  // Haken aus der Liste: am letzten gehaltenen Termin bis heute (meist heute)
  const hakTag = e.rechnung ? abhakDatum(e.rechnung.zuteilung, heute) : heute
  const s = e.rechnung ? stand(p, e.rechnung.zuteilung, heute) : null
  // Vorschlag „An Termine anpassen“: nur, wenn sich dabei etwas ändert
  const vorschlag = (() => {
    if (!e.rechnung || !p.reihen.length) return null
    const q = passeAnTermine(e.rechnung.plan, e.rechnung.zuteilung, heute)
    if (q === e.rechnung.plan) return null
    const offen = (x: Jahresplan) => x.reihen.reduce((sum, r) => sum + r.stunden - abgehakt(r), 0)
    const frei = e.rechnung.zuteilung.filter((z) => z.termin.status === 'gehalten' && z.termin.datum >= heute && !z.erledigt).length
    return {
      text: `Die offenen Stunden (${offen(e.rechnung.plan)}) werden auf die ${frei} freien Termine ab heute verteilt: danach ${offen(q)} Stunden, ${frei - offen(q)} bleiben als Puffer. Abgehaktes bleibt; Stichworte werden mitverteilt, neue Stunden haben noch keins.`,
    }
  })()
  // Stunden der Bibliothek zum Verknüpfen: zuerst die des Fachs; gibt es dort keine, alle
  const imFach = bibliothek.filter((b) => b.fach.trim().toLowerCase() === p.fach.trim().toLowerCase())
  const zurWahl = imFach.length ? imFach : bibliothek
  return (
    <details className="klassen-karte jp-reihen" open={p.reihen.length === 0 && e.vorlagen.length > 0 ? true : undefined}>
      <summary>
        <b>{name}</b> · {p.fach}
        {p.jahrgang ? `, Jahrgang ${p.jahrgang}` : ''}
        {p.niveau ? ` (${p.niveau})` : ''}
        {p.beginn ? ` · geplant ab ${kurz(p.beginn)}` : ''}
        {p.ende ? ` · bis ${kurz(p.ende)}` : ''} · {p.reihen.length} {p.reihen.length === 1 ? 'Reihe' : 'Reihen'}
        {s ? ` · ${s.geplant} von ${s.verfuegbar} Terminen geplant` : ''}
      </summary>
      <ol>
        {p.reihen.map((r, i) => (
          <li key={r.id} className={'jp-reihe' + (s?.passtNicht.includes(r.id) ? ' passt-nicht' : '')}>
            <select aria-label={`Farbe von ${r.titel}`} className="jp-farbe" value={r.farbe} style={{ background: r.farbe }} onChange={(ev) => {
              const farbe = ev.target.value
              aendere((q) => aendereReihe(q, r.id, { farbe }))
            }}>
              {[...new Set([r.farbe, ...PALETTE.map((f) => f.wert.toLowerCase())])].map((f) => (
                <option key={f} value={f}>
                  {PALETTE.find((x) => x.wert.toLowerCase() === f)?.name ?? f}
                </option>
              ))}
            </select>
            <input aria-label="Titel der Reihe" className="jp-titel" defaultValue={r.titel} maxLength={80} onBlur={(ev) => {
              const titel = ev.target.value
              if (titel.trim() !== r.titel) aendere((q) => aendereReihe(q, r.id, { titel }))
            }} />
            <span className="jp-stunden" role="group" aria-label={`Stunden von ${r.titel}`}>
              <button type="button" className="f-knopf" aria-label="Eine Stunde weniger" disabled={r.stunden <= 1} onClick={() => aendere((q) => aendereReihe(q, r.id, { stunden: stundenVon(q, r) - 1 }))}>
                −
              </button>
              <b title="abgehakt / geplant">
                {abgehakt(r) ? `${abgehakt(r)}/` : ''}
                {r.stunden}
              </b>
              <button type="button" className="f-knopf" aria-label="Eine Stunde mehr" disabled={r.stunden >= 200} onClick={() => aendere((q) => aendereReihe(q, r.id, { stunden: stundenVon(q, r) + 1 }))}>
                +
              </button>
            </span>
            <input aria-label={`KC-Bezug von ${r.titel}`} className="jp-kc" placeholder="KC, z. B. QP 1.1" defaultValue={r.kc.join(', ')} onBlur={(ev) => {
              const wert = ev.target.value
              if (wert !== r.kc.join(', ')) aendere((q) => aendereReihe(q, r.id, { kc: wert.split(',').map((x) => x.trim()).filter(Boolean) }))
            }} />
            <label className="jp-ab">
              frühestens
              <input type="date" value={r.ab ?? ''} onChange={(ev) => {
                const ab = ev.target.value
                aendere((q) => aendereReihe(q, r.id, { ab }))
              }} />
            </label>
            <span className="reihe klein">
              <button type="button" className="f-knopf" aria-expanded={stundenOffen === r.id} onClick={() => setStundenOffen(stundenOffen === r.id ? null : r.id)}>
                Stunden
              </button>
              <button type="button" className="f-knopf" aria-label={`${r.titel} früher`} disabled={i === 0} onClick={() => aendere((q) => verschiebeReihe(q, r.id, -1))}>
                <Symbol name="hoch" />
              </button>
              <button type="button" className="f-knopf" aria-label={`${r.titel} später`} disabled={i === p.reihen.length - 1} onClick={() => aendere((q) => verschiebeReihe(q, r.id, 1))}>
                <Symbol name="runter" />
              </button>
              {loeschen === r.id ? (
                <button type="button" className="f-knopf gefahr" onClick={() => aendere((q) => entferneReihe(q, r.id))}>
                  Wirklich entfernen
                </button>
              ) : (
                <button type="button" className="f-knopf" aria-label={`${r.titel} entfernen`} onClick={() => setLoeschen(r.id)}>
                  <Symbol name="schliessen" />
                </button>
              )}
            </span>
            {stundenOffen === r.id && (
              <div className="jp-dateien">
                <button
                  type="button"
                  className="f-knopf"
                  onClick={() => {
                    ziel.current = { reiheId: r.id, nr: 1 }
                    mehrere.current?.click()
                  }}
                >
                  Stunden aus Dateien …
                </button>
                <span className="hinweis">.lehrraum-Dateien, z. B. aus OneDrive – nach Dateinamen geordnet (01_…, 02_…)</span>
                {dateiStand?.reiheId === r.id && (
                  <p className={dateiStand.fehler ? 'fehler' : 'hinweis'} role="status">
                    {dateiStand.text}
                  </p>
                )}
              </div>
            )}
            {vorschau?.reiheId === r.id && (
              <section className="jp-vorschau" aria-label="Stunden aus Dateien">
                {vorschau.stunden.length > 0 ? (
                  <>
                    <label>
                      Ab Stunde{' '}
                      <select value={vorschau.ab} onChange={(ev) => setVorschau({ ...vorschau, ab: Number(ev.target.value) })}>
                        {Array.from({ length: r.stunden + 1 }, (_, j) => j + 1).map((n) => (
                          <option key={n} value={n}>
                            {n <= r.stunden ? n : `${n} (neu)`}
                          </option>
                        ))}
                      </select>
                    </label>
                    <ol>
                      {vorschau.stunden.map((x, j) => (
                        <li key={x.name}>
                          <b>Stunde {vorschau.ab + j}</b> ← {x.stunde.titel} <small>({x.name})</small>
                        </li>
                      ))}
                    </ol>
                    {vorschau.ab - 1 + vorschau.stunden.length > r.stunden && (
                      <p className="hinweis">Die Reihe bekommt {vorschau.ab - 1 + vorschau.stunden.length - r.stunden} Stunden mehr; alles Weitere rückt nach.</p>
                    )}
                  </>
                ) : (
                  <p className="fehler">Keine der Dateien ist eine Lehrraum-Stunde.</p>
                )}
                {vorschau.kaputt.length > 0 && <p className="fehler">Übergangen (keine Lehrraum-Stunde oder beschädigt): {vorschau.kaputt.join(', ')}</p>}
                <div className="reihe klein">
                  {vorschau.stunden.length > 0 && (
                    <button
                      type="button"
                      className="f-knopf haupt"
                      onClick={() => {
                        const v = vorschau
                        setVorschau(null)
                        void uebernimmStunden(v.reiheId, v.ab, v.stunden.map((x) => x.stunde))
                      }}
                    >
                      Übernehmen
                    </button>
                  )}
                  <button type="button" className="f-knopf" onClick={() => setVorschau(null)}>
                    Abbrechen
                  </button>
                </div>
              </section>
            )}
            {stundenOffen === r.id && (
              <ol className="jp-stundenliste" aria-label={`Stunden von ${r.titel} planen`}>
                {Array.from({ length: r.stunden }, (_, j) => {
                  const nr = j + 1
                  const bib = r.bibliothek?.[j] ?? ''
                  const fehlt = bib && !bibliothek.some((b) => b.id === bib)
                  const an = !!r.erledigt?.[j]
                  return (
                    <li key={nr} className={nr === ersteOffene(r) ? 'aktuell' : undefined}>
                      <input
                        type="checkbox"
                        className="jp-haken"
                        aria-label={`Stunde ${nr} abgehakt`}
                        checked={an}
                        onChange={() => aendere((q) => hakeAb(q, r.id, nr, an ? null : hakTag))}
                      />
                      <span className="jp-nr">{nr}.</span>
                      <input
                        key={r.stichworte[j] ?? ''}
                        aria-label={`Stichwort Stunde ${nr}`}
                        defaultValue={r.stichworte[j] ?? ''}
                        maxLength={120}
                        placeholder="Stichwort der Stunde"
                        onBlur={(ev) => {
                          const wert = ev.target.value
                          if (wert.trim() !== (r.stichworte[j] ?? '')) aendere((q) => setzeStunde(q, r.id, nr, { stichwort: wert }))
                        }}
                      />
                      <select aria-label={`Bibliothek Stunde ${nr}`} value={bib} onChange={(ev) => {
                          const wert = ev.target.value || null // sofort lesen: die gesteuerte Auswahl springt bis zum Speichern zurück
                          aendere((q) => setzeStunde(q, r.id, nr, { bibliothek: wert }))
                        }}>
                        <option value="">Keine Stunde aus der Bibliothek</option>
                        {fehlt && <option value={bib}>(gelöscht oder nicht auf diesem Gerät)</option>}
                        {zurWahl.map((b) => (
                          <option key={b.id} value={b.id}>
                            {b.titel}
                            {b.jahrgang ? ` (${b.jahrgang})` : ''}
                          </option>
                        ))}
                      </select>
                      <button
                        type="button"
                        className="f-knopf"
                        aria-label={`Datei für Stunde ${nr}`}
                        title="Eine .lehrraum-Datei in die Bibliothek legen und mit dieser Stunde verknüpfen"
                        onClick={() => {
                          ziel.current = { reiheId: r.id, nr }
                          einzeln.current?.click()
                        }}
                      >
                        Datei …
                      </button>
                    </li>
                  )
                })}
              </ol>
            )}
          </li>
        ))}
      </ol>
      {p.reihen.length === 0 && e.vorlagen.length > 0 && (
        <div className="jp-fuellen">
          <p>Noch keine Reihen. Übernimm sie aus einer Vorlage – oder lege sie unten selbst an.</p>
          <div className="jp-fuellen-zeile">
            {e.vorlagen.length > 1 ? (
              <select aria-label={`Vorlage für ${name}`} value={wahl} onChange={(ev) => setWahl(Number(ev.target.value))}>
                {e.vorlagen.map((v, i) => <option key={v.plan.id} value={i}>{v.name}</option>)}
              </select>
            ) : (
              <span>{e.vorlagen[0].name}</span>
            )}
            <button type="button" className="f-knopf" onClick={() => fuellen((e.vorlagen[wahl] ?? e.vorlagen[0]).plan)}>
              Reihen übernehmen
            </button>
          </div>
        </div>
      )}
      {/* ohne `accept`: am iPad wären .lehrraum-Dateien sonst ausgegraut (unbekannte Endung); erkannt wird am Inhalt */}
      <input ref={einzeln} type="file" hidden data-testid="stunde-datei" onChange={(ev) => void einzelnGewaehlt(ev)} />
      <input ref={mehrere} type="file" multiple hidden data-testid="stunden-dateien" onChange={(ev) => void mehrereGewaehlt(ev)} />
      <button type="button" className="f-knopf" onClick={() => aendere((q) => neueReihe(q, neueId(), PALETTE[q.reihen.length % PALETTE.length].wert.toLowerCase()))}>
        <Symbol name="plus" /> Reihe hinzufügen
      </button>
      {s && s.passtNicht.length > 0 && <p className="fehler">Nicht ganz untergebracht: {s.passtNicht.map((id) => p.reihen.find((r) => r.id === id)?.titel).join(', ')}.</p>}
      {vorschlag && (
        <div className="jp-anpassen">
          {anpassenFrage ? (
            <>
              <p>{vorschlag.text}</p>
              <span className="reihe klein">
                <button type="button" className="f-knopf" onClick={() => { setAnpassenFrage(false); anpassen() }}>
                  Anpassen
                </button>
                <button type="button" className="f-knopf" onClick={() => setAnpassenFrage(false)}>
                  Abbrechen
                </button>
              </span>
            </>
          ) : (
            <button type="button" className="f-knopf" onClick={() => setAnpassenFrage(true)}>
              An Termine anpassen …
            </button>
          )}
        </div>
      )}
    </details>
  )
}

/** Eine Klasse ohne Plan: passende Pläne zur Wahl, „Übernehmen“ legt den neuen Plan an */
function Angebotszeile({ angebot, beiUebernehmen }: { angebot: Angebot; beiUebernehmen: (p: Jahresplan | null) => void }) {
  const [wahl, setWahl] = useState(0)
  const name = klassenName(angebot.klasse)
  const n = angebot.vorlagen.length
  if (n === 0)
    return (
      <li>
        <span className="jp-neu-text"><b>{name}</b></span>
        <button type="button" className="f-knopf" aria-label={`Leeren Plan für ${name} anlegen`} onClick={() => beiUebernehmen(null)}>
          Leeren Plan anlegen
        </button>
      </li>
    )
  // letzte Wahl = leerer Plan
  const vorlage = wahl < n ? angebot.vorlagen[wahl] : null
  return (
    <li>
      <span className="jp-neu-text">
        <b>{name}</b>
        {' – Plan übernehmen von'}
      </span>
      <select aria-label={`Plan für ${name}`} value={wahl} onChange={(e) => setWahl(Number(e.target.value))}>
        {angebot.vorlagen.map((v, i) => <option key={v.plan.id} value={i}>{v.name}</option>)}
        <option value={n}>keinem – leerer Plan</option>
      </select>
      <button type="button" className="f-knopf haupt" aria-label={`Plan für ${name} übernehmen`} onClick={() => beiUebernehmen(vorlage ? vorlage.plan : null)}>
        {vorlage ? 'Übernehmen' : 'Anlegen'}
      </button>
    </li>
  )
}
