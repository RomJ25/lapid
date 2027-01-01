import { exact, levelText, unitNote } from '../config/catalog'
import { day, hourlyClock } from '../insights/time'
import type { Incident } from './contract'
import { Modal } from '../ui/common'
import { ProcedureButton } from './Procedure'
// The full reading behind an alert, with the procedure one press away.
export function AlertDetails({
  item,
  failedSync,
  procedure,
  close,
}: {
  item?: Incident
  failedSync: boolean
  procedure: () => void
  close: () => void
}) {
  return (
    <Modal title="פרטי החריגה" close={close}>
      <ProcedureButton open={procedure} />
      {!item && (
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
    </Modal>
  )
}
