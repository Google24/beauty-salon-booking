export const SALON_TIME_ZONE = 'Europe/Moscow'
export const BOOKING_WINDOW_DAYS = 90

const dateFormatter = new Intl.DateTimeFormat('sv-SE', {
  timeZone: SALON_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const timeFormatter = new Intl.DateTimeFormat('ru-RU', {
  timeZone: SALON_TIME_ZONE,
  hour: '2-digit',
  minute: '2-digit',
})

export function salonDate(value = Date.now()) {
  return dateFormatter.format(new Date(value))
}

export function addDays(date, days) {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function salonTime(value) {
  return timeFormatter.format(new Date(value))
}

export function getBookingError(requestError, fallbackMessage) {
  const responseData = requestError?.data

  function firstMessage(value) {
    if (typeof value === 'string') return value.trim() || null
    if (value && typeof value === 'object') {
      for (const item of Object.values(value)) {
        const message = firstMessage(item)
        if (message) return message
      }
    }
    return null
  }

  return (
    firstMessage(responseData?.date) ||
    firstMessage(responseData?.start_at) ||
    firstMessage(responseData?.detail) ||
    firstMessage(responseData) ||
    fallbackMessage
  )
}

export const statusLabels = {
  new: 'Новая',
  confirmed: 'Подтверждена',
  in_progress: 'В процессе',
  done: 'Выполнена',
  cancelled: 'Отменена',
  no_show: 'Клиент не пришёл',
}
