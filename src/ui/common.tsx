import { type ReactNode, useEffect, useId, useRef, memo } from 'react'
import { ChevronDown, X } from 'lucide-react'
import { appTile } from './art.js'
export const Glyph = memo(function Glyph({
  index,
  small = false,
}: {
  index: number
  small?: boolean
}) {
  const id = useId().replace(/[^a-z0-9]/gi, '')
  // Artwork only uses local SVG primitives, a numeric palette and this React ID.
  return (
    <span
      className={'glyph' + (small ? ' small' : '')}
      aria-hidden="true"
      dangerouslySetInnerHTML={{ __html: appTile(index, 'l' + id, small) }}
    />
  )
})
export function Modal({
  title,
  mark,
  children,
  close,
}: {
  title: string
  mark?: ReactNode
  children: ReactNode
  close: () => void
}) {
  const ref = useRef<HTMLDialogElement>(null)
  const id = useId()
  useEffect(() => {
    const el = ref.current!
    if (typeof el.showModal === 'function') el.showModal()
    else el.setAttribute('open', '')
    return () => {
      el.close?.()
    }
  }, [])
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close()
      }}
    >
      <article>
        <header>
          <h2 id={id}>
            {mark}
            {title}
          </h2>
          <button className="square" aria-label="סגירה" onClick={close}>
            <X />
          </button>
        </header>
        <div className="modalBody">{children}</div>
      </article>
    </dialog>
  )
}
export function Picker({
  value,
  children,
  label,
  onChange,
}: {
  value: number | string
  children: ReactNode
  label: string
  onChange: (v: string) => void
}) {
  return (
    <div className="picker">
      <select value={value} aria-label={label} onChange={(e) => onChange(e.target.value)}>
        {children}
      </select>
      <ChevronDown />
    </div>
  )
}
export function download(blob: Blob, name: string) {
  const a = document.createElement('a'),
    url = URL.createObjectURL(blob)
  a.href = url
  a.download = name
  document.body.append(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 10000)
}
