// Zeitstrahl der Jahresplanung über der Tafel einer Klasse (SPEC-zeitstrahl, Etappe Z1). Wird mit dem Knopf
// „Jahresplan“ in der Kopfzeile ein- und ausgeblendet. Zeigt das Schuljahr von links nach rechts (je Doppelstunde ein
// Kästchen in der Farbe der Reihe, Ferien als Lücke) und „Du bist hier“. Notizen nur nach einem Tipp (Beamer).
// Verändert die Tafel nie selbst: „Auf die Tafel“ reicht die Bibliotheksstunde an die Tafel weiter.
// In der Karte einer Doppelstunde werden die Stunden der Reihe abgehakt (Z6); die erste offene ist die aktuelle.
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { abgehakt, abhakDatum, aktuelleReihe, ersteOffene, hakeAb, laufendesSchuljahr, markiere, vorlagenFuer, type Jahresplan, type Kalender, type Zuteilung } from '../kern/jahresplan.ts'
import { klassenName, type Klasse } from '../kern/klassen.ts'
import type { BibStunde } from '../kern/bibliothek.ts'
import { abschnitte, beschriftung, heuteISO, hierIndex, planFuer, strahl, type Strahlteil } from '../kern/zeitstrahl.ts'
import { ladeBibliothekLokal } from '../speicher/datenbank.ts'
import { ladeAlleKalender, ladeAusNotenbuch, ladeJahresplaene, legePlaeneAusVorlagenAn, ladeSchulvorlagen, merkeThemen, ladeKalender, rechne, speichereJahresplan, type AusNotenbuch } from '../speicher/jahresplan.ts'
import { gleicheJahresplanAb } from '../speicher/jahresplanabgleich.ts'
import { useSchliessenDraussen } from './handballen.ts'
import { passendeSchulvorlagen } from '../kern/schulvorlage.ts'
import { Symbol } from '../ui/Symbol.tsx'
import './zeitstrahl.css'

type Daten =
  | { art: 'laedt' }
  | { art: 'kein-plan'; vorlage: boolean }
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
  await legePlaeneAusVorlagenAn(heute) // neue Klasse mit genau einer passenden Schulvorlage (Z8)
  const alle = await ladeJahresplaene()
  const plaene = alle.filter((p) => p.klasseId === klasse.id)
  const mitKalender = (await Promise.all(plaene.map(async (plan) => ({ plan, kalender: await ladeKalender(plan.schuljahr) })))).flatMap((x) =>
    x.kalender ? [{ plan: x.plan, kalender: x.kalender }] : [],
  )
  const wahl = planFuer(mitKalender, heute)
  if (!wahl) {
    const schuljahr = laufendesSchuljahr(await ladeAlleKalender(), heute)
    const vorlage = !!schuljahr && (vorlagenFuer(klasse, alle, schuljahr).length > 0 || passendeSchulvorlagen(klasse, await ladeSchulvorlagen()).length > 0)
    return { art: 'kein-plan', vorlage }
  }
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
  /** gewählte Doppelstunde; `reiheId`: Reihe, deren Stunden die Karte zum Abhaken zeigt (fest, solange die Karte offen ist) */
  const [gewaehlt, setGewaehlt] = useState<{ i: number; x: number; reiheId: string | null } | null>(null)
  /** erste Zeile der Abhakliste (0 = Stunde 1); null = um die passende Stunde herum */
  const [fenster, setFenster] = useState<number | null>(null)
  /** Zeilen der Abhakliste: so viele, wie neben dem Rest der Karte ins Fenster passen (gemessen, 1–6) */
  const [zeilen, setZeilen] = useState(6)
  const [, setGroesse] = useState(0)
  const [fehler, setFehler] = useState('')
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
      void merkeThemen(h).catch(() => undefined) // Thema der Stunde für die Startseite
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
    setFenster(null)
    if (gewaehlt?.i === i) return setGewaehlt(null)
    const w = wurzel.current?.getBoundingClientRect()
    const r = el.getBoundingClientRect()
    const t = teile[i]
    const plan = daten.art === 'da' ? daten.plan : null
    const reiheId = (t?.art === 'termin' ? t.z.reiheId : null) ?? (plan ? (aktuelleReihe(plan) ?? plan.reihen[plan.reihen.length - 1])?.id ?? null : null)
    setGewaehlt({ i, x: w ? r.left - w.left + r.width / 2 : 0, reiheId })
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
  function schalteAusfall(z: Zuteilung) {
    const aus = z.termin.status !== 'ausgefallen'
    aendere((p) => markiere(p, z.termin.datum, z.termin.platz, aus))
  }
  /** Stunde `nr` abhaken bzw. den Haken wegnehmen; Tag: der der gewählten Doppelstunde, bei einer künftigen der letzte bis heute */
  function schalteHaken(z: Zuteilung, reiheId: string, nr: number, an: boolean) {
    if (daten.art !== 'da') return
    const datum = z.termin.datum <= heute ? z.termin.datum : abhakDatum(daten.zuteilung, heute)
    aendere((p) => hakeAb(p, reiheId, nr, an ? datum : null))
  }

  // ---------- Anzeige ----------
  let inhalt
  if (daten.art === 'laedt') inhalt = <p className="zs-hinweis">Jahresplan wird geladen …</p>
  else if (daten.art === 'fehler') inhalt = <p className="zs-hinweis">Der Speicher dieses Geräts lässt sich nicht lesen.</p>
  else if (daten.art === 'kein-plan')
    inhalt = (
      <p className="zs-hinweis">
        Für diese Klasse gibt es noch keinen Jahresplan.{daten.vorlage ? ' Den Plan einer passenden Klasse kannst du in der Jahresplanung übernehmen.' : ''}{' '}
        <a href="#/jahresplan">Jahresplanung öffnen</a>
      </p>
    )
  else if (daten.art === 'kein-stundenplan')
    inhalt = (
      <p className="zs-hinweis">
        Kein Stundenplan aus dem Notenbuch – in <a href="#/klassen">„Meine Klassen“</a> abgleichen.
      </p>
    )
  else if (!teile.length)
    inhalt = (
      <p className="zs-hinweis">
        {klassenName(klasse)} steht im Stundenplan des Notenbuchs an keinem Schultag bis zum Schuljahresende. Trag die Stunden dort ein und gleiche in{' '}
        <a href="#/klassen">„Meine Klassen“</a> ab – dann erscheinen sie hier.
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
          <span className="zs-titel" title={r?.titel ?? (a.leer ? 'nichts abgehakt' : 'Reserve')}>
            {r?.titel ?? (a.leer ? 'nichts abgehakt' : 'Reserve')}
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
  const listeReihe = gz && daten.art === 'da' && gewaehlt?.reiheId ? daten.plan.reihen.find((r) => r.id === gewaehlt.reiheId) : undefined
  const fokus = listeReihe ? (gz?.reiheId === listeReihe.id ? gz.nr : ersteOffene(listeReihe) || listeReihe.stunden) : 1
  const maxStart = listeReihe ? Math.max(0, listeReihe.stunden - zeilen) : 0
  const start = Math.min(maxStart, Math.max(0, fenster ?? fokus - 1 - Math.floor((zeilen - 1) / 2)))

  useEffect(() => {
    const groesse = () => setGroesse((n) => n + 1)
    window.addEventListener('resize', groesse)
    return () => window.removeEventListener('resize', groesse)
  }, [])

  // Karte ganz ins Fenster stellen: unter den Streifen, wenn sie dort passt, sonst so weit nach oben wie nötig
  useLayoutEffect(() => {
    const w = wurzel.current
    const k = karte.current
    if (!w || !k || !gewaehlt) return
    const wr = w.getBoundingClientRect()
    const rand = 8
    // Zeilen der Liste: je 56 px, so viele wie neben dem Rest der Karte passen
    const ol = k.querySelector('.zs-haken ol')
    if (ol instanceof HTMLElement) {
      const rest = k.scrollHeight - ol.offsetHeight // scrollHeight: auch wenn die Karte gerade gekappt ist
      const passt = Math.max(1, Math.min(6, Math.floor((window.innerHeight - 2 * rand - rest) / 56)))
      if (passt !== zeilen) return setZeilen(passt)
    }
    const oben = Math.max(rand, Math.min(wr.bottom + rand, window.innerHeight - rand - k.offsetHeight))
    const links = Math.max(rand, Math.min(wr.left + gewaehlt.x - k.offsetWidth / 2, window.innerWidth - k.offsetWidth - rand))
    const l = { left: Math.round(links - wr.left), top: Math.round(oben - wr.top) }
    if (!lage || lage.left !== l.left || lage.top !== l.top) setLage(l)
  })

  const aenderbar = !!gz && !gz.termin.eingefroren && gz.termin.datum >= heute && !gz.termin.sonder && gz.termin.status !== 'klausur'

  return (
    <div className="zeitstrahl" ref={wurzel} role="region" aria-label="Jahresplan">
      {inhalt}
      {gz && daten.art === 'da' && (
        <div
          className="zs-karte"
          ref={karte}
          role="dialog"
          aria-label="Doppelstunde"
          style={lage ? { left: lage.left, top: lage.top } : { left: `clamp(0.5rem, calc(${gewaehlt!.x}px - 11rem), calc(100% - 22.5rem))` }}
        >
          <p className="zs-wann">
            {tag(gz.termin.datum)} {kurz(gz.termin.datum)} · {platzName(gz.termin.platz)} Stunde{zeit ? ` · ${zeit}` : ''}
          </p>
          <p className="zs-was">{beschriftung(daten.plan, gz)}</p>
          {gz.termin.notiz && <p className="zs-notiz">Notiz: {gz.termin.notiz}</p>}
          {gz.bibliothek && <p className="zs-bib">{bib ? `Stunde: ${bib.titel}` : 'Verknüpfte Stunde fehlt auf diesem Gerät.'}</p>}
          {fehler && <p className="fehler">{fehler}</p>}
          {listeReihe && gz.termin.status === 'gehalten' && (
            <section className="zs-haken" aria-label={`Stunden von ${listeReihe.titel} abhaken`}>
              <div className="zs-haken-kopf">
                <span title={listeReihe.titel}>
                  <b>
                    {abgehakt(listeReihe)} von {listeReihe.stunden} abgehakt
                  </b>{' '}
                  · {listeReihe.titel}
                </span>
                {listeReihe.stunden > zeilen && (
                  <>
                    <button type="button" className="f-knopf" aria-label="Frühere Stunden" disabled={start === 0} onClick={() => setFenster(Math.max(0, start - zeilen))}>
                      <Symbol name="hoch" />
                    </button>
                    <button type="button" className="f-knopf" aria-label="Weitere Stunden" disabled={start >= maxStart} onClick={() => setFenster(Math.min(maxStart, start + zeilen))}>
                      <Symbol name="runter" />
                    </button>
                  </>
                )}
              </div>
              <ol start={start + 1}>
                {Array.from({ length: Math.min(zeilen, listeReihe.stunden - start) }, (_, j) => {
                  const nr = start + j + 1
                  const an = !!listeReihe.erledigt?.[nr - 1]
                  const stichwort = listeReihe.stichworte[nr - 1]
                  const aktuell = nr === ersteOffene(listeReihe)
                  return (
                    <li key={nr} className={(an ? 'erledigt' : '') + (aktuell ? ' aktuell' : '')}>
                      <label>
                        <input type="checkbox" checked={an} onChange={() => schalteHaken(gz, listeReihe.id, nr, !an)} />
                        <span className="zs-haken-text">
                          <b>{nr}</b>
                          {stichwort ? ` ${stichwort}` : ''}
                        </span>
                        {aktuell && <small>aktuell</small>}
                      </label>
                    </li>
                  )
                })}
              </ol>
            </section>
          )}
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
            {aenderbar && (
              <button type="button" className="f-knopf" onClick={() => schalteAusfall(gz)}>
                {gz.termin.status === 'ausgefallen' ? 'Findet statt' : 'Fällt aus'}
              </button>
            )}
            <a className="f-knopf" href="#/jahresplan">
              Jahresplanung
            </a>
          </div>
        </div>
      )}
    </div>
  )
}
