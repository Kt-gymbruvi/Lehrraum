// Zeichnet Elemente der Tafel auf ein Canvas – für die Zeichenfläche und für den PDF-Export.
import { abschnittKopf, beschriftungsGroesse, titelGroesse, beschriftungsRahmen, verbinderPfad, verbinderSpitzen, blockUmriss, blockZusatzlinie, breite, dreieckPunkte, drehungVon, pfadAusPunkten, pfadAusUmriss, kontrollpunkt, pfeilspitze, rechteckEcken, stiftUmriss, strichmuster, ZEILENHOEHE } from '../kern/geometrie.ts'
import { hintergrundMass, istBlockform, MARKER_DECKKRAFT, type Element, type Form, type Zettel, type Verbinder, type Abschnitt, type Startknopf, type Hintergrund, type Muster, type Seite, type Strich, type Tabelle } from '../kern/modell.ts'
import { gitter, zellHintergruende, zellRand } from '../kern/tabelle.ts'
import { autorGroesse, punktPlakette, DUNKEL, formSatz, geschaetzt, hellerTon, textFarbe, textfeld, zettelFeld, zettelSatz, type Messung } from '../kern/bloecke.ts'
import { bildFehltGrund, bildquelle, logoquelle } from './bildquellen.ts'
import { startLayout, startTitelZeilen, startUntertitel } from '../kern/startknopf.ts'
import quizzoLogo from '../assets/quizzo.png'
import klassenfunkLogo from '../assets/klassenfunk.png'
import { abschnitte, type Spur } from '../kern/laser.ts'
import { musterTeile, type Bereich, type Musterteil } from '../kern/muster.ts'
import { plaketten, sichtbar } from '../kern/mindmap.ts'
import { fragen } from '../kern/conceptmap.ts'

export const SCHRIFT = 'ui-rounded, "Nunito", system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif'

type Ctx = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D

const pfade = new WeakMap<Strich, Path2D>()
const strichPfad = (s: Strich) => new Path2D(s.werkzeug === 'marker' ? pfadAusPunkten(s) : pfadAusUmriss(stiftUmriss(s)))

/** Bild einzeichnen; solange es noch lädt oder fehlt, ein grauer Platzhalter */
function zeichneBild(ctx: Ctx, dateiId: string, x: number, y: number, b: number, h: number) {
  const q = bildquelle(dateiId)
  if (q) {
    ctx.drawImage(q, x, y, b, h)
    return
  }
  ctx.fillStyle = '#eef1f6'
  ctx.fillRect(x, y, b, h)
  ctx.strokeStyle = '#cdd5e3'
  ctx.lineWidth = 2
  ctx.strokeRect(x, y, b, h)
  if (q === null) {
    ctx.fillStyle = '#46557a'
    ctx.font = `20px ${SCHRIFT}`
    ctx.textBaseline = 'top'
    ctx.fillText('Bild fehlt auf diesem Gerät', x + 12, y + 12)
    const grund = bildFehltGrund(dateiId)
    if (grund) ctx.fillText(`(${grund})`, x + 12, y + 40)
  }
}

/** Hintergrund bei (0, 0); gedreht um seine Mitte, sodass auch die gedrehte Seite bei (0, 0) beginnt */
export function zeichneHintergrund(ctx: Ctx, h: Hintergrund) {
  if (!h.drehung) return zeichneBild(ctx, h.dateiId, 0, 0, h.b, h.h)
  const [b, hoehe] = hintergrundMass(h)
  ctx.save()
  ctx.translate(b / 2, hoehe / 2)
  ctx.rotate((h.drehung * Math.PI) / 180)
  zeichneBild(ctx, h.dateiId, -h.b / 2, -h.h / 2, h.b, h.h)
  ctx.restore()
}

/** Zeichnet etwas, das um (x, y) gedreht ist, so als stünde es gerade bei (0, 0) */
function gedrehtBei(ctx: Ctx, x: number, y: number, grad: number, tun: () => void) {
  ctx.save()
  ctx.translate(x, y)
  if (grad) ctx.rotate((grad * Math.PI) / 180)
  tun()
  ctx.restore()
}

/** Geschlossener Linienzug durch die Punkte */
function vieleck(ctx: Ctx, punkte: [number, number][]) {
  ctx.moveTo(punkte[0][0], punkte[0][1])
  for (const [x, y] of punkte.slice(1)) ctx.lineTo(x, y)
  ctx.closePath()
}

/** Tabelle: Gitter, Kopfzeile (hinterlegt, fett), Text je Zelle – Text, der nicht passt, wird abgeschnitten */
function zeichneTabelle(ctx: Ctx, t: Tabelle) {
  gedrehtBei(ctx, t.x, t.y, drehungVon(t), () => {
    const { xs, ys } = gitter(t)
    const [b, h] = [xs[xs.length - 1], ys[ys.length - 1]]
    if (t.kopf) {
      ctx.globalAlpha = 0.14
      ctx.fillStyle = t.farbe
      ctx.fillRect(0, 0, b, ys[1])
      ctx.globalAlpha = 1
    }
    if (t.zellFarben || t.waerme) {
      // Zellfarben und Wärmebild unter das Gitter (eine Zellfarbe deckt auch die Kopfzeile)
      zellHintergruende(t).forEach((zeile, r) => zeile.forEach((f, s) => {
        if (!f) return
        ctx.fillStyle = f
        ctx.fillRect(xs[s], ys[r], xs[s + 1] - xs[s], ys[r + 1] - ys[r])
      }))
    }
    ctx.strokeStyle = t.farbe
    ctx.lineWidth = Math.max(1, t.groesse / 14)
    ctx.lineCap = 'square'
    ctx.beginPath()
    for (const x of xs) {
      ctx.moveTo(x, 0)
      ctx.lineTo(x, h)
    }
    for (const y of ys) {
      ctx.moveTo(0, y)
      ctx.lineTo(b, y)
    }
    ctx.stroke()
    const rand = zellRand(t)
    ctx.fillStyle = t.farbe
    ctx.textBaseline = 'top'
    t.zellen.forEach((zeile, r) => {
      ctx.font = `${t.kopf && r === 0 ? 'bold ' : ''}${t.groesse}px ${SCHRIFT}`
      zeile.forEach((text, s) => {
        if (!text) return
        ctx.save()
        ctx.beginPath()
        ctx.rect(xs[s], ys[r], xs[s + 1] - xs[s], ys[r + 1] - ys[r])
        ctx.clip()
        text.split('\n').forEach((z, i) => ctx.fillText(z, xs[s] + rand, ys[r] + rand + (i * ZEILENHOEHE + (ZEILENHOEHE - 1) / 2) * t.groesse))
        ctx.restore()
      })
    })
  })
}

/** Misst Text mit der Schrift der Tafel auf diesem Canvas */
const messungAuf =
  (ctx: Ctx, stil = ''): Messung =>
  (text, groesse) => {
    ctx.font = `${stil}${groesse}px ${SCHRIFT}`
    const b = ctx.measureText(text)?.width
    return typeof b === 'number' && Number.isFinite(b) ? b : geschaetzt(text, groesse) // ohne Messung (Tests): schätzen
  }

/** Zeilen mittig um (x, y) setzen */
function mittigeZeilen(ctx: Ctx, zeilen: string[], x: number, y: number, groesse: number) {
  ctx.font = `${groesse}px ${SCHRIFT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  const oben = y - (zeilen.length * ZEILENHOEHE * groesse) / 2
  zeilen.forEach((z, i) => ctx.fillText(z, x, oben + (i * ZEILENHOEHE + (ZEILENHOEHE - 1) / 2) * groesse))
  ctx.textAlign = 'start'
}

/** Text in einer Form: mittig im Textfeld, mit der Form gedreht */
function zeichneFormText(ctx: Ctx, f: Form) {
  if (!f.text) return
  const feld = textfeld(f)
  const { groesse, zeilen } = formSatz(f, messungAuf(ctx))
  gedrehtBei(ctx, (f.x1 + f.x2) / 2, (f.y1 + f.y2) / 2, drehungVon(f), () => {
    ctx.fillStyle = textFarbe(f)
    mittigeZeilen(ctx, zeilen, feld.x - (f.x1 + f.x2) / 2, feld.y - (f.y1 + f.y2) / 2, groesse)
  })
}

/** Klebezettel: heller Ton mit leichtem Schatten, dunkle Schrift mittig (wird kleiner, wenn sie nicht passt) */
function zeichneZettel(ctx: Ctx, z: Zettel, ohneText: boolean) {
  gedrehtBei(ctx, z.x, z.y, drehungVon(z), () => {
    const r = Math.min(z.b, z.h) * 0.03
    ctx.fillStyle = 'rgba(20, 30, 50, 0.10)'
    ctx.beginPath()
    ctx.roundRect(r * 0.6, r * 1.6, z.b, z.h, r)
    ctx.fill()
    ctx.fillStyle = hellerTon(z.farbe)
    ctx.beginPath()
    ctx.roundRect(0, 0, z.b, z.h, r)
    ctx.fill()
    if (ohneText) return
    if (z.autor) {
      // Vorname des Schülers klein unten links (eingeschickte Zettel, „mit Namen“)
      const g = autorGroesse(z)
      ctx.save()
      ctx.beginPath()
      ctx.rect(0, 0, z.b, z.h)
      ctx.clip()
      ctx.fillStyle = '#5b6474'
      ctx.font = `${g}px ${SCHRIFT}`
      ctx.textBaseline = 'alphabetic'
      ctx.textAlign = 'left'
      ctx.fillText(z.autor, z.b * 0.09, z.h - z.b * 0.06)
      ctx.restore()
    }
    if (z.punkte !== undefined) {
      // Punkte aus der Abstimmung: dunkelblaue Plakette oben rechts (ohne Punkte grau)
      const p = punktPlakette(z)
      const zahl = String(z.punkte)
      ctx.save()
      ctx.fillStyle = z.punkte > 0 ? '#1d3a8a' : '#9aa3b2'
      ctx.beginPath()
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
      ctx.fill()
      ctx.fillStyle = '#ffffff'
      ctx.font = `bold ${Math.round(p.r * (zahl.length > 2 ? 0.8 : 1.05))}px ${SCHRIFT}`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'middle'
      ctx.fillText(zahl, p.x, p.y + p.r * 0.05)
      ctx.restore()
    }
    if (!z.text) return
    const feld = zettelFeld(z)
    const { groesse, zeilen } = zettelSatz(z, messungAuf(ctx))
    ctx.save()
    ctx.beginPath()
    ctx.rect(feld.x, feld.y, feld.b, feld.h)
    ctx.clip()
    ctx.fillStyle = DUNKEL
    mittigeZeilen(ctx, zeilen, feld.x + feld.b / 2, feld.y + feld.h / 2, groesse)
    ctx.restore()
  })
}

/** Verbinder: Weg (gerade, gebogen oder eckig), Spitzen, Beschriftung neben der Mitte auf weißer Unterlage */
function zeichneVerbinder(ctx: Ctx, v: Verbinder, ohneText: boolean) {
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.strokeStyle = v.farbe
  ctx.lineWidth = v.staerke
  const p = verbinderPfad(v)
  ctx.beginPath()
  ctx.moveTo(p[0][0], p[0][1])
  for (const [x, y] of p.slice(1)) ctx.lineTo(x, y)
  ctx.setLineDash(strichmuster(v))
  ctx.stroke()
  ctx.setLineDash([])
  const spitzen = verbinderSpitzen(v)
  if (spitzen.length) {
    ctx.beginPath()
    for (const [s, a, b] of spitzen) {
      ctx.moveTo(a[0], a[1])
      ctx.lineTo(s[0], s[1])
      ctx.lineTo(b[0], b[1])
    }
    ctx.stroke()
  }
  const r = beschriftungsRahmen(v)
  if (!r || ohneText || !v.beschriftung) return
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.roundRect(r[0], r[1], r[2] - r[0], r[3] - r[1], 8)
  ctx.fill()
  ctx.fillStyle = DUNKEL
  mittigeZeilen(ctx, v.beschriftung.split('\n'), (r[0] + r[2]) / 2, (r[1] + r[3]) / 2, beschriftungsGroesse(v))
}

/** Abschnitt: heller Ton mit Rand in der Farbe, Titel oben links */
function zeichneAbschnitt(ctx: Ctx, a: Abschnitt, ohneText: boolean) {
  const r = Math.min(18, a.b / 4, a.h / 4)
  ctx.save()
  ctx.globalAlpha = 0.55
  ctx.fillStyle = hellerTon(a.farbe)
  ctx.beginPath()
  ctx.roundRect(a.x, a.y, a.b, a.h, r)
  ctx.fill()
  ctx.restore()
  ctx.strokeStyle = a.farbe
  ctx.lineWidth = 2
  ctx.setLineDash([])
  ctx.beginPath()
  ctx.roundRect(a.x, a.y, a.b, a.h, r)
  ctx.stroke()
  if (ohneText || !a.titel) return
  ctx.save()
  ctx.beginPath()
  const kopf = abschnittKopf(a)
  ctx.rect(a.x, a.y, a.b, Math.min(kopf, a.h))
  ctx.clip()
  ctx.fillStyle = DUNKEL
  ctx.font = `600 ${titelGroesse(a)}px ${SCHRIFT}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(a.titel.split('\n')[0], a.x + 16, a.y + kopf / 2 + 1)
  ctx.restore()
}

/**
 * Start-Knopf: Logo von Quizzo bzw. Klassenfunk als Kachel mit runden Ecken, darunter Titel und Art.
 * Solange das Logo lädt (und im Test), eine gezeichnete Kachel im Stil der Favicons.
 */
/** Buch wie `buch` in ui/Symbol.tsx (24 × 24) – Kachel des Lernangebot-Knopfs */
const BUCH = 'M12 6.5C10 5 7 4.5 3.5 5v13.5c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5V5C17 4.5 14 5 12 6.5zM12 6.5V20'
let buchPfad: Path2D | null = null

function zeichneStart(ctx: Ctx, k: Startknopf) {
  if (k.ziel === 'lernangebot') return zeichneLernKnopf(ctx, k)
  if (k.ziel === 'video') return zeichneVideoKnopf(ctx, k)
  if (k.ziel === 'zettel') return zeichneZettelKnopf(ctx, k)
  const { symbol: q } = startLayout(k)
  ctx.save()
  ctx.shadowColor = 'rgba(16, 32, 24, 0.22)'
  ctx.shadowBlur = q.s * 0.08
  ctx.shadowOffsetY = q.s * 0.03
  ctx.fillStyle = '#ffffff' // beide Logos stehen auf Weiß
  ctx.beginPath()
  ctx.roundRect(q.x, q.y, q.s, q.s, q.r)
  ctx.fill()
  ctx.restore()
  ctx.save()
  ctx.beginPath()
  ctx.roundRect(q.x, q.y, q.s, q.s, q.r)
  ctx.clip()
  const logo = logoquelle(k.ziel === 'quizzo' ? quizzoLogo : klassenfunkLogo)
  if (logo) ctx.drawImage(logo, q.x, q.y, q.s, q.s)
  else {
    ctx.fillStyle = '#0f5c47'
    ctx.fillRect(q.x, q.y, q.s, q.s)
    ctx.strokeStyle = ctx.fillStyle = '#ff8a14'
    ctx.lineCap = 'round'
    const e = q.s / 64
    if (k.ziel === 'quizzo') {
      ctx.font = `900 ${40 * e}px Arial, Helvetica, sans-serif`
      ctx.textAlign = 'center'
      ctx.textBaseline = 'alphabetic'
      ctx.fillText('Q', q.x + 32 * e, q.y + 45 * e)
    } else {
      ctx.lineWidth = 5 * e
      ctx.beginPath()
      ctx.arc(q.x + 32 * e, q.y + 52 * e, 17 * e, Math.PI * 1.25, Math.PI * 1.75)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(q.x + 32 * e, q.y + 52 * e, 25 * e, Math.PI * 1.25, Math.PI * 1.75)
      ctx.stroke()
      ctx.beginPath()
      ctx.arc(q.x + 32 * e, q.y + 46 * e, 5 * e, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
  // Rand, damit die weiße Kachel auf dem weißen Blatt zu sehen ist
  ctx.strokeStyle = 'rgba(15, 92, 71, 0.35)'
  ctx.lineWidth = Math.max(1, q.s * 0.012)
  ctx.beginPath()
  ctx.roundRect(q.x, q.y, q.s, q.s, q.r)
  ctx.stroke()
  startSchrift(ctx, k)
}

/** Lernangebot-Knopf: dunkelgrüne Kachel mit weißem Buch, darunter Titel und „Lernangebot · Fach“ */
function zeichneLernKnopf(ctx: Ctx, k: Startknopf) {
  const { symbol: q } = startLayout(k)
  ctx.save()
  ctx.shadowColor = 'rgba(16, 32, 24, 0.22)'
  ctx.shadowBlur = q.s * 0.08
  ctx.shadowOffsetY = q.s * 0.03
  ctx.fillStyle = '#0f5c47'
  ctx.beginPath()
  ctx.roundRect(q.x, q.y, q.s, q.s, q.r)
  ctx.fill()
  ctx.restore()
  ctx.save()
  const e = (q.s * 0.56) / 24
  ctx.translate(q.x + (q.s - 24 * e) / 2, q.y + (q.s - 24 * e) / 2)
  ctx.scale(e, e)
  ctx.strokeStyle = '#ffffff'
  ctx.lineWidth = 1.8
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.stroke((buchPfad ??= new Path2D(BUCH)))
  ctx.restore()
  startSchrift(ctx, k)
}

/**
 * Video-Knopf: dunkle 16:9-Fläche in der Kachel mit weißem Abspiel-Dreieck – bewusst ohne Vorschaubild von YouTube,
 * damit vor dem Tipp keine Verbindung dorthin geht (Etappe V1)
 */
function zeichneVideoKnopf(ctx: Ctx, k: Startknopf) {
  const { symbol: q } = startLayout(k)
  ctx.save()
  ctx.shadowColor = 'rgba(16, 32, 24, 0.22)'
  ctx.shadowBlur = q.s * 0.08
  ctx.shadowOffsetY = q.s * 0.03
  ctx.fillStyle = '#1f2a33'
  ctx.beginPath()
  ctx.roundRect(q.x, q.y, q.s, q.s, q.r)
  ctx.fill()
  ctx.restore()
  const mx = q.x + q.s / 2
  const my = q.y + q.s / 2
  const r = q.s * 0.25
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)'
  ctx.beginPath()
  ctx.arc(mx, my, r, 0, Math.PI * 2)
  ctx.fill()
  const d = r * 0.62
  ctx.fillStyle = '#ffffff'
  ctx.beginPath()
  ctx.moveTo(mx - d * 0.45, my - d * 0.75)
  ctx.lineTo(mx + d * 0.8, my)
  ctx.lineTo(mx - d * 0.45, my + d * 0.75)
  ctx.closePath()
  ctx.fill()
  // Zeitleiste unten in der Kachel – zeigt „Film“ ohne Bild
  const rand = q.s * 0.14
  ctx.fillStyle = 'rgba(255, 255, 255, 0.28)'
  ctx.beginPath()
  ctx.roundRect(q.x + rand, q.y + q.s * 0.82, q.s - 2 * rand, q.s * 0.035, q.s * 0.02)
  ctx.fill()
  ctx.fillStyle = '#ff8a14'
  ctx.beginPath()
  ctx.roundRect(q.x + rand, q.y + q.s * 0.82, (q.s - 2 * rand) * 0.35, q.s * 0.035, q.s * 0.02)
  ctx.fill()
  startSchrift(ctx, k)
}

/**
 * Knopf „Zettel sammeln“ (SPEC-mitmachen-knoepfe, Etappe M1): gelbe Kachel mit einem hellen Klebezettel – leicht
 * gedreht, mit umgeknickter Ecke und drei Schreiblinien –, darunter die Frage und „Zettel sammeln · 3 je Schüler“
 */
function zeichneZettelKnopf(ctx: Ctx, k: Startknopf) {
  const { symbol: q } = startLayout(k)
  ctx.save()
  ctx.shadowColor = 'rgba(16, 32, 24, 0.22)'
  ctx.shadowBlur = q.s * 0.08
  ctx.shadowOffsetY = q.s * 0.03
  ctx.fillStyle = '#f2b705'
  ctx.beginPath()
  ctx.roundRect(q.x, q.y, q.s, q.s, q.r)
  ctx.fill()
  ctx.restore()
  const z = q.s * 0.54
  const ecke = z * 0.24
  ctx.save()
  ctx.translate(q.x + q.s / 2, q.y + q.s / 2)
  ctx.rotate(-0.07)
  ctx.translate(-z / 2, -z / 2)
  ctx.shadowColor = 'rgba(80, 50, 0, 0.3)'
  ctx.shadowBlur = q.s * 0.04
  ctx.shadowOffsetY = q.s * 0.02
  ctx.fillStyle = '#fff6c2'
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(z, 0)
  ctx.lineTo(z, z - ecke)
  ctx.lineTo(z - ecke, z)
  ctx.lineTo(0, z)
  ctx.closePath()
  ctx.fill()
  ctx.shadowColor = 'transparent'
  // umgeknickte Ecke
  ctx.fillStyle = '#ecd77a'
  ctx.beginPath()
  ctx.moveTo(z, z - ecke)
  ctx.lineTo(z - ecke, z - ecke)
  ctx.lineTo(z - ecke, z)
  ctx.closePath()
  ctx.fill()
  // Schreiblinien
  ctx.strokeStyle = '#b8860b'
  ctx.lineWidth = Math.max(1, z * 0.045)
  ctx.lineCap = 'round'
  ctx.beginPath()
  for (const [y, b] of [[0.3, 0.64], [0.5, 0.64], [0.7, 0.4]] as const) {
    ctx.moveTo(z * 0.18, z * y)
    ctx.lineTo(z * (0.18 + b), z * y)
  }
  ctx.stroke()
  ctx.restore()
  startSchrift(ctx, k)
}

/** Titel (höchstens zwei Zeilen) und kleine Zeile mit der Art unter der Kachel */
function startSchrift(ctx: Ctx, k: Startknopf) {
  const { schrift, klein, textY } = startLayout(k)
  const mitte = k.x + k.b / 2
  const zeilen = startTitelZeilen(k, messungAuf(ctx, '600 '))
  ctx.fillStyle = DUNKEL
  ctx.font = `600 ${schrift}px ${SCHRIFT}`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  zeilen.forEach((z, i) => ctx.fillText(z, mitte, textY + i * schrift * 1.15))
  ctx.fillStyle = '#5b6578'
  ctx.font = `${klein}px ${SCHRIFT}`
  ctx.fillText(startUntertitel(k), mitte, textY + zeilen.length * schrift * 1.15 + klein * 0.2)
  ctx.textAlign = 'start'
}

/**
 * frisch = true: der Strich entsteht oder wird bewegt – seinen Pfad nicht merken.
 * ohneText = true: Text von Form oder Zettel weglassen (er wird gerade im Eingabefeld geschrieben).
 */
export function zeichne(ctx: Ctx, e: Element, frisch = false, ohneText = false) {
  if (e.art === 'zettel') return zeichneZettel(ctx, e, ohneText)
  if (e.art === 'verbinder') return zeichneVerbinder(ctx, e, ohneText)
  if (e.art === 'abschnitt') return zeichneAbschnitt(ctx, e, ohneText)
  if (e.art === 'start') return zeichneStart(ctx, e)
  if (e.art === 'bild') return gedrehtBei(ctx, e.x, e.y, drehungVon(e), () => zeichneBild(ctx, e.dateiId, 0, 0, e.b, e.h))
  if (e.art === 'tabelle') return zeichneTabelle(ctx, e)
  if (e.art === 'text') {
    gedrehtBei(ctx, e.x, e.y, drehungVon(e), () => {
      ctx.fillStyle = e.farbe
      ctx.font = `${e.groesse}px ${SCHRIFT}`
      ctx.textBaseline = 'top'
      e.text.split('\n').forEach((zeile, i) => ctx.fillText(zeile, 0, (i * ZEILENHOEHE + (ZEILENHOEHE - 1) / 2) * e.groesse))
    })
    return
  }
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  if (e.art === 'form') {
    ctx.strokeStyle = e.farbe
    ctx.lineWidth = e.staerke
    ctx.beginPath()
    if (e.form === 'rechteck') vieleck(ctx, rechteckEcken(e))
    else if (e.form === 'dreieck') vieleck(ctx, dreieckPunkte(e))
    else if (istBlockform(e.form)) vieleck(ctx, blockUmriss(e))
    else if (e.form === 'ellipse') ctx.ellipse((e.x1 + e.x2) / 2, (e.y1 + e.y2) / 2, Math.abs(e.x2 - e.x1) / 2, Math.abs(e.y2 - e.y1) / 2, (drehungVon(e) * Math.PI) / 180, 0, Math.PI * 2)
    else {
      ctx.moveTo(e.x1, e.y1)
      if (e.bogen) {
        const [cx, cy] = kontrollpunkt(e)
        ctx.quadraticCurveTo(cx, cy, e.x2, e.y2)
      } else ctx.lineTo(e.x2, e.y2)
    }
    if (e.gefuellt || e.hell) {
      ctx.fillStyle = e.gefuellt ? e.farbe : hellerTon(e.farbe)
      ctx.fill()
    }
    ctx.setLineDash(strichmuster(e))
    ctx.stroke()
    const zusatz = blockZusatzlinie(e)
    if (zusatz.length) {
      ctx.beginPath()
      ctx.moveTo(zusatz[0][0], zusatz[0][1])
      for (const [x, y] of zusatz.slice(1)) ctx.lineTo(x, y)
      ctx.stroke()
    }
    ctx.setLineDash([])
    if (!ohneText) zeichneFormText(ctx, e)
    // Pfeilspitzen immer durchgezogen
    if (e.form === 'pfeil') {
      ctx.beginPath()
      for (const amAnfang of e.beidseitig ? [false, true] : [false]) {
        const [a, b] = pfeilspitze(e, amAnfang)
        const [sx, sy] = amAnfang ? [e.x1, e.y1] : [e.x2, e.y2]
        ctx.moveTo(a[0], a[1])
        ctx.lineTo(sx, sy)
        ctx.lineTo(b[0], b[1])
      }
      ctx.stroke()
    }
    return
  }
  if (e.flaeche) {
    // Gefüllte Fläche: Umriss und Löcher (gerade-ungerade), dazu ein schmaler Rand in Farbe, der unter die Linien reicht
    ctx.beginPath()
    for (const ring of [e.punkte, ...(e.loecher ?? [])]) vieleck(ctx, ring.map(([x, y]): [number, number] => [x, y]))
    ctx.fillStyle = e.farbe
    ctx.fill('evenodd')
    ctx.strokeStyle = e.farbe
    ctx.lineWidth = e.staerke
    ctx.stroke()
    return
  }
  let p = frisch ? undefined : pfade.get(e)
  if (!p) {
    p = strichPfad(e)
    if (!frisch) pfade.set(e, p)
  }
  if (e.werkzeug === 'marker') {
    ctx.globalAlpha = MARKER_DECKKRAFT
    ctx.strokeStyle = e.farbe
    ctx.lineWidth = breite(e)
    ctx.stroke(p)
    ctx.globalAlpha = 1
  } else {
    ctx.fillStyle = e.farbe
    ctx.fill(p)
  }
}

/** Zeichnet eine ganze Seite (weißer Grund, Hintergrund, Elemente). Bilder müssen vorher geladen sein. */
// ---------- Blatt (Tafel mit festem Format) ----------
/**
 * Zeichnet das weiße Blatt mit runden Ecken und feinem Schatten (Rundung und Schatten in Bildschirm-Pixeln,
 * unabhängig vom Zoom). Ohne shadowBlur – das kostet langsame Geräte bei jedem Verschieben zu viel Zeit.
 */
export function zeichneBlatt(ctx: Ctx, b: number, h: number, zoom: number) {
  const r = 14 / zoom
  ctx.save()
  // Gestaltung „Atelier“: das Blatt liegt auf – weiche, nach unten verschobene Ringe (grün getönt wie die Plattform)
  for (const [abstand, deckkraft] of [[16, 0.012], [11, 0.016], [7, 0.022], [4, 0.03], [2, 0.04], [1, 0.06]] as const) {
    const a = abstand / zoom
    ctx.beginPath()
    ctx.roundRect(-a, -a + a * 0.6, b + 2 * a, h + 2 * a, r + a)
    ctx.fillStyle = `rgba(15, 92, 71, ${deckkraft})`
    ctx.fill()
  }
  ctx.beginPath()
  ctx.roundRect(0, 0, b, h, r)
  ctx.fillStyle = '#ffffff'
  ctx.fill()
  ctx.restore()
}

/** Beschränkt alles weitere Zeichnen auf das Blatt (vorher ctx.save(), danach ctx.restore()) */
export function schneideAufBlatt(ctx: Ctx, b: number, h: number, zoom: number) {
  ctx.beginPath()
  ctx.roundRect(0, 0, b, h, 14 / zoom)
  ctx.clip()
}

// ---------- Muster (liniert, kariert …) ----------
/**
 * Zeichnet die Teile eines Musters. Linien gleicher Farbe und Breite kommen in einen gemeinsamen Pfad – so bleibt
 * auch ein feines Raster schnell. Linien werden nie dünner als ein knappes Bildschirm-Pixel.
 */
export function zeichneMusterteile(ctx: Ctx, teile: Musterteil[], zoom: number) {
  if (!teile.length) return
  ctx.save()
  const pfade = new Map<string, Path2D>()
  for (const t of teile) {
    if (t.art !== 'linie') continue
    const schluessel = `${t.farbe}|${Math.max(t.breite, 0.75 / zoom)}`
    let p = pfade.get(schluessel)
    if (!p) pfade.set(schluessel, (p = new Path2D()))
    p.moveTo(t.x1, t.y1)
    p.lineTo(t.x2, t.y2)
  }
  ctx.lineCap = 'butt'
  for (const [schluessel, p] of pfade) {
    const [farbe, breite] = schluessel.split('|')
    ctx.strokeStyle = farbe
    ctx.lineWidth = Number(breite)
    ctx.stroke(p)
  }
  // Punkte ebenso: alle einer Farbe in einem Pfad, einmal gefüllt
  const punkte = new Map<string, Path2D>()
  for (const t of teile) {
    if (t.art !== 'punkt') continue
    let p = punkte.get(t.farbe)
    if (!p) punkte.set(t.farbe, (p = new Path2D()))
    const r = Math.max(t.r, 1 / zoom)
    p.moveTo(t.x + r, t.y)
    p.arc(t.x, t.y, r, 0, Math.PI * 2)
  }
  for (const [farbe, p] of punkte) {
    ctx.fillStyle = farbe
    ctx.fill(p)
  }
  for (const t of teile) {
    if (t.art === 'text') {
      ctx.font = `500 ${t.groesse}px ${SCHRIFT}`
      ctx.textBaseline = 'top'
      ctx.textAlign = t.ausrichtung === 'mitte' ? 'center' : t.ausrichtung === 'rechts' ? 'right' : 'left'
      ctx.fillStyle = t.farbe
      ctx.fillText(t.text, t.x, t.y)
    }
  }
  ctx.restore()
}

/** Zeichnet das Muster einer Seite im Bereich (Tafel-Koordinaten) */
export function zeichneMuster(ctx: Ctx, m: Muster, bereich: Bereich, blatt: [number, number] | null, zoom: number) {
  zeichneMusterteile(ctx, musterTeile(m, bereich, blatt, zoom), zoom)
}

/**
 * Zeichnet eine Seite für den Export. blatt: Blatt der Seite (festes Format) – dann richtet sich das Muster daran aus.
 * mitMuster: false lässt das Muster weg (nur Geschriebenes; PDF- und Bild-Hintergründe bleiben).
 */
export function zeichneSeite(ctx: Ctx, s: Seite, ausschnitt: [number, number, number, number], massstab: number, blatt: [number, number] | null = null, mitMuster = true) {
  const [l, o, b, h] = ausschnitt
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, b * massstab, h * massstab)
  ctx.setTransform(massstab, 0, 0, massstab, -l * massstab, -o * massstab)
  if (s.muster && mitMuster && !s.hintergrund) zeichneMuster(ctx, s.muster, [l, o, l + b, o + h], blatt, massstab)
  if (s.hintergrund) zeichneHintergrund(ctx, s.hintergrund)
  const el = sichtbar(s.elemente) // zugeklappte Unterpunkte einer Mindmap erscheinen auch im PDF nicht
  const f = fragen(s.elemente) // unbeschriftete Pfeile einer Concept Map: gestrichelt mit „?“
  const offen = new Set(f.map((x) => x.id))
  for (const e of el) zeichne(ctx, offen.has(e.id) ? alsFrage(e) : e, true)
  if (el !== s.elemente) zeichnePlaketten(ctx, plaketten(s.elemente))
  zeichneFragen(ctx, f)
}

/** Concept Map: ein unbeschrifteter Pfeil wird gestrichelt gezeichnet (nur Darstellung, gespeichert bleibt er, wie er ist) */
export const alsFrage = (e: Element): Element => (e.art === 'verbinder' && !e.linie ? { ...e, linie: 'gestrichelt' } : e)

/** Concept Map: kleines „?“ in der Mitte jedes unbeschrifteten Pfeils – zum Nachfragen im Unterricht */
export function zeichneFragen(ctx: Ctx, liste: { x: number; y: number }[]) {
  for (const p of liste) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, 15, 0, Math.PI * 2)
    ctx.fillStyle = '#ffffff'
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#e68a00'
    ctx.stroke()
    ctx.fillStyle = '#b35f00'
    ctx.font = `700 20px ${SCHRIFT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText('?', p.x, p.y + 1)
  }
}

/** Mindmap: Kreis mit „+N“ außen an jedem zugeklappten Knoten (N = verborgene Unterpunkte) */
export function zeichnePlaketten(ctx: Ctx, liste: { x: number; y: number; r: number; n: number; farbe: string }[]) {
  for (const p of liste) {
    ctx.beginPath()
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2)
    ctx.fillStyle = p.farbe
    ctx.fill()
    ctx.lineWidth = 2
    ctx.strokeStyle = '#ffffff'
    ctx.stroke()
    ctx.fillStyle = '#ffffff'
    ctx.font = `700 ${Math.round(p.r * (p.n > 9 ? 0.85 : 1))}px ${SCHRIFT}`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(`+${p.n}`, p.x, p.y + 1)
    ctx.textAlign = 'start'
  }
}

// ---------- Laserpointer (nur auf der Zeichenfläche, nie im PDF) ----------
/**
 * Schichten des Leuchtens von außen nach innen: weicher roter Schein, kräftiges Rot, fast weißer heißer Kern –
 * so wirkt die Spur wie ein echter Laserstrahl. Breiten in Bildschirm-Pixeln (unabhängig vom Zoom). Bewusst ohne
 * shadowBlur: der kostet langsame Geräte wie ein SMART Board zu viel Zeit.
 */
const LASER_SCHICHTEN = [
  { breite: 30, farbe: 'rgba(255, 25, 35, 0.1)' },
  { breite: 17, farbe: 'rgba(255, 30, 40, 0.22)' },
  { breite: 9, farbe: 'rgba(255, 40, 50, 0.85)' },
  { breite: 3, farbe: 'rgba(255, 246, 246, 0.95)' },
]

/** Zeichnet die Spuren als leuchtenden Schweif (dünner und blasser zum Ende hin) und den Leuchtpunkt an der Spitze */
export function zeichneLaser(ctx: Ctx, spuren: Spur[], jetzt: number, zoom: number, punkt: { x: number; y: number; hell: number } | null) {
  const stuecke = spuren.flatMap((s) => abschnitte(s, jetzt))
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  for (const schicht of LASER_SCHICHTEN) {
    ctx.strokeStyle = schicht.farbe
    for (const st of stuecke) {
      ctx.globalAlpha = st.leben
      ctx.lineWidth = (schicht.breite * (0.25 + 0.75 * st.leben)) / zoom
      ctx.beginPath()
      st.punkte.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)))
      ctx.stroke()
    }
  }
  if (punkt && punkt.hell > 0) {
    const r = 18 / zoom
    const g = ctx.createRadialGradient(punkt.x, punkt.y, 0, punkt.x, punkt.y, r)
    if (g) {
      g.addColorStop(0, 'rgba(255, 255, 255, 1)')
      g.addColorStop(0.16, 'rgba(255, 236, 236, 1)')
      g.addColorStop(0.3, 'rgba(255, 45, 55, 0.95)')
      g.addColorStop(0.55, 'rgba(255, 35, 45, 0.3)')
      g.addColorStop(1, 'rgba(255, 30, 40, 0)')
      ctx.globalAlpha = punkt.hell
      ctx.fillStyle = g
      ctx.beginPath()
      ctx.arc(punkt.x, punkt.y, r, 0, Math.PI * 2)
      ctx.fill()
    }
  }
  ctx.restore()
}
