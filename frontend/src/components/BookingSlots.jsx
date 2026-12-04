import { Link } from 'react-router-dom'
import { salonTime } from '../utils/booking'

export default function BookingSlots({
  slots, selectedSlot, selectSlot, loading, error, selectedDate, nextDay,
  canSearchNext, onSearchNext, searchingNext, searchError, nextDate, onSelectDate,
  user, loginFrom, onConfirm, bookingLoading, bookingError, summary,
}) {
  if (!selectedDate) return null

  return (
    <section className="mt-8" aria-labelledby="available-times">
      <h2 id="available-times" className="text-xl font-semibold text-[var(--color-plum)]">
        Свободное время по Москве
      </h2>
      <div className="mt-3" aria-live="polite">
        {loading && <p>Проверяем расписание…</p>}
        {error && <p className="text-[#8e3f4a]" role="alert">{error}</p>}
        {!loading && !error && slots.length === 0 && (
          <p>На эту дату свободного времени нет.</p>
        )}
      </div>
      {!loading && !error && slots.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-2">
          {slots.map((slot) => {
            const selected = selectedSlot?.start_at === slot.start_at
            return (
              <button
                key={slot.start_at}
                type="button"
                aria-pressed={selected}
                disabled={bookingLoading}
                onClick={() => selectSlot(slot)}
                className={`rounded-lg border border-[var(--color-plum)] px-4 py-2 tabular-nums ${
                  selected ? 'bg-[var(--color-plum)] text-white' : 'bg-white text-[var(--color-plum)]'
                }`}
              >
                {salonTime(slot.start_at)}–{salonTime(slot.end_at)}
              </button>
            )
          })}
        </div>
      )}
      {!loading && canSearchNext && (
        <div className="mt-4 flex flex-wrap items-center gap-3 text-sm">
          <button type="button" onClick={nextDay} className="underline" disabled={bookingLoading}>
            Следующий день
          </button>
          <button type="button" onClick={onSearchNext} disabled={searchingNext || bookingLoading} className="underline">
            {searchingNext ? 'Ищем…' : 'Найти время на ближайшие 7 дней'}
          </button>
          {nextDate && (
            <button type="button" onClick={() => onSelectDate(nextDate)} className="font-semibold underline">
              Открыть {nextDate.split('-').reverse().join('.')}
            </button>
          )}
          {searchError && <p role="status">{searchError}</p>}
        </div>
      )}
      {selectedSlot && (
        <div className="mt-6 rounded-xl bg-white p-4 ring-1 ring-[var(--color-sand)]">
          <p className="mb-3 text-sm font-medium text-[var(--color-plum-deep)]">
            {summary} · {salonTime(selectedSlot.start_at)}–{salonTime(selectedSlot.end_at)} (МСК)
          </p>
          {!user ? (
            <Link to="/login" state={{ from: loginFrom }} className="font-semibold underline">
              Войти, чтобы записаться
            </Link>
          ) : user.role === 'client' && (
            <button
              type="button"
              onClick={onConfirm}
              disabled={bookingLoading}
              className="min-h-11 rounded-xl bg-[var(--color-plum)] px-5 py-2 font-semibold text-white disabled:opacity-60"
            >
              {bookingLoading ? 'Подтверждаем…' : 'Подтвердить запись'}
            </button>
          )}
        </div>
      )}
      {bookingError && <p className="mt-3 text-[#8e3f4a]" role="alert">{bookingError}</p>}
    </section>
  )
}
