// Bewegung der Ansicht wie bei Apple („Designing Fluid Interfaces“, WWDC 2018): nach dem Schwenken läuft die Ansicht
// mit der Geschwindigkeit des Fingers aus (Schwung), am Blattrand gibt sie nach statt hart zu stoppen (Gummiband)
// und kehrt mit einer Feder ohne Nachschwingen zurück. Dieselbe Feder fährt die Ansicht zu einem Ziel (Suchtreffer,
// „Ganzes Blatt“). Reine Rechnung ohne Browser; die Zeichenfläche ruft sie einmal je Bildwechsel auf.
import type { Kamera } from './modell.ts'

/** Ein Ort des Fingers (Bildschirm, px) zu einer Zeit (ms) – daraus wird beim Loslassen die Geschwindigkeit */
export type Probe = { t: number; x: number; y: number }

/** Nur die Proben der letzten so vielen ms zählen für die Geschwindigkeit beim Loslassen */
export const PROBEN_MS = 100
/** Langsamer als das (px/ms, also 250 px/s) gilt das Loslassen als Absetzen: kein Schwung */
export const SCHWUNG_MIN = 0.25
/** Höchstgeschwindigkeit des Schwungs (px/ms) – ein Zucken schleudert die Ansicht nicht über das ganze Blatt */
export const SCHWUNG_MAX = 4
/** Abbremsen je ms (Apple: 0,998 wie beim Rollen, 0,99 knapp). Die Tafel liegt dazwischen: sie soll nicht weit treiben. */
export const ABBREMSEN = 0.995
/** Abbremsen je ms jenseits des Blattrands – dort hält der Schwung schnell an */
export const ABBREMSEN_DRAUSSEN = 0.96
/** Unter dieser Geschwindigkeit (px/ms) ist der Schwung zu Ende */
export const RUHE = 0.02
/** Antwortzeit der Feder (ms): so schnell kommt die Ansicht ans Ziel, ohne Nachschwingen (Dämpfung 1) */
export const FEDER_MS = 350
/** Wie stark der Gummiband-Rand nachgibt (Apple: 0,55) */
export const DEHNUNG = 0.55
/** Bezugsgröße für das Gummiband beim Zoomen (im Logarithmus des Zooms) */
export const ZOOM_DEHNUNG = 0.35

/** Merkt eine Probe und vergisst ältere als PROBEN_MS */
export function merkeProbe(proben: Probe[], p: Probe): Probe[] {
  return [...proben.filter((q) => p.t - q.t <= PROBEN_MS), p]
}

/** Geschwindigkeit (px/ms) aus den Proben der letzten PROBEN_MS bis `jetzt`. Ruht der Finger schon länger, ist sie 0. */
export function geschwindigkeit(proben: Probe[], jetzt: number): [number, number] {
  const frisch = proben.filter((q) => jetzt - q.t <= PROBEN_MS)
  if (frisch.length < 2) return [0, 0]
  const a = frisch[0]
  const b = frisch[frisch.length - 1]
  const dt = b.t - a.t
  if (dt <= 0) return [0, 0]
  let vx = (b.x - a.x) / dt
  let vy = (b.y - a.y) / dt
  const v = Math.hypot(vx, vy)
  if (v < SCHWUNG_MIN) return [0, 0]
  if (v > SCHWUNG_MAX) {
    vx *= SCHWUNG_MAX / v
    vy *= SCHWUNG_MAX / v
  }
  return [vx, vy]
}

/** Wie weit ein Schwung mit der Geschwindigkeit v (px/ms) noch trägt (Apples Projektion) */
export const reichweite = (v: number, abbremsen = ABBREMSEN): number => (v * abbremsen) / (1 - abbremsen)

/**
 * Gummiband: von `ueber` px jenseits des Rands zeigt die Ansicht nur so viel – je weiter, desto weniger.
 * Nähert sich `groesse` an, erreicht es aber nie.
 */
export function gummiband(ueber: number, groesse: number, dehnung = DEHNUNG): number {
  if (ueber === 0 || groesse <= 0) return 0
  return (ueber * groesse * dehnung) / (groesse + dehnung * Math.abs(ueber))
}

/** Ein Schritt des Schwungs: Ansicht um v·dt weiter, v gebremst (draußen stärker). */
export function schwungSchritt(vx: number, vy: number, dt: number, draussenX: boolean, draussenY: boolean): { dx: number; dy: number; vx: number; vy: number } {
  const fx = Math.pow(draussenX ? ABBREMSEN_DRAUSSEN : ABBREMSEN, dt)
  const fy = Math.pow(draussenY ? ABBREMSEN_DRAUSSEN : ABBREMSEN, dt)
  // genau aufsummiert: ∫ v·f^t dt – so hängt der Weg nicht von der Bildrate ab
  const weg = (v: number, f: number, b: number) => (b === 1 ? v * dt : (v * (f - 1)) / Math.log(b))
  return { dx: weg(vx, fx, draussenX ? ABBREMSEN_DRAUSSEN : ABBREMSEN), dy: weg(vy, fy, draussenY ? ABBREMSEN_DRAUSSEN : ABBREMSEN), vx: vx * fx, vy: vy * fy }
}

/**
 * Ein Schritt einer kritisch gedämpften Feder (kein Nachschwingen) von `pos` mit Geschwindigkeit `v` (je ms) zum Ziel,
 * genau gelöst – unabhängig von der Bildrate. Liefert die neue Lage und Geschwindigkeit.
 */
export function federSchritt(pos: number, v: number, ziel: number, dt: number, antwort = FEDER_MS): [number, number] {
  const w = (2 * Math.PI) / antwort
  const x0 = pos - ziel
  const c = v + w * x0
  const e = Math.exp(-w * dt)
  return [ziel + (x0 + c * dt) * e, (c - w * (x0 + c * dt)) * e]
}

/**
 * Lage der Ansicht für die Feder: Mitte der Fläche auf der Tafel und Logarithmus des Zooms. So bleibt beim
 * gleichzeitigen Fahren und Zoomen die Mitte ruhig, statt seitlich zu schlingern.
 */
export type Lage = { mx: number; my: number; lz: number }

export const lageVon = (k: Kamera, b: number, h: number): Lage => ({ mx: (b / 2 - k.x) / k.zoom, my: (h / 2 - k.y) / k.zoom, lz: Math.log(k.zoom) })

export function kameraAus(l: Lage, b: number, h: number): Kamera {
  const zoom = Math.exp(l.lz)
  return { zoom, x: b / 2 - l.mx * zoom, y: h / 2 - l.my * zoom }
}

/** Eine laufende Fahrt der Feder: Lage, Geschwindigkeit je Achse (je ms) und Ziel */
export type Fahrt = { lage: Lage; v: Lage; ziel: Lage }

/** Beginnt eine Fahrt von der Ansicht `von` zur Ansicht `nach`; vx/vy: Geschwindigkeit des Fingers (Bildschirm, px/ms) */
export function fahrtVon(von: Kamera, nach: Kamera, b: number, h: number, vx = 0, vy = 0): Fahrt {
  // Schiebt der Finger die Ansicht nach rechts, wandert die Mitte auf der Tafel nach links
  return { lage: lageVon(von, b, h), v: { mx: -vx / von.zoom, my: -vy / von.zoom, lz: 0 }, ziel: lageVon(nach, b, h) }
}

/** Ein Schritt der Fahrt. `fertig`, sobald die Ansicht auf weniger als ein Zehntel Pixel am Ziel ruht. */
export function fahrtSchritt(f: Fahrt, dt: number, b: number, h: number): { fahrt: Fahrt; kamera: Kamera; fertig: boolean } {
  const [mx, vmx] = federSchritt(f.lage.mx, f.v.mx, f.ziel.mx, dt)
  const [my, vmy] = federSchritt(f.lage.my, f.v.my, f.ziel.my, dt)
  const [lz, vlz] = federSchritt(f.lage.lz, f.v.lz, f.ziel.lz, dt)
  const fahrt = { lage: { mx, my, lz }, v: { mx: vmx, my: vmy, lz: vlz }, ziel: f.ziel }
  const zoom = Math.exp(lz)
  const nah =
    Math.abs(mx - f.ziel.mx) * zoom < 0.1 &&
    Math.abs(my - f.ziel.my) * zoom < 0.1 &&
    Math.abs(lz - f.ziel.lz) < 1e-4 &&
    Math.hypot(vmx, vmy) * zoom < RUHE &&
    Math.abs(vlz) < 1e-5
  return nah ? { fahrt, kamera: kameraAus(f.ziel, b, h), fertig: true } : { fahrt, kamera: kameraAus(fahrt.lage, b, h), fertig: false }
}

/** Gleich bis auf Rundung? */
export const gleicheKamera = (a: Kamera, b: Kamera): boolean => Math.abs(a.x - b.x) < 0.01 && Math.abs(a.y - b.y) < 0.01 && Math.abs(a.zoom - b.zoom) < 1e-6
