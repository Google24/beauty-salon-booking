import { CheckboxField, Field, SelectField, inputClass } from '../../components/AdminUI'
import Modal from '../../components/Modals/Modal'

const WORKPLACE_TYPE_OPTIONS = [
  { value: 'any', label: 'Любое рабочее место' },
  { value: 'manicure_table', label: 'Маникюрный стол' },
  { value: 'pedicure_chair', label: 'Педикюрное кресло' },
]

export default function ServiceFormModal({
  editing, form, saving, categoryOptions, updateForm, handleSubmit, onClose,
}) {
  return (
    <Modal
      open={Boolean(editing)}
      onClose={() => !saving && onClose()}
      title={editing?.id ? 'Редактировать услугу' : 'Новая услуга'}
      size="lg"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            className="rounded-xl border border-[var(--color-sand)] px-4 py-2 text-sm text-[var(--color-plum)] disabled:opacity-50"
          >
            Отмена
          </button>
          <button
            type="submit"
            form="service-form"
            disabled={saving}
            className="rounded-xl bg-[var(--color-plum)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Сохранение...' : 'Сохранить'}
          </button>
        </>
      }
    >
      <form id="service-form" onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <Field label="Название" className="sm:col-span-2">
          <input
            value={form.name}
            onChange={(event) => updateForm('name', event.target.value)}
            className={inputClass}
            required
          />
        </Field>
        <Field label="Категория">
          <select
            value={form.category}
            onChange={(event) => updateForm('category', event.target.value)}
            className={inputClass}
            required
          >
            <option value="">Выберите категорию</option>
            {categoryOptions.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </Field>
        <SelectField
          label="Требуемое рабочее место"
          value={form.required_workplace_type}
          onChange={(event) => updateForm('required_workplace_type', event.target.value)}
          options={WORKPLACE_TYPE_OPTIONS}
        />
        <Field label="Цена, ₽">
          <input
            type="number"
            min="0"
            step="0.01"
            value={form.price}
            onChange={(event) => updateForm('price', event.target.value)}
            className={inputClass}
            required
          />
        </Field>
        <Field label="Длительность, минут">
          <input
            type="number"
            min="1"
            value={form.duration_min}
            onChange={(event) => updateForm('duration_min', event.target.value)}
            className={inputClass}
            required
          />
        </Field>
        <Field label="Буфер после услуги, минут">
          <input
            type="number"
            min="0"
            value={form.buffer_min}
            onChange={(event) => updateForm('buffer_min', event.target.value)}
            className={inputClass}
          />
        </Field>
        <div className="flex items-end">
          <CheckboxField
            label="Услуга активна"
            description="Отображается в каталоге и доступна для записи"
            checked={form.is_active}
            onChange={(event) => updateForm('is_active', event.target.checked)}
          />
        </div>
        <Field label="Описание" className="sm:col-span-2">
          <textarea
            value={form.description}
            onChange={(event) => updateForm('description', event.target.value)}
            rows="4"
            className={`${inputClass} min-h-24 py-3`}
          />
        </Field>
      </form>
    </Modal>
  )
}
