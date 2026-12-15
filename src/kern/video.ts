// YouTube-Videos auf der Tafel (SPEC-video-auf-der-tafel, Etappe V1): ein Start-Knopf mit Ziel „video“. Reine Logik:
// Link lesen, Zeiten lesen und schreiben, Adresse des Players. Abgespielt wird über youtube-nocookie.com, erst nach
// einem Tipp und nur auf dem Gerät der Lehrkraft – vorher geht keine Verbindung zu YouTube (kein Vorschaubild).
import { istVideoId, MAX_VIDEOZEIT, type Startknopf } from './modell.ts'

export type Videoangabe = { id: string; von?: number }

/** Video-Kennung (und Startzeit) aus einem YouTube-Link: watch?v=, youtu.be/, shorts/, embed/, live/ – sonst null */
export function youtubeAusText(text: string): Videoangabe | null {
  const s = text.trim()
  // nur ein Link, kein längerer Text, in dem zufällig ein Link steht
  if (!s || /\s/.test(s)) return null
  const m = s.match(/^(?:https?:\/\/)?(?:(?:www|m|music)\.)?(?:youtube(?:-nocookie)?\.com\/(?:watch\?(?:[^#]*&)?v=|embed\/|shorts\/|live\/|v\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?![A-Za-z0-9_-])/i)
  if (!m || !istVideoId(m[1])) return null
  const von = startAusLink(s)
  return von ? { id: m[1], von } : { id: m[1] }
}

/** Startzeit aus einem Link (?t=83, &t=1m23s, ?start=83, #t=90) in Sekunden, sonst undefined */
export function startAusLink(text: string): number | undefined {
  const m = text.match(/[?&#](?:t|start)=(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?(?=&|#|$)/)
  if (!m || (!m[1] && !m[2] && !m[3])) return undefined
  const s = Number(m[1] ?? 0) * 3600 + Number(m[2] ?? 0) * 60 + Number(m[3] ?? 0)
  return s > 0 && s <= MAX_VIDEOZEIT ? s : undefined
}

/** Sekunden als „m:ss“ bzw. „h:mm:ss“ */
export function zeitText(s: number): string {
  const h = Math.floor(s / 3600)
  const m = Math.floor((s % 3600) / 60)
  const sek = String(s % 60).padStart(2, '0')
  return h ? `${h}:${String(m).padStart(2, '0')}:${sek}` : `${m}:${sek}`
}

/** Liest „1:23“, „1:02:03“ oder „83“ als Sekunden. Leer → undefined, unlesbar oder zu lang → null. */
export function leseZeit(text: string): number | undefined | null {
  const s = text.trim().replace(/\s+/g, '')
  if (!s) return undefined
  if (!/^\d{1,5}(?::\d{1,2}){0,2}$/.test(s)) return null
  const teile = s.split(':').map(Number)
  if (teile.slice(1).some((t) => t > 59)) return null
  const sek = teile.reduce((summe, t) => summe * 60 + t, 0)
  return sek <= MAX_VIDEOZEIT ? sek : null
}

/** Prüft Anfang und Ende aus den Feldern; Fehlertext oder die Zeiten */
export function pruefeZeiten(vonText: string, bisText: string): { fehler: string } | { von?: number; bis?: number } {
  const von = leseZeit(vonText)
  const bis = leseZeit(bisText)
  if (von === null) return { fehler: 'Anfang bitte als Minuten:Sekunden, z. B. 1:30.' }
  if (bis === null) return { fehler: 'Ende bitte als Minuten:Sekunden, z. B. 2:45.' }
  if (bis !== undefined && bis <= (von ?? 0)) return { fehler: 'Das Ende muss nach dem Anfang liegen.' }
  return { ...(von ? { von } : {}), ...(bis !== undefined ? { bis } : {}) }
}

/** Kleine Zeile unter dem Titel des Knopfs: „Video“, „Video · 1:30–2:45“, „Video · ab 1:30“, „Video · bis 2:45“ */
export function videoUntertitel(k: Pick<Startknopf, 'von' | 'bis'>): string {
  if (k.von && k.bis) return `Video · ${zeitText(k.von)}–${zeitText(k.bis)}`
  if (k.von) return `Video · ab ${zeitText(k.von)}`
  if (k.bis) return `Video · bis ${zeitText(k.bis)}`
  return 'Video'
}

export const VIDEO_HOST = 'https://www.youtube-nocookie.com'

/** Adresse des eingebetteten Players (youtube-nocookie: Cookies erst beim Abspielen), spielt sofort los */
export function einbettAdresse(k: Pick<Startknopf, 'zielId' | 'von' | 'bis'>): string {
  const p = new URLSearchParams({ autoplay: '1', rel: '0', playsinline: '1' })
  if (k.von) p.set('start', String(k.von))
  if (k.bis) p.set('end', String(k.bis))
  return `${VIDEO_HOST}/embed/${k.zielId}?${p}`
}

/** Ausweg, wenn der Player nicht lädt: das Video bei YouTube selbst (neuer Tab) */
export function youtubeAdresse(k: Pick<Startknopf, 'zielId' | 'von'>): string {
  return `https://www.youtube.com/watch?v=${k.zielId}${k.von ? `&t=${k.von}s` : ''}`
}

/** Titel eines Videos, solange die Lehrkraft keinen eigenen vergibt */
export const VIDEO_TITEL = 'YouTube-Video'
