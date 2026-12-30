import { RadioTower, RotateCcw } from 'lucide-react'
import { display, levelText } from '../config/catalog'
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
            <strong>{levelText[item.severity]}</strong>
            <small>
              {day(item.hour)} · <bdi>{hourlyClock(item.hour)}</bdi>
            </small>
          </div>
          <h3>{item.def.issue}</h3>
          <p>{item.def.description}</p>
          <dl>
            {[
              ['שיא שעתי', display(item.peak, item.def.unit)],
              ['סף התרעה', display(item.def.limits[0], item.def.unit)],
              ['ממוצע שעתי', display(item.total / item.checks, item.def.unit)],
              ['מספר בדיקות', item.checks],
            ].map(([label, val]) => (
              <div key={label}>
                <dt>{label}</dt>
                <dd dir="ltr">{val}</dd>
              </div>
            ))}
          </dl>
          {item.severity > 1 && (
            <p className="severityThreshold">
              {levelText[item.severity]} מתחילה ב־
              <bdi dir="ltr">{display(item.def.limits[item.severity - 1], item.def.unit)}</bdi>.
            </p>
          )}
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
