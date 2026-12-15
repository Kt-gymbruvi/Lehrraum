// YouTube-Video groß über der Tafel (SPEC-video-auf-der-tafel, Etappe V1): öffnet sich mit einem Tipp auf einen
// Video-Knopf. Erst jetzt lädt der Player von youtube-nocookie.com – vorher geht keine Verbindung zu YouTube.
// Nur auf dem Gerät der Lehrkraft; die Tafel bleibt darunter unverändert. Schließen: Knopf, Esc oder Tipp daneben.
import { useEffect, useRef } from 'react'
import { createPortal } from 'react-dom'
import type { Startknopf } from '../kern/modell.ts'
import { einbettAdresse, VIDEO_TITEL, videoUntertitel, youtubeAdresse } from '../kern/video.ts'
import { Symbol } from '../ui/Symbol.tsx'

type Props = { knopf: Startknopf; beiSchliessen: () => void }

export function Videospieler({ knopf, beiSchliessen }: Props) {
  const zu = useRef<HTMLButtonElement>(null)
  useEffect(() => zu.current?.focus(), [])
  const titel = knopf.titel || VIDEO_TITEL
  const zeiten = videoUntertitel(knopf).replace(/^Video( · )?/, '')
  // Über alles legen (auch über die Leisten): direkt in <body>, das im Vollbild der Bühne mit gezeigt wird
  return createPortal(
    <div
      className="videospieler"
      role="dialog"
      aria-modal="true"
      aria-label={`Video: ${titel}`}
      onPointerDown={(e) => {
        // Tipp neben das Video schließt; nichts davon erreicht die Tafel darunter
        e.stopPropagation()
        if (e.target === e.currentTarget) beiSchliessen()
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          e.stopPropagation()
          beiSchliessen()
        }
      }}
    >
      <div className="videospieler-rahmen">
        <div className="videospieler-kopf">
          <p className="videospieler-titel">
            <strong>{titel}</strong>
            {zeiten && <small>{zeiten}</small>}
          </p>
          <button ref={zu} type="button" className="kopf-knopf videospieler-zu" aria-label="Video schließen" title="Schließen (Esc)" onClick={beiSchliessen}>
            <Symbol name="schliessen" />
          </button>
        </div>
        <div className="videospieler-bild">
          <iframe
            // youtube-nocookie: YouTube setzt erst beim Abspielen Cookies; Referrer nötig, sonst verweigert YouTube das Einbetten
            src={einbettAdresse(knopf)}
            title={titel}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
            allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin"
          />
        </div>
        <p className="videospieler-hinweis">
          Bleibt das Bild leer, sperrt vielleicht das Schulnetz YouTube oder das Video darf nicht eingebettet werden –{' '}
          <a href={youtubeAdresse(knopf)} target="_blank" rel="noopener noreferrer">
            bei YouTube öffnen
          </a>
          .
        </p>
      </div>
    </div>,
    document.body,
  )
}
