import { salonTime, statusLabels } from '../utils/booking'

const statusStyles = {
  new: 'bg-[var(--color-sand)]/70 text-[var(--color-plum)]',
  confirmed: 'bg-[var(--color-plum)]/10 text-[var(--color-plum-deep)]',
  in_progress: 'bg-[var(--color-gold)]/25 text-[#8a6a2f]',
  done: 'bg-[#dfeadd] text-[#3f7659]',
  cancelled: 'bg-[#f1dfe1] text-[#8e3f4a]',
  no_show: 'bg-[var(--color-blush)]/25 text-[#8e3f4a]',
}

export default function MasterBookingCard({ booking, now, busy, onStatus }) {
  const started = Date.parse(booking.start_at) <= now
  const actions = {
    new: [['confirmed', 'Подтвердить']],
    confirmed: started ? [['in_progress', 'Начать визит'], ['no_show', 'Отметить неявку']] : [],
    in_progress: [['done', 'Завершить визит']],
  }[booking.status] || []

  const startDate = new Date(booking.start_at)
  const endDate = booking.end_at ? new Date(booking.end_at) : null
  const services = (booking.services || [])
    .map((service) => service.service_name)
    .join(', ')
  const client =
    [booking.client_first_name, booking.client_last_name]
      .filter(Boolean)
      .join(' ') ||
    booking.client_email ||
    "Клиент"

  return (
    <article
      key={booking.id}
      className="rounded-2xl bg-[var(--color-white)] p-6 shadow-[0_14px_35px_rgba(74,48,71,0.1)] ring-1 ring-[var(--color-sand)]/70"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="text-lg font-semibold text-[var(--color-plum)]">
            {salonTime(startDate)}
            {endDate && (
              <span className="text-[var(--color-muted)]"> — {salonTime(endDate)}</span>
            )}
          </p>
          <span className="mt-2 inline-flex items-center gap-2 rounded-full bg-[var(--color-sand)]/45 px-3 py-1 text-xs font-medium text-[var(--color-plum)]">
            <span aria-hidden="true">◇</span>
            {booking.workplace_name || 'Рабочее место не указано'}
          </span>
        </div>
        <span
          className={`shrink-0 rounded-full px-3 py-1 text-xs font-medium ${
            statusStyles[booking.status] || 'bg-[var(--color-sand)]/60 text-[var(--color-plum)]'
          }`}
        >
          {statusLabels[booking.status] || booking.status}
        </span>
      </div>

      <dl className="mt-5 space-y-3 text-sm">
        <div>
          <dt className="text-[var(--color-muted)]">Услуга</dt>
          <dd className="mt-1 font-medium text-[var(--color-ink)]">
            {services || 'Услуга не указана'}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">Клиент</dt>
          <dd className="mt-1 font-medium text-[var(--color-ink)]">{client}</dd>
          {booking.client_phone && (
            <dd className="mt-1 text-xs text-[var(--color-muted)]">{booking.client_phone}</dd>
          )}
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">Стоимость</dt>
          <dd className="mt-1 font-medium text-[var(--color-ink)]">
            {booking.total_price != null
              ? `${Number(booking.total_price).toLocaleString('ru-RU')} ₽`
              : '—'}
          </dd>
        </div>
        <div>
          <dt className="text-[var(--color-muted)]">Комментарий</dt>
          <dd className="mt-1 text-[var(--color-ink)]">
            {booking.comment || 'Комментарий отсутствует'}
          </dd>
        </div>
      </dl>
      {actions.length > 0 && (
        <div className="mt-4 flex flex-wrap gap-2">
          {actions.map(([status, label]) => (
            <button key={status} type="button" disabled={busy} onClick={() => onStatus(booking.id, status)}
              className="rounded-lg border border-[var(--color-plum)] px-3 py-2 text-sm text-[var(--color-plum)] disabled:opacity-60">
              {label}
            </button>
          ))}
        </div>
      )}
    </article>
  )
}
