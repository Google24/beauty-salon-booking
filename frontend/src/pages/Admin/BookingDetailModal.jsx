import AdminTable from '../../components/AdminTable'
import { Badge, Field, SelectField, StatusBadge, Tabs, inputClass } from '../../components/AdminUI'
import Modal from '../../components/Modals/Modal'
import { STATUS_LABELS, STATUS_OPTIONS, formatDateTime, formatMoney } from '../../utils/admin'

export default function BookingDetailModal({
  detail, closeDetail, confirmCancel, setConfirmCancel, handleCancel, busy,
  statusEditorOpen, setStatusEditorOpen, statusForm, setStatusForm, handleStatusChange,
  tab, setTab, history, historyLoading,
}) {
  return (
    <Modal
      open={Boolean(detail)}
      onClose={closeDetail}
      title={`Запись #${detail?.id || ''}`}
      subtitle={detail ? `${formatDateTime(detail.start_at)} — ${formatDateTime(detail.end_at)}` : ''}
      size="xl"
      footer={
        <>
          {confirmCancel ? (
            <div className="mr-auto flex flex-wrap items-center gap-3">
              <span className="text-sm text-[#8e3f4a]">Отменить эту запись?</span>
              <button
                type="button"
                onClick={handleCancel}
                disabled={busy}
                className="rounded-xl bg-[#8e3f4a] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
              >
                {busy ? 'Выполнение...' : 'Да, отменить'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmCancel(false)}
                disabled={busy}
                className="rounded-xl border border-[var(--color-sand)] px-4 py-2 text-sm text-[var(--color-plum)]"
              >
                Нет
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmCancel(true)}
              disabled={busy || detail?.status === 'cancelled'}
              className="mr-auto rounded-xl border border-[#d6aeb3] px-4 py-2 text-sm font-medium text-[#8e3f4a] transition hover:bg-[#fbecee] disabled:cursor-not-allowed disabled:opacity-40"
            >
              Отменить запись
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              setStatusEditorOpen((value) => !value)
              setStatusForm({ status: detail?.status || '', comment: '' })
            }}
            disabled={busy}
            className="rounded-xl bg-[var(--color-plum)] px-4 py-2 text-sm font-medium text-white transition hover:bg-[var(--color-plum-deep)] disabled:opacity-50"
          >
            {statusEditorOpen ? 'Скрыть форму' : 'Изменить статус'}
          </button>
          <button
            type="button"
            onClick={closeDetail}
            disabled={busy}
            className="rounded-xl border border-[var(--color-sand)] px-4 py-2 text-sm text-[var(--color-plum)]"
          >
            Закрыть
          </button>
        </>
      }
    >
      {detail && (
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge status={detail.status} />
            <Badge tone="neutral">{formatMoney(detail.total_price)}</Badge>
          </div>

          {statusEditorOpen && (
            <form
              onSubmit={handleStatusChange}
              className="mt-5 rounded-2xl border border-[var(--color-sand)] bg-[var(--color-ivory)]/70 p-4"
            >
              <p className="text-sm text-[var(--color-muted)]">
                При восстановлении записи система проверит доступность мастера и рабочего места.
              </p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                <SelectField
                  label="Новый статус"
                  value={statusForm.status}
                  onChange={(event) =>
                    setStatusForm((current) => ({ ...current, status: event.target.value }))
                  }
                  options={STATUS_OPTIONS}
                  placeholder="Выберите статус"
                />
                <Field label="Комментарий">
                  <input
                    value={statusForm.comment}
                    onChange={(event) =>
                      setStatusForm((current) => ({ ...current, comment: event.target.value }))
                    }
                    placeholder="Причина изменения (необязательно)"
                    className={inputClass}
                  />
                </Field>
              </div>
              <div className="mt-4 flex justify-end">
                <button
                  type="submit"
                  disabled={busy || !statusForm.status || statusForm.status === detail.status}
                  className="rounded-xl bg-[var(--color-plum)] px-5 py-2 text-sm font-medium text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {busy ? 'Сохранение...' : 'Применить статус'}
                </button>
              </div>
            </form>
          )}

          <div className="mt-5">
            <Tabs
              active={tab}
              onChange={setTab}
              tabs={[
                { key: 'common', label: 'Общее' },
                { key: 'services', label: 'Услуги', count: detail.services?.length || 0 },
                { key: 'history', label: 'История', count: history.length },
              ]}
            />
          </div>

          {tab === 'common' && (
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              <div className="rounded-xl bg-[var(--color-ivory)] p-4">
                <p className="text-xs text-[var(--color-muted)] uppercase">Клиент</p>
                <p className="mt-1 font-medium text-[var(--color-plum)]">
                  {detail.client_name || '—'}
                </p>
                <p className="text-sm text-[var(--color-muted)]">{detail.client_email}</p>
                <p className="text-sm text-[var(--color-muted)]">{detail.client_phone || '—'}</p>
              </div>
              <div className="rounded-xl bg-[var(--color-ivory)] p-4">
                <p className="text-xs text-[var(--color-muted)] uppercase">Исполнитель</p>
                <p className="mt-1 font-medium text-[var(--color-plum)]">
                  {detail.master_name || `Мастер #${detail.master}`}
                </p>
                <p className="text-sm text-[var(--color-muted)]">
                  {detail.workplace_name || `Место #${detail.workplace}`}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--color-ivory)] p-4">
                <p className="text-xs text-[var(--color-muted)] uppercase">Время</p>
                <p className="mt-1 text-sm text-[var(--color-plum)]">
                  Начало: {formatDateTime(detail.start_at)}
                </p>
                <p className="text-sm text-[var(--color-plum)]">
                  Окончание: {formatDateTime(detail.end_at)}
                </p>
                <p className="mt-1 text-xs text-[var(--color-muted)]">
                  Создана: {formatDateTime(detail.created_at)}
                </p>
              </div>
              <div className="rounded-xl bg-[var(--color-ivory)] p-4">
                <p className="text-xs text-[var(--color-muted)] uppercase">Комментарий клиента</p>
                <p className="mt-1 text-sm text-[var(--color-ink)]">
                  {detail.comment || '—'}
                </p>
              </div>
            </div>
          )}

          {tab === 'services' && (
            <div className="mt-5">
              <AdminTable
                compact
                rows={detail.services || []}
                pageSize={10}
                emptyText="Услуги в записи не найдены"
                columns={[
                  {
                    key: 'service_name',
                    label: 'Услуга',
                    render: (row) => <span className="font-medium">{row.service_name}</span>,
                  },
                  { key: 'price', label: 'Цена', render: (row) => formatMoney(row.price) },
                  {
                    key: 'duration_min',
                    label: 'Длительность',
                    render: (row) => `${row.duration_min} мин.`,
                  },
                ]}
              />
            </div>
          )}

          {tab === 'history' && (
            <div className="mt-5">
              {historyLoading && (
                <p className="py-6 text-center text-sm text-[var(--color-muted)]">
                  Загрузка истории...
                </p>
              )}
              {!historyLoading && (
                <AdminTable
                  compact
                  rows={history}
                  pageSize={10}
                  emptyText="История изменений пока пуста"
                  columns={[
                    {
                      key: 'from_status',
                      label: 'Было',
                      render: (row) =>
                        row.from_status ? (
                          STATUS_LABELS[row.from_status] || row.from_status
                        ) : (
                          <span className="text-[var(--color-muted)]">—</span>
                        ),
                    },
                    {
                      key: 'to_status',
                      label: 'Стало',
                      render: (row) => (
                        <StatusBadge status={row.to_status} />
                      ),
                    },
                    {
                      key: 'changed_by_email',
                      label: 'Кто изменил',
                      render: (row) => row.changed_by_email || '#',
                    },
                    {
                      key: 'changed_at',
                      label: 'Дата',
                      render: (row) => formatDateTime(row.changed_at),
                    },
                    {
                      key: 'comment',
                      label: 'Комментарий',
                      render: (row) => row.comment || '—',
                    },
                  ]}
                />
              )}
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}
