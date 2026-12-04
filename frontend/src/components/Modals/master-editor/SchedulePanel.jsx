import { useState } from 'react'
import toast from 'react-hot-toast'
import AdminTable from '../../AdminTable'
import { BoolBadge, CheckboxField, Field, SelectField, inputClass } from '../../AdminUI'
import { createSchedule, updateSchedule, deleteSchedule, unwrapList } from '../../../api/admin'
import { errorText, WEEKDAYS } from '../../../utils/admin'

const EMPTY_SCHEDULE = { weekday: '0', start_time: '09:00', end_time: '18:00', is_day_off: false }

export default function SchedulePanel({ master, schedulesState }) {
  const [scheduleForm, setScheduleForm] = useState(EMPTY_SCHEDULE)
  const [editingSchedule, setEditingSchedule] = useState(null)
  const [busy, setBusy] = useState(false)
  const schedules = unwrapList(schedulesState.data)

  async function saveSchedule(event) {
    event.preventDefault()
    setBusy(true)

    try {
      const payload = {
        master: master.id,
        weekday: Number(scheduleForm.weekday),
        start_time: scheduleForm.start_time,
        end_time: scheduleForm.end_time,
        is_day_off: scheduleForm.is_day_off,
      }

      const saved = editingSchedule
        ? await updateSchedule(editingSchedule.id, payload)
        : await createSchedule(payload)

      schedulesState.setData((current) => {
        const list = unwrapList(current)

        return {
          ...(Array.isArray(current) ? {} : current),
          results: editingSchedule
            ? list.map((item) => (item.id === editingSchedule.id ? saved : item))
            : [saved, ...list],
        }
      })

      setScheduleForm(EMPTY_SCHEDULE)
      setEditingSchedule(null)
      toast.success(editingSchedule ? 'Смена обновлена' : 'Смена добавлена')
    } catch (error) {
      toast.error(errorText(error, 'Не удалось сохранить расписание'))
    } finally {
      setBusy(false)
    }
  }

  async function removeSchedule(row) {
    setBusy(true)

    try {
      await deleteSchedule(row.id)
      schedulesState.setData((current) => ({
        ...(Array.isArray(current) ? {} : current),
        results: unwrapList(current).filter((item) => item.id !== row.id),
      }))
      toast.success('Смена удалена')
    } catch (error) {
      toast.error(errorText(error, 'Не удалось удалить смену'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <form onSubmit={saveSchedule} className="grid gap-3 rounded-xl bg-[var(--color-ivory)] p-4 sm:grid-cols-5">
        <SelectField
          label="День недели"
          value={scheduleForm.weekday}
          onChange={(event) => setScheduleForm({ ...scheduleForm, weekday: event.target.value })}
          options={WEEKDAYS.map((day) => ({ value: String(day.value), label: day.label }))}
        />
        <Field label="Начало">
          <input
            type="time"
            value={scheduleForm.start_time}
            onChange={(event) => setScheduleForm({ ...scheduleForm, start_time: event.target.value })}
            className={`${inputClass} min-h-10 text-xs`}
            required
          />
        </Field>
        <Field label="Конец">
          <input
            type="time"
            value={scheduleForm.end_time}
            onChange={(event) => setScheduleForm({ ...scheduleForm, end_time: event.target.value })}
            className={`${inputClass} min-h-10 text-xs`}
            required
          />
        </Field>
        <div className="flex items-end">
          <CheckboxField
            label="Выходной"
            checked={scheduleForm.is_day_off}
            onChange={(event) =>
              setScheduleForm({ ...scheduleForm, is_day_off: event.target.checked })
            }
          />
        </div>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            disabled={busy}
            className="h-10 rounded-xl bg-[var(--color-plum)] px-4 text-xs font-medium text-white disabled:opacity-50"
          >
            {editingSchedule ? 'Обновить' : '+ Добавить'}
          </button>
          {editingSchedule && (
            <button
              type="button"
              onClick={() => {
                setEditingSchedule(null)
                setScheduleForm(EMPTY_SCHEDULE)
              }}
              className="h-10 rounded-xl border border-[var(--color-sand)] px-3 text-xs text-[var(--color-muted)]"
            >
              Отмена
            </button>
          )}
        </div>
      </form>

      <AdminTable
        compact
        pageSize={10}
        loading={schedulesState.loading}
        rows={schedules}
        emptyText="Расписание ещё не задано"
        columns={[
          {
            key: 'weekday',
            label: 'День',
            sortable: true,
            render: (row) => row.weekday_name || WEEKDAYS[row.weekday]?.label || row.weekday,
          },
          { key: 'start_time', label: 'Начало', render: (row) => row.start_time?.slice(0, 5) },
          { key: 'end_time', label: 'Конец', render: (row) => row.end_time?.slice(0, 5) },
          { key: 'is_day_off', label: 'Выходной', render: (row) => <BoolBadge value={row.is_day_off} /> },
          {
            key: 'actions',
            label: '',
            render: (row) => (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingSchedule(row)
                    setScheduleForm({
                      weekday: String(row.weekday),
                      start_time: row.start_time?.slice(0, 5) || '09:00',
                      end_time: row.end_time?.slice(0, 5) || '18:00',
                      is_day_off: Boolean(row.is_day_off),
                    })
                  }}
                  className="rounded-lg border border-[var(--color-sand)] px-2 py-1 text-xs text-[var(--color-plum)]"
                >
                  Изменить
                </button>
                <button
                  type="button"
                  onClick={() => removeSchedule(row)}
                  className="rounded-lg border border-[#d6aeb3] px-2 py-1 text-xs text-[#8e3f4a]"
                >
                  Удалить
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
