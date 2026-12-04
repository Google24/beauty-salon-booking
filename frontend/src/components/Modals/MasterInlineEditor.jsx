import { useState } from 'react'
import { Tabs } from '../AdminUI'
import { getAbsences, getMasterServices, getSchedules, unwrapList } from '../../api/admin'
import { useAdminData } from '../../hooks/useAdminData'
import AbsencePanel from './master-editor/AbsencePanel'
import SchedulePanel from './master-editor/SchedulePanel'
import ServicePanel from './master-editor/ServicePanel'

export default function MasterInlineEditor({ master, onClose }) {
  const [tab, setTab] = useState('services')

  const servicesState = useAdminData(() => getMasterServices({ master: master.id }), [master.id])
  const schedulesState = useAdminData(() => getSchedules({ master: master.id }), [master.id])
  const absencesState = useAdminData(() => getAbsences({ master: master.id }), [master.id])

  const tabs = [
    { key: 'services', label: 'Услуги', count: unwrapList(servicesState.data).length },
    { key: 'schedules', label: 'Расписание', count: unwrapList(schedulesState.data).length },
    { key: 'absences', label: 'Отсутствия', count: unwrapList(absencesState.data).length },
  ]

  return (
    <div>
      <Tabs tabs={tabs} active={tab} onChange={setTab} />

      <div hidden={tab !== 'services'}>
        <ServicePanel master={master} servicesState={servicesState} />
      </div>
      <div hidden={tab !== 'schedules'}>
        <SchedulePanel master={master} schedulesState={schedulesState} />
      </div>
      <div hidden={tab !== 'absences'}>
        <AbsencePanel master={master} absencesState={absencesState} />
      </div>

      <div className="mt-6 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="rounded-xl border border-[var(--color-sand)] px-4 py-2 text-sm text-[var(--color-plum)]"
        >
          Закрыть
        </button>
      </div>
    </div>
  )
}
