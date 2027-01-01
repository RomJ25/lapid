import { useSyncExternalStore } from 'react'
import { ChevronDown } from 'lucide-react'
import { getMotion, listenMotion, setMotion, systemReduced, type MotionChoice } from './preference'

export function MotionOptions() {
  const mode = useSyncExternalStore(listenMotion, getMotion)
  const system = useSyncExternalStore(listenMotion, systemReduced)
  return (
    <label className="motionOptions">
      <span>מעברים ותנועה</span>
      <span className="motionPick">
        <select value={mode} onChange={(e) => setMotion(e.target.value as MotionChoice)}>
          <option value="system">לפי המערכת · {system ? 'מופחתת' : 'מלאה'}</option>
          <option value="full">תנועה מלאה</option>
          <option value="still">ללא תנועה</option>
        </select>
        <ChevronDown />
      </span>
    </label>
  )
}
