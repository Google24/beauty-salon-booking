import { useState } from 'react'
import toast from 'react-hot-toast'
import {
  ErrorPanel,
  FilterPanel,
  PageHeader,
  TableSection,
  inputClass,
} from '../../components/AdminUI'
import ConfirmDialog from '../../components/Modals/ConfirmDialog'
import ServiceFormModal from './ServiceFormModal'
import ServiceTable from './ServiceTable'
import {
  createService,
  deleteService,
  getCategories,
  getServices,
  unwrapList,
  updateService,
} from '../../api/admin'
import { useAdminData, useDebouncedValue } from '../../hooks/useAdminData'
import { errorText } from '../../utils/admin'

const EMPTY_FORM = {
  name: '',
  description: '',
  price: '',
  duration_min: '',
  buffer_min: '0',
  category: '',
  required_workplace_type: 'any',
  is_active: true,
}

const ACTIVE_OPTIONS = [
  { value: 'true', label: 'Только активные' },
  { value: 'false', label: 'Только неактивные' },
]

export default function AdminServices() {
  const [search, setSearch] = useState('')
  const debouncedSearch = useDebouncedValue(search)
  const [categoryFilter, setCategoryFilter] = useState('')
  const [activeFilter, setActiveFilter] = useState('')
  const [editing, setEditing] = useState(null)
  const [form, setForm] = useState(EMPTY_FORM)
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [inline, setInline] = useState(null)
  const [inlineSavingId, setInlineSavingId] = useState(null)

  const { data, setData, loading, error, forbidden, reload } = useAdminData(
    () =>
      getServices({
        search: debouncedSearch,
        category: categoryFilter,
        is_active: activeFilter,
      }),
    [debouncedSearch, categoryFilter, activeFilter],
  )

  const { data: categoriesData } = useAdminData(() => getCategories(), [])

  const services = unwrapList(data)
  const categories = unwrapList(categoriesData)
  const categoryOptions = categories.map((category) => ({
    value: String(category.id),
    label: category.name,
  }))

  function updateForm(name, value) {
    setForm((current) => ({ ...current, [name]: value }))
  }

  function openCreate() {
    setEditing({ id: null })
    setForm(EMPTY_FORM)
  }

  function openEdit(service) {
    setEditing(service)
    setForm({
      name: service.name || '',
      description: service.description || '',
      price: service.price ?? '',
      duration_min: service.duration_min ?? '',
      buffer_min: service.buffer_min ?? 0,
      category: service.category ? String(service.category) : '',
      required_workplace_type: service.required_workplace_type || 'any',
      is_active: Boolean(service.is_active),
    })
  }

  function applySaved(saved, editingId) {
    setData((current) => {
      const list = unwrapList(current)

      return {
        ...(Array.isArray(current) ? {} : current),
        results: editingId
          ? list.map((item) => (item.id === editingId ? saved : item))
          : [saved, ...list],
      }
    })
  }

  async function handleSubmit(event) {
    event.preventDefault()
    setSaving(true)

    try {
      const payload = {
        name: form.name.trim(),
        description: form.description.trim(),
        price: Number(form.price),
        duration_min: Number(form.duration_min),
        buffer_min: Number(form.buffer_min || 0),
        category: Number(form.category),
        required_workplace_type: form.required_workplace_type,
        is_active: form.is_active,
      }

      const saved = editing.id
        ? await updateService(editing.id, payload)
        : await createService(payload)

      applySaved(saved, editing.id)
      setEditing(null)
      toast.success(editing.id ? 'Услуга обновлена' : 'Услуга создана')
    } catch (requestError) {
      toast.error(errorText(requestError, 'Не удалось сохранить услугу'))
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete() {
    if (!deleting) return
    setBusy(true)

    try {
      await deleteService(deleting.id)
      setData((current) => ({
        ...(Array.isArray(current) ? {} : current),
        results: unwrapList(current).filter((item) => item.id !== deleting.id),
      }))
      setDeleting(null)
      toast.success('Услуга удалена')
    } catch (requestError) {
      toast.error(errorText(requestError, 'Не удалось удалить услугу'))
    } finally {
      setBusy(false)
    }
  }

  async function saveInline(row) {
    setInlineSavingId(row.id)

    try {
      const saved = await updateService(row.id, {
        price: Number(inline.price),
        duration_min: Number(inline.duration_min),
        buffer_min: Number(inline.buffer_min || 0),
        is_active: inline.is_active,
      })

      applySaved(saved, row.id)
      setInline(null)
      toast.success('Услуга обновлена')
    } catch (requestError) {
      toast.error(errorText(requestError, 'Не удалось сохранить изменения'))
    } finally {
      setInlineSavingId(null)
    }
  }

  function inlineInput(name, value) {
    setInline((current) => ({ ...current, [name]: value }))
  }

  return (
    <section>
      <PageHeader
        title="Услуги"
        description="Цена, длительность и буфер после услуги. Быстрое редактирование — прямо в таблице."
        actions={
          <button
            type="button"
            onClick={openCreate}
            className="rounded-xl bg-[var(--color-plum)] px-5 py-2.5 text-sm font-medium text-white transition hover:bg-[var(--color-plum-deep)]"
          >
            + Добавить услугу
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
                placeholder="Название или описание"
                className={inputClass}
              />
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
                Категория
              </span>
              <select
                value={categoryFilter}
                onChange={(event) => setCategoryFilter(event.target.value)}
                className={inputClass}
              >
                <option value="">Все категории</option>
                {categoryOptions.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              <span className="mb-1.5 block text-xs font-medium tracking-[0.06em] text-[var(--color-muted)] uppercase">
                Активность
              </span>
              <select
                value={activeFilter}
                onChange={(event) => setActiveFilter(event.target.value)}
                className={inputClass}
              >
                <option value="">Все услуги</option>
                {ACTIVE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <button
                type="button"
                onClick={reload}
                className="rounded-xl border border-[var(--color-sand)] bg-[var(--color-white)] px-4 py-2 text-sm text-[var(--color-plum)]"
              >
                Обновить
              </button>
            </div>
          </FilterPanel>

          <TableSection>
            <ServiceTable
              services={services}
              loading={loading}
              inline={inline}
              inlineSavingId={inlineSavingId}
              inlineInput={inlineInput}
              setInline={setInline}
              saveInline={saveInline}
              openEdit={openEdit}
              setDeleting={setDeleting}
            />
          </TableSection>

          {error && <ErrorPanel message={errorText(error, 'Не удалось загрузить услуги')} />}
        </>
      )}

      <ServiceFormModal
        editing={editing}
        form={form}
        saving={saving}
        categoryOptions={categoryOptions}
        updateForm={updateForm}
        handleSubmit={handleSubmit}
        onClose={() => setEditing(null)}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onClose={() => setDeleting(null)}
        onConfirm={handleDelete}
        title="Удаление услуги"
        message={`Удалить услугу «${deleting?.name || ''}»? Если она используется в записях, удаление может быть запрещено.`}
        busy={busy}
      />
    </section>
  )
}
