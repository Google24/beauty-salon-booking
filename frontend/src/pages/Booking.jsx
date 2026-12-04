import { useEffect, useRef, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { createBooking, getSlots, joinWaitlist } from '../api/bookings'
import { getMasters } from '../api/masters'
import { getServices } from '../api/services'
import BookingSlots from '../components/BookingSlots'
import { useAuth } from '../context/AuthContext'
import { addDays, BOOKING_WINDOW_DAYS, getBookingError, salonDate } from '../utils/booking'

const inputClass = 'min-h-11 w-full rounded-xl border border-[var(--color-sand)] bg-[var(--color-ivory)] px-3 py-2 text-[var(--color-ink)]'

export default function Booking() {
  const navigate = useNavigate()
  const [params] = useSearchParams()
  const { token, user } = useAuth()
  const today = salonDate()
  const lastDate = addDays(today, BOOKING_WINDOW_DAYS)
  const [masterId, setMasterId] = useState(params.get('master') || '')
  const [serviceId, setServiceId] = useState(params.get('service') || '')
  const [date, setDate] = useState(params.get('date') || today)
  const [catalog, setCatalog] = useState(null)
  const [catalogError, setCatalogError] = useState('')
  const [listing, setListing] = useState(null)
  const [refresh, setRefresh] = useState(0)
  const [selectedSlot, setSelectedSlot] = useState(null)
  const [comment, setComment] = useState('')
  const [bookingLoading, setBookingLoading] = useState(false)
  const [bookingError, setBookingError] = useState('')
  const [search, setSearch] = useState(null)
  const nextSearch = useRef(null)

  useEffect(() => {
    let active = true
    Promise.all([getMasters(), getServices()])
      .then(([masters, services]) => {
        if (active) setCatalog({ masters, services })
      })
      .catch(() => {
        if (active) setCatalogError('Не удалось загрузить каталог. Обновите страницу.')
      })
    return () => { active = false }
  }, [])

  const services = catalog?.services || []
  const selectedService = services.find((service) => String(service.id) === serviceId)
  const masters = (catalog?.masters || []).filter((master) =>
    !selectedService || master.services?.some((service) => service.service_id === selectedService.id),
  )
  const master = masters.find((item) => String(item.id) === masterId)
  const serviceOptions = !selectedService && master
    ? services.filter((service) => master.services?.some((item) => item.service_id === service.id))
    : services
  const canLoad = Boolean(master && selectedService && date >= today && date <= lastDate)
  const selectionKey = canLoad ? `${masterId}/${serviceId}/${date}/${refresh}` : ''

  useEffect(() => {
    if (!selectionKey) return
    const controller = new AbortController()
    getSlots(masterId, serviceId, date, controller.signal)
      .then((slots) => {
        if (!controller.signal.aborted) setListing({ key: selectionKey, slots })
      })
      .catch((error) => {
        if (!controller.signal.aborted) {
          setListing({ key: selectionKey, error: getBookingError(error, 'Не удалось загрузить свободное время.') })
        }
      })
    return () => controller.abort()
  }, [selectionKey, masterId, serviceId, date])

  useEffect(() => () => nextSearch.current?.abort(), [])

  function resetChoice() {
    nextSearch.current?.abort()
    setSearch(null)
    setSelectedSlot(null)
    setBookingError('')
  }

  function chooseDate(value) {
    resetChoice()
    setDate(value)
  }

  async function findNextDate() {
    nextSearch.current?.abort()
    const controller = new AbortController()
    nextSearch.current = controller
    setSearch({ loading: true })

    try {
      const dates = Array.from({ length: 7 }, (_, index) => addDays(date, index + 1))
        .filter((value) => value <= lastDate)
      const results = await Promise.all(dates.map((value) => getSlots(masterId, serviceId, value, controller.signal)))
      if (controller.signal.aborted) return
      const next = dates[results.findIndex((slots) => slots.length > 0)]
      setSearch(next ? { date: next } : { error: 'На следующие 7 дней свободного времени нет.' })
    } catch (error) {
      if (!controller.signal.aborted) setSearch({ error: getBookingError(error, 'Не удалось проверить ближайшие даты.') })
    }
  }

  async function confirmBooking() {
    if (!selectedSlot || !token || user?.role !== 'client' || bookingLoading) return
    setBookingLoading(true)
    setBookingError('')
    try {
      await createBooking({
        master: Number(masterId),
        service_ids: [Number(serviceId)],
        workplace: selectedSlot.workplace_id,
        start_at: selectedSlot.start_at,
        comment,
      }, token)
      navigate('/my-bookings')
    } catch (error) {
      setBookingError(getBookingError(error, 'Не удалось создать запись.'))
      setSelectedSlot(null)
      setRefresh((value) => value + 1)
    } finally {
      setBookingLoading(false)
    }
  }

  async function requestWaitlist() {
    if (bookingLoading) return
    setBookingLoading(true)
    setBookingError('')
    try {
      await joinWaitlist({ master: Number(masterId), service: Number(serviceId), date }, token)
      navigate('/my-bookings#waitlist')
    } catch (error) {
      setBookingError(getBookingError(error, 'Не удалось добавить заявку в лист ожидания.'))
    } finally {
      setBookingLoading(false)
    }
  }

  function changeService(value) {
    resetChoice()
    setServiceId(value)
    if (value && master && !master.services?.some((service) => String(service.service_id) === value)) setMasterId('')
  }

  const currentListing = listing?.key === selectionKey ? listing : null
  const loginFrom = `/booking?${new URLSearchParams({ master: masterId, service: serviceId, date })}`

  return (
    <section className="mx-auto w-full max-w-3xl">
      <h1 className="text-3xl font-semibold text-[var(--color-plum-deep)]">Онлайн-запись</h1>
      {catalogError && <p className="mt-4 text-[#8e3f4a]" role="alert">{catalogError}</p>}
      {!catalog && !catalogError && <p className="mt-4">Загружаем услуги и мастеров…</p>}
      {catalog && (
        <fieldset disabled={bookingLoading} className="mt-6 grid gap-4 rounded-2xl bg-white p-5 ring-1 ring-[var(--color-sand)] sm:grid-cols-3">
          <label className="grid gap-1 text-sm font-medium">
            Услуга
            <select className={inputClass} value={selectedService ? serviceId : ''} onChange={(event) => changeService(event.target.value)}>
              <option value="">Выберите услугу</option>
              {serviceOptions.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Мастер
            <select className={inputClass} value={master ? masterId : ''} onChange={(event) => { resetChoice(); setMasterId(event.target.value) }}>
              <option value="">{masters.length ? 'Выберите мастера' : 'Нет доступных мастеров'}</option>
              {masters.map((item) => <option key={item.id} value={item.id}>{item.display_name}</option>)}
            </select>
          </label>
          <label className="grid gap-1 text-sm font-medium">
            Дата визита
            <input className={inputClass} type="date" min={today} max={lastDate} value={date} onChange={(event) => chooseDate(event.target.value)} />
          </label>
          {date && (date < today || date > lastDate) && (
            <p className="text-sm text-[#8e3f4a] sm:col-span-3">Выберите дату в пределах ближайших 90 дней.</p>
          )}
          {user?.role === 'client' && (
            <label className="grid gap-1 text-sm font-medium sm:col-span-3">
              Комментарий к записи
              <textarea className={inputClass} rows={2} value={comment} onChange={(event) => setComment(event.target.value)} />
            </label>
          )}
        </fieldset>
      )}
      {canLoad && (
        <BookingSlots
          slots={currentListing?.slots || []} selectedSlot={selectedSlot} selectSlot={setSelectedSlot}
          loading={!currentListing} error={currentListing?.error} selectedDate={date}
          nextDay={() => chooseDate(addDays(date, 1))} canSearchNext={date < lastDate}
          onSearchNext={findNextDate} searchingNext={search?.loading} searchError={search?.error}
          nextDate={search?.date} onSelectDate={chooseDate}
          user={user} loginFrom={loginFrom} onConfirm={confirmBooking}
          bookingLoading={bookingLoading} bookingError={bookingError}
          summary={`${selectedService.name} · ${master.display_name} · ${date.split('-').reverse().join('.')}`}
        />
      )}
      {user?.role === 'client' && currentListing?.slots?.length === 0 && (
        <div className="mt-5">
          <button type="button" onClick={requestWaitlist} disabled={bookingLoading}
            className="min-h-11 rounded-xl bg-[var(--color-plum)] px-4 py-2 font-medium text-white disabled:opacity-50">
            Встать в лист ожидания
          </button>
          {bookingError && <p className="mt-2 text-[#8e3f4a]" role="alert">{bookingError}</p>}
        </div>
      )}
    </section>
  )
}
