import { useState, useRef, useEffect } from 'react'
import { Bell, Clock3, Map, PanelsTopLeft, ChevronDown, Info, RefreshCw } from 'lucide-react'
import { Torch, useHome } from './Torch'
import { procedureTitle } from '../config/procedure'
import { MotionOptions } from './MotionOptions'
import { HistoryClock } from './HistoryClock'
import { clock, day, duration } from '../insights/time'
import type { Connection } from '../system/client'
import { Modal } from './common'
import { sourcePairs } from '../atlas/lexicon.js'
import { levelText, type Level } from '../config/catalog'
export type Page = 'map' | 'categories' | 'study'
type Props = {
  status: Connection & { retry: () => void }
  page: Page
  go: (page: Page) => void
  minutes: number
  time: (v: number) => void
  alerts: number
  highest: Level
  openProcedure: () => void
  showFeed: () => void
}
export function Header({
  status,
  page,
  go,
  minutes,
  time,
  alerts,
  highest,
  openProcedure,
  showFeed,
}: Props) {
  const [menu, set] = useState<'clock' | 'info' | null>(null)
  const actions = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const { failed, snapshot } = status
  const ready = !!snapshot && !failed,
    top = page === 'map'
  const lit = useHome(ready)
  const label = failed ? 'העדכון נכשל' : snapshot ? 'עודכן ב־' + clock(snapshot.asOf) : 'מתחבר…'
  useEffect(() => {
    if (menu !== 'clock') return
    function outside(e: PointerEvent) {
      if (!actions.current?.contains(e.target as Node)) set(null)
    }
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        set(null)
        button.current?.focus()
      }
    }
    window.addEventListener('keydown', escape)
    document.addEventListener('pointerdown', outside)
    return () => {
      window.removeEventListener('keydown', escape)
      document.removeEventListener('pointerdown', outside)
    }
  }, [menu])
  return (
    <>
      <header className="topbar">
        <div className="brand">
          <h1>
            <button
              className="home"
              title="מפה"
              onClick={() => {
                set(null)
                go('map')
              }}
            >
              <span className="emblem">
                <Torch state={lit ? 'lit' : 'ember'} alive />
              </span>
              <span className="brandName">הלפיד</span>
            </button>
          </h1>
          <div className="brandText">
            <span>{top ? 'רצועת עזה' : 'תקינות המערכת'}</span>
            <small
              className={'network ' + (failed ? 'down' : ready ? 'connected' : '')}
              role="status"
            >
              {label}
            </small>
          </div>
        </div>
        <nav className="tabs" data-side={top ? 'map' : 'analysis'} aria-label="מצב תצוגה">
          <i />
          <button
            onClick={() => {
              set(null)
              go('map')
            }}
            aria-pressed={top}
          >
            <Map />
            מפה
          </button>
          <button
            onClick={() => {
              set(null)
              go('categories')
            }}
            aria-pressed={!top}
          >
            <PanelsTopLeft />
            ניתוח
          </button>
        </nav>
        <div className="actions" ref={actions}>
          <button
            ref={button}
            className="tool clock"
            aria-expanded={menu === 'clock'}
            aria-label={'זמן אחורה · ' + duration(minutes)}
            aria-haspopup="dialog"
            aria-controls={menu === 'clock' ? 'lookback' : undefined}
            onClick={() => set(menu === 'clock' ? null : 'clock')}
          >
            <Clock3 />
            <bdi>{duration(minutes)}</bdi>
            <ChevronDown />
          </button>
          <button
            className="square bell"
            data-level={highest}
            title="התרעות מערכת"
            aria-label={'התרעות מערכת · ' + (snapshot ? alerts : 'אין נתונים')}
            onClick={() => {
              set(null)
              showFeed()
            }}
          >
            <Bell />
            {alerts > 0 && <bdi>{alerts > 99 ? '99+' : alerts}</bdi>}
          </button>
          <button
            className={'square info' + (failed ? ' error' : '')}
            title="מידע על המערכת"
            aria-label="מידע על המערכת"
            onClick={() => set('info')}
          >
            <Info />
          </button>
          {menu === 'clock' && (
            <HistoryClock
              minutes={minutes}
              time={time}
              end={snapshot?.asOf}
              earliest={snapshot?.rows[0]?.hour}
              close={() => {
                set(null)
                button.current?.focus()
              }}
            />
          )}
        </div>
      </header>
      {failed && (
        <div className="offline" role="alert">
          <span>
            {snapshot
              ? 'העדכון נכשל. מוצגים נתונים שמורים מ־' +
                day(snapshot.asOf) +
                ' · ' +
                clock(snapshot.asOf)
              : 'אין חיבור לשירות המדידות'}
          </span>
          <button onClick={status.retry}>
            <RefreshCw />
            ניסיון נוסף
          </button>
        </div>
      )}
      {menu === 'info' && (
        <Modal
          title="הלפיד"
          mark={<Torch state={failed ? 'ember' : 'lit'} />}
          close={() => set(null)}
        >
          <MotionOptions />
          <h3>בדיקות מערכת</h3>
          <p>
            {label} · הבדיקה מתבצעת בכל דקה כשהיישום פתוח. הנתונים נשמרים לפי שעה. בכל קטגוריה נספרת
            התרעה אחת לשעה לפי הערך הגבוה ביותר שנמדד.
          </p>
          <p>רמות החומרה נקבעות לפי הספים של כל בדיקה. שעות ללא נתונים נשארות ריקות.</p>
          <div className="levels">
            {levelText.slice(1).map((v, i) => (
              <span key={v} data-level={i + 1}>
                {v}
              </span>
            ))}
          </div>
          <button
            className="tool procedureAccess"
            onClick={() => {
              set(null)
              openProcedure()
            }}
          >
            <Torch />
            {procedureTitle}
          </button>
          <h3>מפה ומקורות</h3>
          <p>
            הצבעים מסמנים גבולות אזרחיים. אפשר לגרור כדי להזיז את המפה ולהחזיק Shift כדי לסובב אותה.
            הגובה מוגדל להמחשה.
          </p>
          <p>
            מקורות הגבולות והגובה הם{' '}
            <a href="https://data.humdata.org/dataset/cod-ab-pse" target="_blank" rel="noreferrer">
              OCHA / HDX
            </a>{' '}
            ו־
            <a
              href="https://github.com/tilezen/joerd/blob/master/docs/data-sources.md"
              target="_blank"
              rel="noreferrer"
            >
              Mapzen
            </a>
            . תצלום{' '}
            <a href="https://cloudless.eox.at" target="_blank" rel="noreferrer">
              EOX
            </a>{' '}
            מבוסס על נתוני קופרניקוס מהשנים 2016–2017.
          </p>
          <details>
            <summary>מקורות השמות</summary>
            {sourcePairs.map(([name, url]) => (
              <a key={url} href={url} target="_blank" rel="noreferrer">
                {name}
              </a>
            ))}
          </details>
          <a href="./licenses.txt" target="_blank" rel="noreferrer">
            רישיונות וקרדיטים
          </a>
        </Modal>
      )}
    </>
  )
}
