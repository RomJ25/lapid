import { useEffect, useRef, useState } from 'react'
import { MotionOptions } from './MotionOptions'
import { listenMotion } from './preference'
import { motionReport, localOnly, setLocal } from './motion'

export function MotionCheck() {
  const dialog = useRef<HTMLDialogElement>(null)
  const [rows, show] = useState<ReturnType<typeof motionReport>>()
  const [local, select] = useState(localOnly)
  function dismiss() {
    dialog.current?.close?.()
    show(undefined)
  }
  useEffect(() => {
    function open() {
      show(motionReport())
    }
    function press(e: KeyboardEvent) {
      if (e.altKey && e.shiftKey && e.code === 'KeyM' && !e.repeat) {
        e.preventDefault()
        if (dialog.current?.open) dismiss()
        else open()
      }
    }
    if (new URLSearchParams(location.search).get('motion') === 'check') open()
    window.addEventListener('keydown', press)
    return () => window.removeEventListener('keydown', press)
  }, [])
  useEffect(() => {
    if (!rows || !dialog.current || dialog.current.open) return
    if (typeof dialog.current.showModal === 'function') dialog.current.showModal()
    else dialog.current.setAttribute('open', '')
  }, [rows])
  useEffect(
    () =>
      listenMotion(() => {
        if (dialog.current?.open) show(motionReport())
      }),
    [],
  )
  if (!rows) return null
  return (
    <dialog
      onClose={() => show(undefined)}
      className="motionCheck"
      ref={dialog}
      aria-labelledby="motionHeading"
      dir="rtl"
    >
      <h2 id="motionHeading">בדיקת מעברים</h2>
      <p>
        נסו סיור במפה, מעבר בין מסכים והגדלה בגרף. פתחו שוב עם <bdi>Alt + Shift + M</bdi> כדי לראות
        את התוצאה.
      </p>
      <MotionOptions />
      <dl>
        {rows &&
          Object.entries(rows).map(([title, value]) => (
            <div key={title}>
              <dt>{title}</dt>
              <dd>
                <bdi>{value}</bdi>
              </dd>
            </div>
          ))}
      </dl>
      <label>
        <input
          type="checkbox"
          checked={local}
          onChange={(e) => {
            setLocal(e.target.checked)
            select(e.target.checked)
          }}
        />{' '}
        שימוש במעברים מקומיים עד לרענון הדף
      </label>
      <p>
        הבדיקה מקומית. זמני הציור מתייחסים למפה בלבד ואינם כוללים את הצגת התמונה על המסך. הגדרת
        הפחתת התנועה נשמרת.
      </p>
      <button onClick={dismiss}>סגירה</button>
    </dialog>
  )
}
