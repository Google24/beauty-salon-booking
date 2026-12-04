import { useEffect, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { Link, NavLink } from 'react-router-dom'
import { getServices } from '../api/services'
import manicurePhoto from '../assets/salon-manicure.jpg'
import SkeletonCard from '../components/SkeletonCard'

const featuredNames = ['классический маникюр', 'маникюр с покрытием гель-лак', 'аппаратный педикюр']

function FeaturedServices({ canBrowseBooking }) {
  const [services, setServices] = useState(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let active = true
    getServices()
      .then((catalog) => {
        const available = catalog.filter((service) => service.is_active !== false)
        const featured = featuredNames.map((name) =>
          available.find((service) => service.name.toLocaleLowerCase('ru-RU') === name),
        ).filter(Boolean)
        const remaining = available.filter((service) => !featured.includes(service))
        if (active) setServices([...featured, ...remaining].slice(0, 3))
      })
      .catch(() => { if (active) setError(true) })
    return () => { active = false }
  }, [])

  return (
    <section aria-labelledby="featured-services">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="featured-services" className="text-3xl font-semibold text-[var(--color-plum-deep)] sm:text-4xl">
          Услуги салона
        </h2>
        <Link to="/services" className="font-semibold text-[var(--color-plum)] underline underline-offset-4">
          Весь каталог
        </Link>
      </div>
      {error && <p className="mt-4 text-[var(--color-plum)]">Не удалось загрузить услуги.</p>}
      {services?.length === 0 && <p className="mt-4 text-[var(--color-plum)]">Услуги пока недоступны.</p>}
      <div className="mt-6 grid gap-5 md:grid-cols-3">
        {!error && !services && Array.from({ length: 3 }, (_, index) => <SkeletonCard key={index} />)}
        {services?.map((service) => (
          <article key={service.id} className="flex min-w-0 flex-col overflow-hidden rounded-2xl bg-[var(--color-white)] shadow-sm ring-1 ring-[var(--color-sand)]">
            {service.image && (
              <img src={service.image} alt="" loading="lazy"
                className="aspect-[3/2] w-full bg-[var(--color-sand)] object-cover"
                onError={(event) => { event.currentTarget.hidden = true }}
              />
            )}
            <div className="flex flex-1 flex-col items-start p-5">
              <h3 className="break-words text-xl font-semibold text-[var(--color-plum-deep)]">{service.name}</h3>
              <p className="mt-2 text-sm text-[var(--color-plum)]">
                <span className="font-semibold">{Number(service.price).toLocaleString('ru-RU')} ₽</span>
                {service.duration_min && <> · {service.duration_min} мин</>}
              </p>
              {canBrowseBooking && <Link
                to={`/booking?service=${encodeURIComponent(service.id)}`}
                aria-label={`Записаться на услугу «${service.name}»`}
                className="mt-auto inline-flex min-h-11 items-center pt-3 font-semibold text-[var(--color-plum)] underline underline-offset-4"
              >
                Записаться
              </Link>}
            </div>
          </article>
        ))}
      </div>
    </section>
  )
}

const benefits = [
  {
    title: 'Опытные мастера',
    description: 'Внимательно подбираем специалиста под ваши пожелания.',
  },
  {
    title: 'Премиальные материалы',
    description: 'Используем качественные продукты и заботимся о результате.',
  },
  {
    title: 'Удобная онлайн-запись',
    description: 'Выберите услугу, мастера и подходящее время за несколько минут.',
  },
  {
    title: 'Атмосфера заботы',
    description: 'Создаём пространство, где можно расслабиться и посвятить время себе.',
  },
]

function Home() {
  const { canBrowseBooking, user } = useAuth()
  const admin = user?.is_superuser || user?.role === 'admin'
  if (admin || user?.role === 'master') {
    const links = admin
      ? [['/admin/bookings', 'Записи салона'], ['/admin/masters', 'Мастера'], ['/admin/reviews', 'Отзывы']]
      : [['/master/bookings', 'Мои рабочие записи'], ['/profile', 'Мой профиль']]
    return (
      <section>
        <h1 className="text-3xl font-semibold text-[var(--color-plum-deep)]">
          {admin ? 'Кабинет администратора' : 'Кабинет мастера'}
        </h1>
        <nav className="mt-6 grid gap-4 sm:grid-cols-2" aria-label="Рабочие разделы">
          {links.map(([to, label]) => (
            <NavLink key={to} to={to} className="rounded-xl bg-white p-5 font-medium text-[var(--color-plum)] ring-1 ring-[var(--color-sand)] hover:underline">
              {label}
            </NavLink>
          ))}
        </nav>
      </section>
    )
  }
  return (
    <div className="space-y-12 sm:space-y-16">
      <section className="grid overflow-hidden rounded-[2rem] bg-[var(--color-plum-deep)] text-[var(--color-white)] shadow-[0_20px_50px_rgba(74,48,71,0.2)] md:grid-cols-[1.15fr_1fr]">
        <div className="self-center px-6 py-10 sm:px-12 sm:py-14">
          <p className="mb-5 text-sm font-medium tracking-[0.24em] text-[var(--color-gold)] uppercase">
            Салон красоты
          </p>
          <h1 className="break-words font-serif text-5xl font-medium leading-[0.98] tracking-tight sm:text-7xl">
            Atelier Beauté
          </h1>
          <p className="mt-6 max-w-xl text-base leading-7 text-[var(--color-sand)] sm:text-lg">
            Маникюр, педикюр и дизайн ногтей.
          </p>
          {canBrowseBooking && <NavLink
            to="/booking"
            className="mt-7 inline-flex rounded-full bg-[var(--color-gold)] px-7 py-3.5 font-semibold text-[var(--color-plum-deep)] shadow-lg transition hover:bg-[var(--color-sand)]"
          >
            Записаться
          </NavLink>}
        </div>
        <div className="relative h-64 bg-[var(--color-sand)] md:h-auto md:min-h-[25rem]">
          <img src={manicurePhoto} alt="Маникюр с молочным покрытием и синим френчем"
            className="absolute inset-0 h-full w-full object-cover object-[50%_44%]" />
        </div>
      </section>

      <FeaturedServices canBrowseBooking={canBrowseBooking} />

      <section>
        <div className="max-w-2xl">
          <p className="mb-3 text-sm font-medium tracking-[0.18em] text-[var(--color-gold-text)] uppercase">
            Почему Atelier Beauté
          </p>
          <h2 className="text-3xl font-semibold text-[var(--color-plum-deep)] sm:text-4xl">
            Красота, которой приятно доверять
          </h2>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map((benefit) => (
            <article
              key={benefit.title}
              className="rounded-2xl bg-[var(--color-white)] p-6 shadow-[0_14px_35px_rgba(74,48,71,0.08)] ring-1 ring-[var(--color-sand)]/70"
            >
              <div className="mb-5 h-2 w-12 rounded-full bg-[var(--color-gold)]" />
              <h3 className="text-lg font-semibold text-[var(--color-plum)]">
                {benefit.title}
              </h3>
              <p className="mt-3 text-sm leading-6 text-[var(--color-muted)]">
                {benefit.description}
              </p>
            </article>
          ))}
        </div>
      </section>
    </div>
  )
}

export default Home
