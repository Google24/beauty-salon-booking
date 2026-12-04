import { useState } from 'react'
import toast from 'react-hot-toast'
import { useSearchParams } from 'react-router-dom'
import AdminTable from '../../components/AdminTable'
import {
  ErrorPanel,
  Field,
  FilterPanel,
  PageHeader,
  SelectField,
  StatusBadge,
  TableSection,
  inputClass,
} from '../../components/AdminUI'
import BookingDetailModal from './BookingDetailModal'
import {
  cancelBooking,
  getBookingHistory,
  getBookings,
  getMasters,
  setAdminStatus,
  unwrapList,
} from '../../api/admin'
import { useAdminData, useDebouncedValue } from '../../hooks/useAdminData'
import {
  STATUS_OPTIONS,
  errorText,
  formatDateTime,
  formatMoney,
} from '../../utils/admin'

const EMPTY_STATUS_FORM = { status: '', comment: '' }

export default function AdminBookings() {
  const [searchParams] = useSearchParams()
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search, 300)
  const [statusFilter, setStatusFilter] = useState(() => searchParams.get('status') || '')
  const [masterFilter, setMasterFilter] = useState('')
  const [dateFrom, setDateFrom] = useState('')
  const [dateTo, setDateTo] = useState('')

  const [detailId, setDetailId] = useState(null)
  const [tab, setTab] = useState('common')
  const [statusEditorOpen, setStatusEditorOpen] = useState(false)
  const [statusForm, setStatusForm] = useState(EMPTY_STATUS_FORM)
  const [confirmCancel, setConfirmCancel] = useState(false)
  const [busy, setBusy] = useState(false)

  const { data, setData, loading, error, forbidden, reload } = useAdminData(
    () =>
      getBookings({
        search: debouncedSearch,
        status: statusFilter,
        master: masterFilter,
        date_from: dateFrom,
        date_to: dateTo,
        ordering: '-start_at',
      }),
    [debouncedSearch, statusFilter, masterFilter, dateFrom, dateTo],
  )

  const { data: mastersData } = useAdminData(() => getMasters(), [])
  const masters = unwrapList(mastersData)
  const masterOptions = masters.map((master) => ({
    value: String(master.id),
    label: master.display_name,
  }))

  const bookings = unwrapList(data)
  const detail = bookings.find((booking) => booking.id === detailId) || null

  const historyState = useAdminData(
    () => (detailId ? getBookingHistory(detailId) : Promise.resolve([])),
    [detailId],
  )

  function replaceBooking(updated) {
    setData((current) => {
      const list = unwrapList(current)

      return {
        ...(Array.isArray(current) ? {} : current),
        results: list.map((booking) => (booking.id === updated.id ? { ...booking, ...updated } : booking)),
      }
    })
  }

  function openDetail(booking) {
    setDetailId(booking.id)
    setTab('common')
    setStatusEditorOpen(false)
    setStatusForm({ status: booking.status, comment: '' })
    setConfirmCancel(false)
  }

  function closeDetail() {
    if (busy) return
    setDetailId(null)
    setStatusEditorOpen(false)
    setConfirmCancel(false)
  }

  async function handleStatusChange(event) {
    event.preventDefault()
    if (!detail) return
    setBusy(true)

    try {
      const updated = await setAdminStatus(detail.id, statusForm.status, statusForm.comment)

      replaceBooking(updated)
      historyState.reload()
      setStatusEditorOpen(false)
      setStatusForm({ status: updated.status, comment: '' })
      toast.success('Статус изменён администратором')
    } catch (requestError) {
      toast.error(errorText(requestError, 'Не удалось изменить статус'))
    } finally {
      setBusy(false)
    }
  }

  async function handleCancel() {
    if (!detail) return
    setBusy(true)

    try {
      const updated = await cancelBooking(detail.id)

      replaceBooking(updated)
      historyState.reload()
      setConfirmCancel(false)
      toast.success('Запись отменена')
    } catch (requestError) {
      toast.error(errorText(requestError, 'Не удалось отменить запись'))
    } finally {
      setBusy(false)
    }
  }

  const columns = [
    {
      key: 'id',
      label: 'ID',
      sortable: true,
      render: (row) => <span className="font-medium text-[var(--color-plum)]">#{row.id}</span>,
    },
    {
      key: 'start_at',
      label: 'Начало',
      sortable: true,
      render: (row) => formatDateTime(row.start_at),
    },
    {
      key: 'end_at',
      label: 'Окончание',
      sortable: true,
      render: (row) => formatDateTime(row.end_at),
    },
    {
      key: 'client',
      label: 'Клиент',
      sortable: true,
      sortValue: (row) => row.client_name || row.client_email || '',
      render: (row) => (
        <div>
          <p className="font-medium text-[var(--color-plum)]">{row.client_name || '—'}</p>
          <p className="text-xs text-[var(--color-muted)]">{row.client_email}</p>
        </div>
      ),
    },
    {
      key: 'master',
      label: 'Мастер',
      sortable: true,
      sortValue: (row) => row.master_name || '',
      render: (row) => row.master_name || `Мастер #${row.master}`,
    },
    {
      key: 'workplace',
      label: 'Место',
      sortable: true,
      sortValue: (row) => row.workplace_name || '',
      render: (row) => row.workplace_name || '—',
    },
    {
      key: 'status',
      label: 'Статус',
      sortable: true,
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      key: 'total_price',
      label: 'Цена',
      sortable: true,
      sortValue: (row) => Number(row.total_price),
      render: (row) => formatMoney(row.total_price),
    },
    {
      key: 'actions',
      label: '',
      render: (row) => (
        <button
          type="button"
          onClick={() => openDetail(row)}
          className="rounded-lg border border-[var(--color-sand)] px-3 py-1.5 text-xs text-[var(--color-plum)]"
        >
          Открыть
        </button>
      ),
    },
  ]

  const history = unwrapList(historyState.data)

  return (
    <section>
      <PageHeader
        title="Записи"
        description="Статусы и история. Для админки используется принудительная смена статуса через admin-status."
        actions={
          <button
            type="button"
            onClick={reload}
            className="rounded-xl border border-[var(--color-sand)] bg-[var(--color-white)] px-4 py-2 text-sm text-[var(--color-plum)]"
          >
            Обновить
          </button>
        }
      />

      {forbidden ? (
        <ErrorPanel message="Доступ запрещён" />
      ) : (
        <>
          <FilterPanel>
            <label>
              <span className="mb-1.5 block text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
                Поиск
              </span>
              <input
                type="search"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Клиент, мастер, место"
                className={inputClass}
              />
            </label>
            <SelectField
              label="Статус"
              value={statusFilter}
              onChange={(event) => setStatusFilter(event.target.value)}
              options={STATUS_OPTIONS}
              placeholder="Все статусы"
            />
            <SelectField
              label="Мастер"
              value={masterFilter}
              onChange={(event) => setMasterFilter(event.target.value)}
              options={masterOptions}
              placeholder="Все мастера"
            />
            <div className="grid grid-cols-2 gap-3">
              <Field label="Дата с">
                <input
                  type="date"
                  value={dateFrom}
                  onChange={(event) => setDateFrom(event.target.value)}
                  className={`${inputClass} min-h-10 py-2 text-xs`}
                />
              </Field>
              <Field label="Дата по">
                <input
                  type="date"
                  value={dateTo}
                  onChange={(event) => setDateTo(event.target.value)}
                  className={`${inputClass} min-h-10 py-2 text-xs`}
                />
              </Field>
            </div>
          </FilterPanel>

          <TableSection>
            <AdminTable
              columns={columns}
              rows={bookings}
              loading={loading}
              emptyText="Записи не найдены"
              onRowClick={openDetail}
              pageSize={15}
            />
          </TableSection>

          {error && <ErrorPanel message={errorText(error, 'Не удалось загрузить записи')} />}
        </>
      )}

      <BookingDetailModal
        detail={detail}
        closeDetail={closeDetail}
        confirmCancel={confirmCancel}
        setConfirmCancel={setConfirmCancel}
        handleCancel={handleCancel}
        busy={busy}
        statusEditorOpen={statusEditorOpen}
        setStatusEditorOpen={setStatusEditorOpen}
        statusForm={statusForm}
        setStatusForm={setStatusForm}
        handleStatusChange={handleStatusChange}
        tab={tab}
        setTab={setTab}
        history={history}
        historyLoading={historyState.loading}
      />
    </section>
  )
}
