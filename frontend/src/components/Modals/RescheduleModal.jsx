import { useEffect, useState } from 'react'
import { getRescheduleSlots, rescheduleBooking } from '../../api/bookings'
import { addDays, BOOKING_WINDOW_DAYS, getBookingError, salonDate, salonTime } from '../../utils/booking'
import Modal from './Modal'

export default function RescheduleModal({ booking, token, onClose, onSaved }) {
  const today = salonDate()
  const lastDate = addDays(today, BOOKING_WINDOW_DAYS)
  const [date, setDate] = useState(() => salonDate(booking.start_at))
  const [selected, setSelected] = useState(null)
  const [result, setResult] = useState(null)
  const [revision, setRevision] = useState(0)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const validDate = date && date >= today && date <= lastDate
  const key = `${date}:${revision}`
  const current = result?.key === key ? result : null

  useEffect(() => {
    if (!validDate) return
    const controller = new AbortController()
    getRescheduleSlots(booking.id, date, token, controller.signal)
      .then((slots) => {
        if (!controller.signal.aborted) setResult({ key, slots })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({ key, error: getBookingError(error, 'Не удалось загрузить свободное время.') })
        }
      })
    return () => controller.abort()
  }, [booking.id, date, key, token, validDate])

  async function save() {
    if (!selected || !current?.slots || saving) return
    setSaving(true)
    setSaveError('')
    try {
      const updated = await rescheduleBooking(booking.id, {
        start_at: selected.start_at,
        expected_start_at: booking.start_at,
        workplace: selected.workplace_id,
      }, token)
      onSaved(updated)
    } catch (error) {
      setSaveError(getBookingError(error, 'Не удалось перенести запись.'))
      setSelected(null)
      setRevision((value) => value + 1)
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open onClose={() => !saving && onClose()} title="Перенести запись"
      subtitle={`Текущий визит: ${salonDate(booking.start_at).split('-').reverse().join('.')} в ${salonTime(booking.start_at)}`}
      footer={<button type="button" disabled={!selected || !current?.slots || saving} onClick={save}
        className="rounded-xl bg-[var(--color-plum)] px-4 py-2 font-medium text-white disabled:opacity-50">
        {saving ? 'Сохраняем…' : 'Подтвердить перенос'}
      </button>}>
      <label className="block text-sm font-medium">
        Новая дата
        <input type="date" value={date} min={today} max={lastDate} disabled={saving}
          className="mt-2 block rounded-lg border border-[var(--color-sand)] px-3 py-2"
          onChange={(event) => {
            setDate(event.target.value)
            setSelected(null)
            setSaveError('')
          }} />
      </label>
      <p className="mt-4 text-sm font-medium">Свободное время по Москве</p>
      {validDate && !current && <p role="status">Проверяем расписание…</p>}
      {current?.error && <p role="alert" className="text-[#8e3f4a]">{current.error}</p>}
      {current?.slots?.length === 0 && <p role="status">На эту дату нет свободного времени.</p>}
      <div className="mt-2 flex flex-wrap gap-2">
        {current?.slots?.map((slot) => (
          <button key={slot.start_at} type="button" disabled={saving} onClick={() => setSelected(slot)}
            aria-pressed={selected?.start_at === slot.start_at}
            className="rounded-lg border border-[var(--color-plum)] px-3 py-2 aria-pressed:bg-[var(--color-plum)] aria-pressed:text-white">
            {salonTime(slot.start_at)}–{salonTime(slot.end_at)}
          </button>
        ))}
      </div>
      {saveError && <p role="alert" className="mt-4 text-[#8e3f4a]">{saveError}</p>}
    </Modal>
  )
}
