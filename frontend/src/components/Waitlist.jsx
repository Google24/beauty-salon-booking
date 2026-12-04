import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { confirmWaitlistSlot, getWaitlist, getWaitlistSlots, leaveWaitlist } from '../api/bookings'
import { getBookingError, salonTime } from '../utils/booking'

const buttonClass = 'min-h-10 rounded-lg border border-[var(--color-plum)] px-3 py-2 text-sm text-[var(--color-plum)] disabled:opacity-50'

function WaitlistCard({ entry, token, onRemove, onBooked }) {
  const [revision, setRevision] = useState(0)
  const [result, setResult] = useState(null)
  const [selectedTime, setSelectedTime] = useState('')
  const [busy, setBusy] = useState(false)
  const [actionError, setActionError] = useState('')
  const current = result?.revision === revision ? result : null
  const selected = current?.slots?.find((slot) => slot.start_at === selectedTime)

  function refreshSlots() {
    setSelectedTime('')
    setRevision((value) => value + 1)
  }

  useEffect(() => {
    const controller = new AbortController()
    getWaitlistSlots(entry.id, token, controller.signal)
      .then((slots) => {
        if (!controller.signal.aborted) setResult({ revision, slots })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setResult({ revision, error: getBookingError(error, 'Не удалось проверить свободное время.') })
        }
      })
    return () => controller.abort()
  }, [entry.id, token, revision])

  async function confirm() {
    if (!selected || busy) return
    setBusy(true)
    setActionError('')
    try {
      onBooked(await confirmWaitlistSlot(entry.id, selected, token))
      onRemove(entry.id)
    } catch (error) {
      setActionError(getBookingError(error, 'Не удалось подтвердить время.'))
      refreshSlots()
    } finally {
      setBusy(false)
    }
  }

  async function remove() {
    setBusy(true)
    setActionError('')
    try {
      await leaveWaitlist(entry.id, token)
      onRemove(entry.id)
    } catch (error) {
      setActionError(getBookingError(error, 'Не удалось удалить заявку.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <article className="space-y-3 rounded-xl bg-white p-4 ring-1 ring-[var(--color-sand)]">
      <h3 className="font-semibold text-[var(--color-plum)]">{entry.service_name}</h3>
      <p className="text-sm">{entry.master_name} · {entry.date.split('-').reverse().join('.')}</p>
      {!current && <p role="status">Проверяем расписание…</p>}
      {current?.error && <p role="alert">{current.error}</p>}
      {current?.slots?.length === 0 && <p role="status">Пока нет свободного времени.</p>}
      {current?.slots?.length > 0 && (
        <div className="flex flex-wrap items-end gap-3">
          <label className="grid gap-1 text-sm">
            Свободное время по Москве
            <select className={buttonClass} value={selectedTime} disabled={busy}
              onChange={(event) => setSelectedTime(event.target.value)}>
              <option value="">Выберите время</option>
              {current.slots.map((slot) => (
                <option key={slot.start_at} value={slot.start_at}>
                  {salonTime(slot.start_at)}–{salonTime(slot.end_at)}
                </option>
              ))}
            </select>
          </label>
          <button type="button" className={buttonClass} disabled={!selected || busy} onClick={confirm}>
            Подтвердить запись
          </button>
        </div>
      )}
      {actionError && <p className="text-[#8e3f4a]" role="alert">{actionError}</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" className={buttonClass} onClick={refreshSlots} disabled={!current || busy}>
          Обновить время
        </button>
        <button type="button" className={buttonClass} onClick={remove} disabled={busy}>Покинуть лист</button>
      </div>
    </article>
  )
}

export default function Waitlist({ token, onBooked }) {
  const { hash } = useLocation()
  const [entries, setEntries] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (hash === '#waitlist') document.getElementById('waitlist')?.scrollIntoView()
  }, [hash])

  useEffect(() => {
    const controller = new AbortController()
    getWaitlist(token, controller.signal)
      .then((data) => {
        if (!controller.signal.aborted) setEntries(Array.isArray(data) ? data : data.results)
      })
      .catch((requestError) => {
        if (!controller.signal.aborted) setError(getBookingError(requestError, 'Не удалось загрузить лист ожидания.'))
      })
    return () => controller.abort()
  }, [token])

  return (
    <section id="waitlist" className="mt-10 space-y-4">
      <h2 className="text-2xl font-semibold text-[var(--color-plum)]">Лист ожидания</h2>
      {error && <p role="alert">{error}</p>}
      {!entries && !error && <p role="status">Загружаем заявки…</p>}
      {entries?.length === 0 && <p>У вас пока нет заявок в листе ожидания.</p>}
      {entries?.map((entry) => (
        <WaitlistCard key={entry.id} entry={entry} token={token} onBooked={onBooked}
          onRemove={(id) => setEntries((current) => current.filter((item) => item.id !== id))} />
      ))}
    </section>
  )
}
