import { RadioTower, RotateCcw } from 'lucide-react'
import { exact, levelText, unitNote } from '../config/catalog'
import { day, hourlyClock } from '../insights/time'
import type { Incident } from './contract'
import { useProtocol } from './hooks'
import { Modal } from '../ui/common'
export function Guide({
  item,
  expired,
  failedSync,
  close,
}: {
  item?: Incident
  expired: boolean
  failedSync: boolean
  close: () => void
}) {
  const { data, failed, retry } = useProtocol()
  return (
    <Modal title={item ? 'פרטי החריגה' : 'תו״ל תקשורת'} close={close}>
      {expired && (
        <p role="status">השעה שנבחרה מחוץ לטווח המוצג. אפשר להרחיב את הטווח בעזרת השעון.</p>
      )}
      {failedSync && item && (
        <p role="alert">העדכון האחרון נכשל. אלו פרטי הבדיקה האחרונה שהתקבלה.</p>
      )}
      {item && (
        <section className="exception" data-level={item.severity}>
          <div>
            <h3>
              {item.def.issue}
              <span className="sideSr"> · {levelText[item.severity]}</span>
            </h3>
            <small>
              {day(item.hour)} · <bdi>{hourlyClock(item.hour)}</bdi>
            </small>
          </div>
          <p>
            {item.def.description} {unitNote(item.def.unit)}.
          </p>
          <dl>
            {[
              ['שיא שעתי', exact(item.peak)],
              ['סף התרעה', exact(item.def.limits[0])],
              ['ממוצע שעתי', exact(item.total / item.checks)],
              ['מספר בדיקות', item.checks],
            ].map(([label, val]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd dir="ltr">{val}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
      {failed ? (
        <div role="alert">
          טעינת הנוהל נכשלה.{' '}
          <button className="tool" onClick={retry}>
            <RotateCcw />
            ניסיון נוסף
          </button>
        </div>
      ) : !data ? (
        <p role="status">טוען את הנוהל…</p>
      ) : (
        <div className="guide">
          <div>
            <RadioTower />
            <h3>{item ? data.title : data.summary}</h3>
            <small>גרסה {data.revision}</small>
          </div>
          {item && <strong data-level={item.severity}>{data.priority[item.severity]}</strong>}
          <ol>
            {data.steps.map((s, i) => (
              <li key={i}>{s}</li>
            ))}
          </ol>
        </div>
      )}
    </Modal>
  )
}
