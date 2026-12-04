import { useState } from 'react'
import toast from 'react-hot-toast'
import AdminTable from '../../AdminTable'
import { inputClass } from '../../AdminUI'
import { createMasterService, updateMasterService, deleteMasterService, unwrapList, getServices } from '../../../api/admin'
import { errorText, formatMoney } from '../../../utils/admin'
import { useAdminData } from '../../../hooks/useAdminData'

const EMPTY_SERVICE = { service: '', price_override: '', duration_override: '' }

export default function ServicePanel({ master, servicesState }) {
  const [serviceForm, setServiceForm] = useState(EMPTY_SERVICE)
  const [editingService, setEditingService] = useState(null)
  const [busy, setBusy] = useState(false)
  const masterServices = unwrapList(servicesState.data)

  const catalogState = useAdminData(() => getServices(), [])
  const catalogServices = unwrapList(catalogState.data)

  async function saveService(event) {
    event.preventDefault()
    setBusy(true)

    try {
      const payload = {
        master: master.id,
        service: Number(serviceForm.service),
        price_override: serviceForm.price_override === '' ? null : Number(serviceForm.price_override),
        duration_override:
          serviceForm.duration_override === '' ? null : Number(serviceForm.duration_override),
      }

      const saved = editingService
        ? await updateMasterService(editingService.id, payload)
        : await createMasterService(payload)

      servicesState.setData((current) => {
        const list = unwrapList(current)

        return {
          ...(Array.isArray(current) ? {} : current),
          results: editingService
            ? list.map((item) => (item.id === editingService.id ? saved : item))
            : [saved, ...list],
        }
      })

      setServiceForm(EMPTY_SERVICE)
      setEditingService(null)
      toast.success(editingService ? 'Услуга мастера обновлена' : 'Услуга добавлена мастеру')
    } catch (error) {
      toast.error(errorText(error, 'Не удалось сохранить услугу мастера'))
    } finally {
      setBusy(false)
    }
  }

  async function removeService(row) {
    setBusy(true)

    try {
      await deleteMasterService(row.id)
      servicesState.setData((current) => ({
        ...(Array.isArray(current) ? {} : current),
        results: unwrapList(current).filter((item) => item.id !== row.id),
      }))
      toast.success('Услуга убрана у мастера')
    } catch (error) {
      toast.error(errorText(error, 'Не удалось удалить услугу мастера'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-5 space-y-5">
      <form onSubmit={saveService} className="grid gap-3 rounded-xl bg-[var(--color-ivory)] p-4 sm:grid-cols-[2fr_1fr_1fr_auto]">
        <label className="text-xs font-medium text-[var(--color-plum)]">
          Услуга
          <select
            value={serviceForm.service}
            onChange={(event) => setServiceForm({ ...serviceForm, service: event.target.value })}
            className={`${inputClass} mt-1 min-h-10 text-xs`}
            required
          >
            <option value="">Выберите услугу</option>
            {catalogServices
              .filter((item) => item.is_active)
              .map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} — {formatMoney(item.price)} / {item.duration_min} мин.
                </option>
              ))}
          </select>
        </label>
        <label className="text-xs font-medium text-[var(--color-plum)]">
          Своя цена
          <input
            type="number"
            min="0"
            step="0.01"
            placeholder="по умолчанию"
            value={serviceForm.price_override}
            onChange={(event) =>
              setServiceForm({ ...serviceForm, price_override: event.target.value })
            }
            className={`${inputClass} mt-1 min-h-10 text-xs`}
          />
        </label>
        <label className="text-xs font-medium text-[var(--color-plum)]">
          Своя длительность
          <input
            type="number"
            min="1"
            placeholder="по умолчанию"
            value={serviceForm.duration_override}
            onChange={(event) =>
              setServiceForm({ ...serviceForm, duration_override: event.target.value })
            }
            className={`${inputClass} mt-1 min-h-10 text-xs`}
          />
        </label>
        <div className="flex items-end gap-2">
          <button
            type="submit"
            disabled={busy}
            className="h-10 rounded-xl bg-[var(--color-plum)] px-4 text-xs font-medium text-white disabled:opacity-50"
          >
            {editingService ? 'Обновить' : '+ Добавить'}
          </button>
          {editingService && (
            <button
              type="button"
              onClick={() => {
                setEditingService(null)
                setServiceForm(EMPTY_SERVICE)
              }}
              className="h-10 rounded-xl border border-[var(--color-sand)] px-3 text-xs text-[var(--color-muted)]"
            >
              Отмена
            </button>
          )}
        </div>
      </form>

      <AdminTable
        compact
        pageSize={10}
        loading={servicesState.loading}
        rows={masterServices}
        emptyText="Мастер пока не выполняет услуги"
        columns={[
          {
            key: 'service_name',
            label: 'Услуга',
            render: (row) => <span className="font-medium">{row.service_name}</span>,
          },
          {
            key: 'price',
            label: 'Цена',
            render: (row) => formatMoney(row.price_override ?? row.price),
          },
          {
            key: 'duration',
            label: 'Длительность',
            render: (row) => (row.duration_override ?? row.duration_min) == null ? "—" : `${row.duration_override ?? row.duration_min} мин.`,
          },
          {
            key: 'actions',
            label: '',
            render: (row) => (
              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingService(row)
                    setServiceForm({
                      service: String(row.service),
                      price_override: row.price_override ?? '',
                      duration_override: row.duration_override ?? '',
                    })
                  }}
                  className="rounded-lg border border-[var(--color-sand)] px-2 py-1 text-xs text-[var(--color-plum)]"
                >
                  Изменить
                </button>
                <button
                  type="button"
                  onClick={() => removeService(row)}
                  className="rounded-lg border border-[#d6aeb3] px-2 py-1 text-xs text-[#8e3f4a]"
                >
                  Удалить
                </button>
              </div>
            ),
          },
        ]}
      />
    </div>
  )
}
