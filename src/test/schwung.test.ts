// Bewegung der Ansicht (Schwung, Gummiband, Feder): Logik in kern/schwung.ts und weichBegrenzt in kern/blatt.ts.
import { begrenzt, BLATT_RAND, eingepasst, weichBegrenzt } from '../kern/blatt.ts'
import {
  ABBREMSEN,
  fahrtSchritt,
  fahrtVon,
  federSchritt,
  geschwindigkeit,
  gleicheKamera,
  gummiband,
  kameraAus,
  lageVon,
  merkeProbe,
  PROBEN_MS,
  reichweite,
  RUHE,
  SCHWUNG_MAX,
  schwungSchritt,
  type Probe,
} from '../kern/schwung.ts'
import type { Kamera } from '../kern/modell.ts'

describe('Schwung', () => {
  it('misst die Geschwindigkeit aus den letzten Proben, nicht aus älteren', () => {
    let p: Probe[] = []
    p = merkeProbe(p, { t: 0, x: 0, y: 0 })
    p = merkeProbe(p, { t: 500, x: 0, y: 0 }) // lange gewartet
    p = merkeProbe(p, { t: 550, x: 50, y: 0 })
    p = merkeProbe(p, { t: 600, x: 100, y: -50 })
    expect(p.every((q) => 600 - q.t <= PROBEN_MS)).toBe(true)
    const [vx, vy] = geschwindigkeit(p, 600)
    expect(vx).toBeCloseTo(1) // 100 px in 100 ms
    expect(vy).toBeCloseTo(-0.5)
  })

  it('kein Schwung, wenn der Finger vor dem Loslassen ruht oder nur langsam war', () => {
    const p: Probe[] = [{ t: 0, x: 0, y: 0 }, { t: 50, x: 100, y: 0 }]
    expect(geschwindigkeit(p, 300)).toEqual([0, 0]) // seit 250 ms keine Bewegung
    expect(geschwindigkeit([{ t: 0, x: 0, y: 0 }, { t: 100, x: 10, y: 0 }], 100)).toEqual([0, 0]) // 0,1 px/ms
    expect(geschwindigkeit([{ t: 0, x: 0, y: 0 }], 0)).toEqual([0, 0])
  })

  it('begrenzt sehr schnelle Würfe', () => {
    const [vx, vy] = geschwindigkeit([{ t: 0, x: 0, y: 0 }, { t: 10, x: 1000, y: 0 }], 10)
    expect(Math.hypot(vx, vy)).toBeCloseTo(SCHWUNG_MAX)
  })

  it('läuft aus: der Weg hängt nicht von der Bildrate ab und endet bei der Reichweite', () => {
    const lauf = (dt: number) => {
      let v = 1
      let weg = 0
      for (let t = 0; t < 3000; t += dt) {
        const r = schwungSchritt(v, 0, dt, false, false)
        weg += r.dx
        v = r.vx
      }
      return weg
    }
    expect(lauf(8)).toBeCloseTo(lauf(32), 3)
    // Apples Projektion v·d/(1−d) entspricht dem aufsummierten Weg bis auf den Unterschied zwischen d und −1/ln d
    expect(lauf(16)).toBeGreaterThan(reichweite(1) * 0.99)
    expect(lauf(16)).toBeLessThan(reichweite(1) * 1.01)
    expect(reichweite(1, ABBREMSEN)).toBeCloseTo(199)
  })

  it('bremst jenseits des Rands viel stärker', () => {
    const drinnen = schwungSchritt(1, 1, 16, false, false)
    const draussen = schwungSchritt(1, 1, 16, true, false)
    expect(draussen.vx).toBeLessThan(drinnen.vx / 1.5)
    expect(draussen.vy).toBeCloseTo(drinnen.vy)
  })
})

describe('Gummiband', () => {
  it('gibt jenseits des Rands immer weniger nach und bleibt unter der Größe der Fläche', () => {
    expect(gummiband(0, 1000)).toBe(0)
    const a = gummiband(100, 1000)
    const b = gummiband(200, 1000)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(100)
    expect(b - a).toBeLessThan(a) // die zweiten 100 px bringen weniger als die ersten
    expect(gummiband(1e9, 1000)).toBeLessThan(1000)
    expect(gummiband(-100, 1000)).toBeCloseTo(-a)
  })

  it('weichBegrenzt: innerhalb der Grenze wie begrenzt, darüber hinaus gedämpft', () => {
    const blatt: [number, number] = [1600, 900]
    const [B, H] = [1000, 600]
    const ganz = eingepasst(blatt, B, H)
    const nah: Kamera = { zoom: 2, x: -500, y: -300 }
    expect(weichBegrenzt(nah, blatt, B, H)).toEqual(begrenzt(nah, blatt, B, H))
    // 300 px über den linken Rand gezogen: die Ansicht folgt nur zum Teil
    const roh: Kamera = { zoom: 2, x: BLATT_RAND + 300, y: -300 }
    const weich = weichBegrenzt(roh, blatt, B, H)
    expect(weich.x).toBeGreaterThan(BLATT_RAND)
    expect(weich.x).toBeLessThan(BLATT_RAND + 300)
    expect(weich.y).toBe(-300)
    // weiter heraus als „ganzes Blatt“: der Zoom gibt nur wenig nach
    const klein = weichBegrenzt({ ...ganz, zoom: ganz.zoom / 2 }, blatt, B, H)
    expect(klein.zoom).toBeLessThan(ganz.zoom)
    expect(klein.zoom).toBeGreaterThan(ganz.zoom * 0.75)
    // ohne Blatt (unendlich): keine Grenze
    expect(weichBegrenzt(roh, null, B, H)).toBe(roh)
  })
})

describe('Feder', () => {
  it('kommt ohne Überschwingen ans Ziel', () => {
    let [x, v] = [0, 0]
    let max = 0
    for (let t = 0; t < 2000; t += 16) {
      ;[x, v] = federSchritt(x, v, 100, 16)
      max = Math.max(max, x)
    }
    expect(x).toBeCloseTo(100, 3)
    expect(max).toBeLessThanOrEqual(100 + 1e-9)
  })

  it('nimmt die Geschwindigkeit des Fingers mit, statt bei null zu beginnen', () => {
    const [ohne] = federSchritt(0, 0, 100, 16)
    const [mit] = federSchritt(0, 1, 100, 16)
    expect(mit).toBeGreaterThan(ohne)
  })

  it('Lage und Kamera lassen sich ineinander umrechnen', () => {
    const k: Kamera = { zoom: 1.7, x: -120, y: 35 }
    const z = kameraAus(lageVon(k, 1000, 600), 1000, 600)
    expect(z.zoom).toBeCloseTo(k.zoom)
    expect(z.x).toBeCloseTo(k.x)
    expect(z.y).toBeCloseTo(k.y)
  })

  it('eine Fahrt endet genau am Ziel und hält die Mitte beim Zoomen ruhig', () => {
    const von: Kamera = { zoom: 1, x: 0, y: 0 }
    const nach: Kamera = { zoom: 2, x: -500, y: -300 } // Mitte (500, 300) bleibt dieselbe Stelle der Tafel
    let f = fahrtVon(von, nach, 1000, 600)
    let fertig = false
    let k = von
    let schritte = 0
    while (!fertig && schritte < 200) {
      const r = fahrtSchritt(f, 16, 1000, 600)
      f = r.fahrt
      k = r.kamera
      fertig = r.fertig
      schritte++
      // die Mitte der Fläche zeigt immer auf dieselbe Stelle der Tafel
      expect((500 - k.x) / k.zoom).toBeCloseTo(500, 6)
    }
    expect(fertig).toBe(true)
    expect(schritte).toBeLessThan(80) // etwa eine Sekunde
    expect(gleicheKamera(k, nach)).toBe(true)
    expect(RUHE).toBeGreaterThan(0)
  })
})
