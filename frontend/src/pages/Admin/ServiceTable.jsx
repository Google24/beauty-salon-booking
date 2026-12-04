import AdminTable from '../../components/AdminTable'
import { Badge, BoolBadge, inputClass } from '../../components/AdminUI'
import { WORKPLACE_TYPES, formatMoney } from '../../utils/admin'

export default function ServiceTable({
  services, loading, inline, inlineSavingId, inlineInput, setInline, saveInline, openEdit, setDeleting,
}) {
  const columns = [
    {
      key: 'name',
      label: 'Название',
      sortable: true,
      render: (row) => (
        <div>
          <p className="font-medium text-[var(--color-plum)]">{row.name}</p>
          {row.description && (
            <p className="mt-0.5 max-w-xs truncate text-xs text-[var(--color-muted)]">
              {row.description}
            </p>
          )}
        </div>
      ),
    },
    {
      key: 'category',
      label: 'Категория',
      sortable: true,
      sortValue: (row) => row.category_name || '',
      render: (row) => <Badge tone="neutral">{row.category_name || '—'}</Badge>,
    },
    {
      key: 'price',
      label: 'Цена',
      sortable: true,
      sortValue: (row) => Number(row.price),
      render: (row) =>
        inline?.id === row.id ? (
          <input
            type="number"
            min="0"
            step="0.01"
            value={inline.price}
            onChange={(event) => inlineInput('price', event.target.value)}
            className={`${inputClass} min-h-9 w-28 px-2 py-1 text-xs`}
          />
        ) : (
          formatMoney(row.price)
        ),
    },
    {
      key: 'duration_min',
      label: 'Длительность',
      sortable: true,
      render: (row) =>
        inline?.id === row.id ? (
          <input
            type="number"
            min="1"
            value={inline.duration_min}
            onChange={(event) => inlineInput('duration_min', event.target.value)}
            className={`${inputClass} min-h-9 w-20 px-2 py-1 text-xs`}
          />
        ) : (
          `${row.duration_min} мин.`
        ),
    },
    {
      key: 'buffer_min',
      label: 'Буфер',
      sortable: true,
      render: (row) =>
        inline?.id === row.id ? (
          <input
            type="number"
            min="0"
            value={inline.buffer_min}
            onChange={(event) => inlineInput('buffer_min', event.target.value)}
            className={`${inputClass} min-h-9 w-20 px-2 py-1 text-xs`}
          />
        ) : (
          `${row.buffer_min || 0} мин.`
        ),
    },
    {
      key: 'required_workplace_type',
      label: 'Место',
      render: (row) => (
        <span className="text-xs text-[var(--color-muted)]">
          {WORKPLACE_TYPES[row.required_workplace_type] || row.required_workplace_type}
        </span>
      ),
    },
    {
      key: 'is_active',
      label: 'Активна',
      sortable: true,
      render: (row) =>
        inline?.id === row.id ? (
          <input
            type="checkbox"
            checked={inline.is_active}
            onChange={(event) => inlineInput('is_active', event.target.checked)}
            className="h-4 w-4 accent-[var(--color-plum)]"
          />
        ) : (
          <BoolBadge value={row.is_active} />
        ),
    },
    {
      key: 'actions',
      label: 'Действия',
      render: (row) =>
        inline?.id === row.id ? (
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => saveInline(row)}
              disabled={inlineSavingId === row.id}
              className="rounded-lg bg-[var(--color-plum)] px-3 py-1.5 text-xs text-white disabled:opacity-50"
            >
              {inlineSavingId === row.id ? '...' : 'Сохранить'}
            </button>
            <button
              type="button"
              onClick={() => setInline(null)}
              className="rounded-lg border border-[var(--color-sand)] px-3 py-1.5 text-xs text-[var(--color-muted)]"
            >
              Отмена
            </button>
          </div>
        ) : (
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setInline({
                  id: row.id,
                  price: row.price,
                  duration_min: row.duration_min,
                  buffer_min: row.buffer_min ?? 0,
                  is_active: Boolean(row.is_active),
                })
              }}
              className="rounded-lg border border-[var(--color-sand)] px-3 py-1.5 text-xs text-[var(--color-plum)]"
            >
              Быстро
            </button>
            <button
              type="button"
              onClick={() => openEdit(row)}
              className="rounded-lg border border-[var(--color-sand)] px-3 py-1.5 text-xs text-[var(--color-plum)]"
            >
              Изменить
            </button>
            <button
              type="button"
              onClick={() => setDeleting(row)}
              className="rounded-lg border border-[#d6aeb3] px-3 py-1.5 text-xs text-[#8e3f4a]"
            >
              Удалить
            </button>
          </div>
        ),
    },
  ]

  return (
    <AdminTable
      columns={columns}
      rows={services}
      loading={loading}
      emptyText="Услуги не найдены"
      pageSize={15}
    />
  )
}
