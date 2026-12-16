// Zeitstrahl der Jahresplanung über der Tafel einer Klasse (SPEC-zeitstrahl, Etappe Z1). Wird mit dem Knopf
// „Jahresplan“ in der Kopfzeile ein- und ausgeblendet. Zeigt das Schuljahr von links nach rechts (je Doppelstunde ein
// Kästchen in der Farbe der Reihe, Ferien als Lücke) und „Du bist hier“. Notizen nur nach einem Tipp (Beamer).
// Verändert die Tafel nie selbst: „Auf die Tafel“ reicht die Bibliotheksstunde an die Tafel weiter.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { markiere, nimmVerlaengerungZurueck, standOptionen, verlaengere, type Jahresplan, type Kalender, type Zuteilung } from '../kern/jahresplan.ts'
import type { Klasse } from '../kern/klassen.ts'
import type { BibStunde } from '../kern/bibliothek.ts'
import { abschnitte, beschriftung, heuteISO, hierIndex, planFuer, strahl, type Strahlteil } from '../kern/zeitstrahl.ts'
import { ladeBibliothekLokal } from '../speicher/datenbank.ts'
import { ladeAusNotenbuch, ladeJahresplaene, ladeKalender, rechne, setzeStandGespeichert, speichereJahresplan, type AusNotenbuch } from '../speicher/jahresplan.ts'
import Standwahl from '../jahresplan/Standwahl.tsx'
import { gleicheJahresplanAb } from '../speicher/jahresplanabgleich.ts'
import { useSchliessenDraussen } from './handballen.ts'
import { Symbol } from '../ui/Symbol.tsx'
import './zeitstrahl.css'

type Daten =
  | { art: 'laedt' }
  | { art: 'kein-plan' }
  | { art: 'kein-stundenplan' }
  | { art: 'fehler' }
  | { art: 'da'; plan: Jahresplan; kalender: Kalender; zuteilung: Zuteilung[]; nb: AusNotenbuch }

const TAGE = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa']
const kurz = (d: string) => `${d.slice(8, 10)}.${d.slice(5, 7)}.`
const tag = (d: string) => TAGE[new Date(d + 'T12:00:00').getDay()]
const platzName = (p: number) => `${2 * p + 1}./${2 * p + 2}.`
function uhrzeit(nb: AusNotenbuch, datum: string, platz: number): string {
  let gilt: AusNotenbuch['stundenplaene'][number] | null = null
  for (const p of nb.stundenplaene) if (p.ab === null || p.ab <= datum) gilt = p
  return gilt?.stunden[platz]?.von ?? ''
}

/** Plan der Klasse laden und rechnen (mit Einfrieren wie auf der Seite „Jahresplanung“) */
async function ladeFuer(klasse: Klasse, heute: string): Promise<Daten> {
  const plaene = (await ladeJahresplaene()).filter((p) => p.klasseId === klasse.id)
  const mitKalender = (await Promise.all(plaene.map(async (plan) => ({ plan, kalender: await ladeKalender(plan.schuljahr) })))).flatMap((x) =>
    x.kalender ? [{ plan: x.plan, kalender: x.kalender }] : [],
  )
  const wahl = planFuer(mitKalender, heute)
  if (!wahl) return { art: 'kein-plan' }
  const nb = await ladeAusNotenbuch()
  if (!nb.stundenplaene.length || !klasse.herkunft) return { art: 'kein-stundenplan' }
  const r = await rechne(wahl.plan, heute, klasse)
  if (!r) return { art: 'kein-stundenplan' }
  return { art: 'da', plan: r.plan, kalender: r.kalender, zuteilung: r.zuteilung, nb }
}

type Props = {
  klasse: Klasse
  /** Bibliotheksstunde auf die Tafel (als neue Seiten, rückgängig zu machen) */
  beiStunde: (s: BibStunde) => void
}

export function Zeitstrahl({ klasse, beiStunde }: Props) {
  const [heute, setHeute] = useState(heuteISO)
  const [daten, setDaten] = useState<Daten>({ art: 'laedt' })
  const [bibliothek, setBibliothek] = useState<BibStunde[]>([])
  const [gewaehlt, setGewaehlt] = useState<{ i: number; x: number } | null>(null)
  const [fehler, setFehler] = useState('')
  const [standOffen, setStandOffen] = useState(false)
  const [lage, setLage] = useState<{ left: number; top: number } | null>(null)
  const wurzel = useRef<HTMLDivElement>(null)
  const band = useRef<HTMLDivElement>(null)
  const karte = useRef<HTMLDivElement>(null)
  const lebt = useRef(true)
  const kette = useRef<Promise<unknown>>(Promise.resolve())
  const ausgerichtet = useRef(false)

  // Laden und Speichern nacheinander (wie auf der Seite): ein älteres Rechnen überschreibt keine neuere Änderung
  function inReihe(fn: () => Promise<void>) {
    const n = kette.current.then(fn, fn)
    kette.current = n.catch(() => undefined)
    return n
  }
  const laden = () => inReihe(ladenJetzt)
  async function ladenJetzt() {
    const h = heuteISO()
    try {
      const d = await ladeFuer(klasse, h)
      const bib = await ladeBibliothekLokal().catch(() => [])
      if (!lebt.current) return
      setHeute(h)
      setDaten(d)
      setBibliothek(bib.filter((b) => !b.geloescht))
    } catch {
      if (lebt.current) setDaten({ art: 'fehler' })
    }
  }

  /** Mit den anderen Geräten abgleichen; kam etwas Neues, neu laden */
  const abgleichen = () =>
    inReihe(async () => {
      if (!lebt.current) return
      const r = await gleicheJahresplanAb()
      if (r.art === 'ueberall' && r.geaendert && lebt.current) await ladenJetzt()
    })

  useEffect(() => {
    lebt.current = true
    ausgerichtet.current = false
    void laden()
    void abgleichen()
    const sichtbar = () => {
      if (document.visibilityState !== 'visible') return
      void laden()
      void abgleichen()
    }
    document.addEventListener('visibilitychange', sichtbar)
    return () => {
      lebt.current = false
      document.removeEventListener('visibilitychange', sichtbar)
    }
  }, [klasse.id])

  const teile: Strahlteil[] = daten.art === 'da' ? strahl(daten.kalender, daten.zuteilung) : []
  const hier = hierIndex(teile, heute)

  // Beim ersten Anzeigen „heute“ etwa ein Drittel von links
  useEffect(() => {
    if (daten.art !== 'da' || ausgerichtet.current || !band.current) return
    ausgerichtet.current = true
    const el = band.current.querySelector<HTMLElement>('[data-hier]')
    if (el) band.current.scrollLeft = Math.max(0, el.offsetLeft - band.current.clientWidth / 3)
  }, [daten])

  // Mausrad senkrecht → waagerecht (Finger und Trackpad rollen ohnehin waagerecht)
  useEffect(() => {
    const b = band.current
    if (!b) return
    const rad = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return
      e.preventDefault()
      b.scrollLeft += e.deltaY
    }
    b.addEventListener('wheel', rad, { passive: false })
    return () => b.removeEventListener('wheel', rad)
  }, [daten.art])

  useSchliessenDraussen(!!gewaehlt, () => [karte.current, band.current], () => setGewaehlt(null))

  function waehle(i: number, el: HTMLElement) {
    setStandOffen(false)
    if (gewaehlt?.i === i) return setGewaehlt(null)
    const w = wurzel.current?.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    setGewaehlt({ i, x: w ? r.left - w.left + r.width / 2 : 0 })
  }

  /** Änderung am frisch geladenen Plan speichern, danach neu rechnen */
  function aendere(f: (p: Jahresplan) => Jahresplan) {
    if (daten.art !== 'da') return
    const id = daten.plan.id
    setFehler('')
    void inReihe(async () => {
      try {
        const aktuell = (await ladeJahresplaene()).find((p) => p.id === id)
        if (aktuell) await speichereJahresplan(f(aktuell))
      } catch {
        if (lebt.current) setFehler('Das Speichern hat nicht geklappt.')
      }
    })
      .then(laden)
      .then(abgleichen)
  }
  /** „Wir sind bei …“: am frisch gelesenen Plan setzen, danach neu rechnen und abgleichen */
  function setzeStandHier(z: Zuteilung, reiheId: string, nr: number) {
    if (daten.art !== 'da') return
    const id = daten.plan.id
    setFehler('')
    void inReihe(async () => {
      try {
        const ok = await setzeStandGespeichert(id, z.termin.datum, z.termin.platz, reiheId, nr, heuteISO(), klasse)
        if (!ok && lebt.current) setFehler('Das ging hier nicht mehr – bitte noch einmal wählen.')
        else if (lebt.current) setStandOffen(false)
      } catch {
        if (lebt.current) setFehler('Das Speichern hat nicht geklappt.')
      }
    })
      .then(laden)
      .then(abgleichen)
  }
  function schalteAusfall(z: Zuteilung) {
    const aus = z.termin.status !== 'ausgefallen'
    aendere((p) => markiere(p, z.termin.datum, z.termin.platz, aus))
  }
  function schalteFertig(z: Zuteilung) {
    const { datum, platz, verlaengert } = z.termin
    const reiheId = z.reiheId
    if (!reiheId && !verlaengert) return
    aendere((p) => (verlaengert ? nimmVerlaengerungZurueck(p, datum, platz) : verlaengere(p, datum, platz, reiheId!, z.nr)))
  }

  // ---------- Anzeige ----------
  let inhalt
  if (daten.art === 'laedt') inhalt = <p className="zs-hinweis">Jahresplan wird geladen …</p>
  else if (daten.art === 'fehler') inhalt = <p className="zs-hinweis">Der Speicher dieses Geräts lässt sich nicht lesen.</p>
  else if (daten.art === 'kein-plan')
    inhalt = (
      <p className="zs-hinweis">
        Für diese Klasse gibt es noch keinen Jahresplan. <a href="#/jahresplan">Jahresplanung öffnen</a>
      </p>
    )
  else if (daten.art === 'kein-stundenplan')
    inhalt = (
      <p className="zs-hinweis">
        Kein Stundenplan aus dem Notenbuch – in <a href="#/klassen">„Meine Klassen“</a> abgleichen.
      </p>
    )
  else {
    const { plan } = daten
    const reihe = (id: string | null) => (id ? plan.reihen.find((r) => r.id === id) : undefined)
    const starts = new Map(abschnitte(teile).map((a) => [a.von, a]))
    const hierTeil = teile[hier]
    const kasten = (t: Strahlteil, i: number) => {
      if (t.art === 'ferien')
        return <span key={'f' + i} className="zs-ferien" title={`${t.titel} (${kurz(t.von)}–${kurz(t.bis)})`} aria-label={`${t.titel}, ${kurz(t.von)} bis ${kurz(t.bis)}`} />
      const z = t.z
      const r = reihe(z.reiheId)
      const status = z.termin.status
      const name = ['zs-kasten', status !== 'gehalten' ? status : r ? 'reihe' : 'reserve', z.termin.datum < heute ? 'vorbei' : '', i === hier ? 'hier' : '', gewaehlt?.i === i ? 'gewaehlt' : '']
        .filter(Boolean)
        .join(' ')
      return (
        <button
          key={'t' + i}
          type="button"
          className={name}
          style={status === 'gehalten' && r ? { background: r.farbe } : undefined}
          aria-label={`${tag(z.termin.datum)} ${kurz(z.termin.datum)}, ${platzName(z.termin.platz)} Stunde: ${beschriftung(plan, z)}`}
          aria-current={i === hier ? 'step' : undefined}
          aria-expanded={gewaehlt?.i === i}
          data-hier={i === hier ? '' : undefined}
          onClick={(e) => waehle(i, e.currentTarget)}
        >
          {t.monat && <small>{t.monat}</small>}
          <span>{status === 'gehalten' && r ? z.nr : status === 'klausur' ? 'K' : ''}</span>
        </button>
      )
    }
    const elemente = []
    for (let i = 0; i < teile.length; i++) {
      const a = starts.get(i)
      if (!a) {
        elemente.push(kasten(teile[i], i))
        continue
      }
      const r = reihe(a.reiheId)
      elemente.push(
        <div key={'a' + i} className="zs-abschnitt">
          <span className="zs-titel" title={r?.titel ?? 'Reserve'}>
            {r?.titel ?? 'Reserve'}
          </span>
          <div className="zs-reihe">{teile.slice(a.von, a.bis + 1).map((t, j) => kasten(t, a.von + j))}</div>
        </div>,
      )
      i = a.bis
    }
    inhalt = (
      <>
        <p className="zs-stand" aria-live="polite">
          <b>{hierTeil?.art === 'termin' && hierTeil.z.termin.datum === heute ? 'Heute' : hierTeil?.art === 'termin' ? `${tag(hierTeil.z.termin.datum)} ${kurz(hierTeil.z.termin.datum)}` : 'Schuljahr vorbei'}</b>
          {hierTeil?.art === 'termin' && <span>{beschriftung(plan, hierTeil.z)}</span>}
        </p>
        <div className="zs-band" ref={band} role="group" aria-label="Doppelstunden des Schuljahrs">
          {elemente}
        </div>
      </>
    )
  }

  const g = gewaehlt && daten.art === 'da' ? teile[gewaehlt.i] : undefined
  const gz = g?.art === 'termin' ? g.z : null
  const bib = gz?.bibliothek ? bibliothek.find((b) => b.id === gz.bibliothek) : undefined
  const zeit = gz && daten.art === 'da' ? uhrzeit(daten.nb, gz.termin.datum, gz.termin.platz) : ''
  const standI = gz && daten.art === 'da' ? daten.zuteilung.indexOf(gz) : -1
  const standGeht = standI >= 0 && daten.art === 'da' && standOptionen(daten.plan, daten.zuteilung, standI).length > 0
  const kartenSchluessel = gz ? `${gewaehlt?.i}|${standOffen}|${fehler}` : ''

  // Karte ganz ins Fenster stellen: unter den Streifen, wenn sie dort passt, sonst so weit nach oben wie nötig
  useLayoutEffect(() => {
    if (!kartenSchluessel) return
    const stelle = () => {
      const w = wurzel.current
      const k = karte.current
      if (!w || !k || !gewaehlt) return
      const wr = w.getBoundingClientRect()
      const rand = 8
      const hoehe = k.offsetHeight
      const breite = k.offsetWidth
      const unten = window.innerHeight - rand
      const oben = Math.max(rand, Math.min(wr.bottom + rand, unten - hoehe))
      const links = Math.max(rand, Math.min(wr.left + gewaehlt.x - breite / 2, window.innerWidth - breite - rand))
      setLage((l) => (l && l.left === links - wr.left && l.top === oben - wr.top ? l : { left: links - wr.left, top: oben - wr.top }))
    }
    stelle()
    window.addEventListener('resize', stelle)
    return () => window.removeEventListener('resize', stelle)
  }, [kartenSchluessel, gewaehlt])

  const aenderbar = !!gz && !gz.termin.eingefroren && gz.termin.datum >= heute && !gz.termin.sonder && gz.termin.status !== 'klausur'

  return (
    <div className="zeitstrahl" ref={wurzel} role="region" aria-label="Jahresplan">
      {inhalt}
      {gz && daten.art === 'da' && (
        <div
          className={`zs-karte${standOffen && standGeht ? ' mit-stand' : ''}`}
          ref={karte}
          role="dialog"
          aria-label="Doppelstunde"
          style={lage ? { left: lage.left, top: lage.top } : { left: `clamp(0.5rem, calc(${gewaehlt!.x}px - 10rem), calc(100% - 20.5rem))` }}
        >
          <p className="zs-wann">
            {tag(gz.termin.datum)} {kurz(gz.termin.datum)} · {platzName(gz.termin.platz)} Stunde{zeit ? ` · ${zeit}` : ''}
          </p>
          <p className="zs-was">{beschriftung(daten.plan, gz)}</p>
          {gz.termin.notiz && <p className="zs-notiz">Notiz: {gz.termin.notiz}</p>}
          {gz.bibliothek && <p className="zs-bib">{bib ? `Stunde: ${bib.titel}` : 'Verknüpfte Stunde fehlt auf diesem Gerät.'}</p>}
          {fehler && <p className="fehler">{fehler}</p>}
          {!(standGeht && standOffen) && ( // beim Einstellen des Stands nur dieses Formular: die Karte bleibt niedrig
          <div className="zs-knoepfe">
            {bib && gz.termin.status === 'gehalten' && (
              <button
                type="button"
                className="f-knopf haupt"
                onClick={() => {
                  setGewaehlt(null)
                  beiStunde(bib)
                }}
              >
                <Symbol name="buch" /> Auf die Tafel
              </button>
            )}
            {aenderbar && !gz.termin.verlaengert && (
              <button type="button" className="f-knopf" onClick={() => schalteAusfall(gz)}>
                {gz.termin.status === 'ausgefallen' ? 'Findet statt' : 'Fällt aus'}
              </button>
            )}
            {aenderbar && gz.termin.datum === heute && gz.termin.status === 'gehalten' && (gz.reiheId || gz.termin.verlaengert) && (
              <button type="button" className="f-knopf" onClick={() => schalteFertig(gz)} title={gz.termin.verlaengert ? 'Die Fortsetzung wieder herausnehmen' : 'Die Stunde wird beim nächsten Termin fortgesetzt; alles Weitere rückt nach'}>
                {gz.termin.verlaengert ? 'Doch fertig' : 'Nicht fertig'}
              </button>
            )}
            {standGeht && !standOffen && (
              <button type="button" className="f-knopf" onClick={() => setStandOffen(true)} title="Reihe und Stunde einstellen, an der du wirklich stehst">
                Wir sind bei …
              </button>
            )}
            <a className="f-knopf" href="#/jahresplan">
              Jahresplanung
            </a>
          </div>
          )}
          {standGeht && standOffen && daten.art === 'da' && (
            <Standwahl key={`${gz.termin.datum}|${gz.termin.platz}`} plan={daten.plan} zuteilung={daten.zuteilung} index={standI} beiWahl={(r, n) => setzeStandHier(gz, r, n)} abbrechen={() => setStandOffen(false)} />
          )}
        </div>
      )}
    </div>
  )
}
