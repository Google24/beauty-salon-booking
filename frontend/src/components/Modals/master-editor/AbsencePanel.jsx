import { useState } from 'react'
import toast from 'react-hot-toast'
import AdminTable from '../../AdminTable'
import { Badge, Field, SelectField, inputClass } from '../../AdminUI'
import { createAbsence, updateAbsence, deleteAbsence, unwrapList } from '../../../api/admin'
import { errorText, ABSENCE_REASONS, formatDate } from '../../../utils/admin'

const EMPTY_ABSENCE = { start_date: '', end_date: '', reason: 'vacation', comment: '' }

export default function AbsencePanel({ master, absencesState }) {
  const [absenceForm, setAbsenceForm] = useState(EMPTY_ABSENCE)
  const [editingAbsence, setEditingAbsence] = useState(null)
  const [busy, setBusy] = useState(false)
  const absences = unwrapList(absencesState.data)

  async function saveAbsence(event) {
    event.preventDefault()
    setBusy(true)

    try {
      const payload = {
        master: master.id,
        start_date: absenceForm.start_date,
        end_date: absenceForm.end_date,
        reason: absenceForm.reason,
        comment: absenceForm.comment,
      }

      const saved = editingAbsence
        ? await updateAbsence(editingAbsence.id, payload)
        : await createAbsence(payload)

      absencesState.setData((current) => {
        const list = unwrapList(current)

        return {
          ...(Array.isArray(current) ? {} : current),
          results: editingAbsence
            ? list.map((item) => (item.id === editingAbsence.id ? saved : item))
            : [saved, ...list],
        }
      })

      setAbsenceForm(EMPTY_ABSENCE)
      setEditingAbsence(null)
      toast.success(editingAbsence ? 'Отсутствие обновлено' : 'Отсутствие добавлено')
    } catch (error) {
      toast.error(errorText(error, 'Не удалось сохранить отсутствие'))
    } finally {
      setBusy(false)
    }
  }

  async function removeAbsence(row) {
    setBusy(true)

    try {
      await deleteAbsence(row.id)
      absencesState.setData((current) => ({
        ...(Array.isArray(current) ? {} : current),
        results: unwrapList(current).filter((item) => item.id !== row.id),
      }))
      toast.success('Отсутствие удалено')
    } catch (error) {
      toast.error(errorText(error, 'Не удалось удалить отсутствие'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <form onSubmit={saveAbsence} className="grid gap-3 rounded-xl bg-[var(--color-ivory)] p-4 sm:grid-cols-5">
        <Field label="Начало">
          <input
            type="date"
            value={absenceForm.start_date}
            onChange={(event) => setAbsenceForm({ ...absenceForm, start_date: event.target.value })}
            className={`${inputClass} min-h-10 text-xs`}
            required
          />
        </Field>
        <Field label="Окончание">
          <input
            type="date"
            value={absenceForm.end_date}
            onChange={(event) => setAbsenceForm({ ...absenceForm, end_date: event.target.value })}
            className={`${inputClass} min-h-10 text-xs`}
            required
          />
        </Field>
        <SelectField
          label="Причина"
          value={absenceForm.reason}
          onChange={(event) => setAbsenceForm({ ...absenceForm, reason: event.target.value })}
          options={Object.entries(ABSENCE_REASONS).map(([value, label]) => ({ value, label }))}
        />
        <Field label="Комментарий">
          <input
            value={absenceForm.comment}
            onChange={(event) => setAbsenceForm({ ...absenceForm, comment: event.target.value })}
            className={`${inputClass} min-h-10 text-xs`}
          />
        </Field>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            disabled={busy}
            className="h-10 rounded-xl bg-[var(--color-plum)] px-4 text-xs font-medium text-white disabled:opacity-50"
          >
            {editingAbsence ? 'Обновить' : '+ Добавить'}
          </button>
          {editingAbsence && (
            <button
              type="button"
              onClick={() => {
                setEditingAbsence(null)
                setAbsenceForm(EMPTY_ABSENCE)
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
        loading={absencesState.loading}
        rows={absences}
        emptyText="Отсутствий нет"
        columns={[
          {
            key: 'start_date',
            label: 'С',
            sortable: true,
            render: (row) => formatDate(row.start_date),
          },
          {
            key: 'end_date',
            label: 'По',
            sortable: true,
            render: (row) => formatDate(row.end_date),
          },
          {
            key: 'reason',
            label: 'Причина',
            render: (row) => <Badge tone="gold">{row.reason_name || ABSENCE_REASONS[row.reason]}</Badge>,
          },
          { key: 'comment', label: 'Комментарий' },
          {
            key: 'actions',
            label: '',
            render: (row) => (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingAbsence(row)
                    setAbsenceForm({
                      start_date: row.start_date,
                      end_date: row.end_date,
                      reason: row.reason,
                      comment: row.comment || '',
                    })
                  }}
                  className="rounded-lg border border-[var(--color-sand)] px-2 py-1 text-xs text-[var(--color-plum)]"
                >
                  Изменить
                </button>
                <button
                  type="button"
                  onClick={() => removeAbsence(row)}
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
