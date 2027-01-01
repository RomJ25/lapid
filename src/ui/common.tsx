import {
  type ReactNode,
  type RefObject,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  memo,
} from 'react'
import { ChevronDown, X } from 'lucide-react'
import { appTile } from './art.js'
import { observeSize } from './playback'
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
/** Marks the edges of a scrolling box that still hide content, so CSS can fade them.
    A new `view` tells it that the box itself was replaced. */
export function useMore(ref: RefObject<HTMLElement | null>, view?: unknown) {
  useEffect(() => {
    const box = ref.current
    if (!box) return
    const update = () => {
      const across = box.scrollWidth - box.clientWidth - Math.abs(box.scrollLeft),
        down = box.scrollHeight - box.clientHeight - box.scrollTop
      box.toggleAttribute('data-more-x', across > 2)
      box.toggleAttribute('data-more-y', down > 2)
    }
    update()
    box.addEventListener('scroll', update, { passive: true })
    const stop = [box, box.firstElementChild].map((el) => el && observeSize(el, update))
    return () => {
      box.removeEventListener('scroll', update)
      stop.forEach((end) => end?.())
    }
  }, [ref, view])
}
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
  useMore(ref)
  // A layout effect still runs its cleanup while the dialog is in the page, which
  // is the last moment focus can go back to the control that opened it.
  useLayoutEffect(() => {
    const el = ref.current!,
      opener = document.activeElement
    if (typeof el.showModal === 'function') el.showModal()
    else el.setAttribute('open', '')
    return () => {
      el.close?.()
      const now = document.activeElement
      if (now && now !== document.body && !el.contains(now)) return
      if (opener instanceof HTMLElement || opener instanceof SVGElement)
        opener.focus({ preventScroll: true })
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
