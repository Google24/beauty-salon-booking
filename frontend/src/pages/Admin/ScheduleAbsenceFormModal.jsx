import { CheckboxField, Field, SelectField, inputClass } from '../../components/AdminUI'
import Modal from '../../components/Modals/Modal'
import { ABSENCE_REASONS, WEEKDAYS } from '../../utils/admin'

export default function ScheduleAbsenceFormModal({
  kind, sectionTitle, editing, saving, form, setForm, masterOptions, handleSubmit, onClose,
}) {
  return (
    <Modal
      open={Boolean(editing)}
      onClose={() => !saving && onClose()}
      title={editing?.id ? 'Редактировать запись' : `Новая запись: ${sectionTitle.toLowerCase()}`}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-[var(--color-sand)] px-4 py-2 text-sm text-[var(--color-plum)] disabled:opacity-50"
          >
            Отмена
          </button>
          <button
            type="submit"
            form="schedule-absence-form"
            disabled={saving}
            className="rounded-xl bg-[var(--color-plum)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Сохранение...' : 'Сохранить'}
          </button>
        </>
      }
    >
      <form id="schedule-absence-form" onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Мастер"
          value={form.master}
          onChange={(event) => setForm({ ...form, master: event.target.value })}
          options={masterOptions}
          placeholder="Выберите мастера"
          className="sm:col-span-2"
        />

        {kind === 'schedules' ? (
          <>
            <SelectField
              label="День недели"
              value={form.weekday}
              onChange={(event) => setForm({ ...form, weekday: event.target.value })}
              options={WEEKDAYS.map((day) => ({ value: String(day.value), label: day.label }))}
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Начало смены">
                <input
                  type="time"
                  value={form.start_time}
                  onChange={(event) => setForm({ ...form, start_time: event.target.value })}
                  className={inputClass}
                  required
                />
              </Field>
              <Field label="Конец смены">
                <input
                  type="time"
                  value={form.end_time}
                  onChange={(event) => setForm({ ...form, end_time: event.target.value })}
                  className={inputClass}
                  required
                />
              </Field>
            </div>
            <div className="sm:col-span-2">
              <CheckboxField
                label="Выходной день"
                description="Мастер не принимает в этот день недели"
                checked={form.is_day_off}
                onChange={(event) => setForm({ ...form, is_day_off: event.target.checked })}
              />
            </div>
          </>
        ) : (
          <>
            <Field label="Дата начала">
              <input
                type="date"
                value={form.start_date}
                onChange={(event) => setForm({ ...form, start_date: event.target.value })}
                className={inputClass}
                required
              />
            </Field>
            <Field label="Дата окончания">
              <input
                type="date"
                value={form.end_date}
                onChange={(event) => setForm({ ...form, end_date: event.target.value })}
                className={inputClass}
                required
              />
            </Field>
            <SelectField
              label="Причина"
              value={form.reason}
              onChange={(event) => setForm({ ...form, reason: event.target.value })}
              options={Object.entries(ABSENCE_REASONS).map(([value, label]) => ({ value, label }))}
            />
            <Field label="Комментарий">
              <input
                value={form.comment}
                onChange={(event) => setForm({ ...form, comment: event.target.value })}
                className={inputClass}
              />
            </Field>
          </>
        )}
      </form>
    </Modal>
  )
}
