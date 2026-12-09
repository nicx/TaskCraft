import { useLayoutEffect, useRef, useState } from 'react'
import { t } from '../i18n'

const storageKey = 'tc-sidebar-width'
const minWidth = 200
const maxWidth = 480
const defaultWidth = 248

function clampWidth(width: number) {
  return Math.min(maxWidth, Math.max(minWidth, Math.round(width)))
}

function savedWidth() {
  try {
    const width = Number(localStorage.getItem(storageKey))
    if (width > 0 && Number.isFinite(width)) return clampWidth(width)
  } catch {
    // The sidebar still works when browser storage is unavailable.
  }
  return defaultWidth
}

export default function SidebarResizeHandle() {
  const [width, setWidth] = useState(savedWidth)
  const [dragging, setDragging] = useState(false)
  const handle = useRef<HTMLDivElement>(null)
  const drag = useRef<{ x: number; width: number; direction: number } | null>(null)

  useLayoutEffect(() => {
    // Update the grid without re-rendering the navigation tree on every pointer move.
    handle.current?.parentElement?.style.setProperty('--navigation-width', `${width}px`)
    if (dragging) return
    try {
      localStorage.setItem(storageKey, String(width))
    } catch {
      // Keep the chosen width for this visit even without storage.
    }
  }, [width, dragging])

  return (
    <div
      ref={handle}
      className={`sidebar-resize${dragging ? ' dragging' : ''}`}
      role="separator"
      tabIndex={0}
      aria-label={t('Navigation sidebar width')}
      aria-controls="navigation-sidebar"
      aria-orientation="vertical"
      aria-valuemin={minWidth}
      aria-valuemax={maxWidth}
      aria-valuenow={width}
      onPointerDown={(event) => {
        if (!event.isPrimary || event.button !== 0) return
        event.preventDefault()
        const target = event.currentTarget
        target.blur()
        target.setPointerCapture(event.pointerId)
        drag.current = { x: event.clientX, width, direction: getComputedStyle(target).direction === 'rtl' ? -1 : 1 }
        setDragging(true)
      }}
      onPointerMove={(event) => {
        const start = drag.current
        if (start && event.currentTarget.hasPointerCapture(event.pointerId)) {
          setWidth(clampWidth(start.width + start.direction * (event.clientX - start.x)))
        }
      }}
      onLostPointerCapture={() => {
        drag.current = null
        setDragging(false)
      }}
      onDoubleClick={() => setWidth(defaultWidth)}
      onKeyDown={(event) => {
        switch (event.key) {
          case 'ArrowLeft':
          case 'ArrowRight': {
            const rtl = getComputedStyle(event.currentTarget).direction === 'rtl'
            const increase = (event.key === 'ArrowRight') !== rtl
            setWidth((current) => clampWidth(current + (increase ? 16 : -16)))
            break
          }
          case 'Home': setWidth(minWidth); break
          case 'End': setWidth(maxWidth); break
          default: return
        }
        event.preventDefault()
      }}
    />
  )
}
