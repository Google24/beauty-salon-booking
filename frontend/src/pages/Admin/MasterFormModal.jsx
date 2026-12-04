import { Avatar, CheckboxField, Field, SelectField, inputClass } from '../../components/AdminUI'
import { Link } from 'react-router-dom'
import Modal from '../../components/Modals/Modal'
import { SPECIALIZATION_LABELS } from '../../utils/admin'

export default function MasterFormModal({
  editing, form, setForm, userOptions, usersLoading, usersError, saving, photoPreview, handlePhotoChange, handleSubmit, onClose,
}) {
  let accountHint
  if (!editing?.id) {
    if (usersLoading) accountHint = 'Загрузка пользователей…'
    else if (usersError) accountHint = 'Не удалось загрузить пользователей. Откройте форму ещё раз.'
    else if (userOptions.length) accountHint = 'Выберите пользователя для нового профиля.'
    else accountHint = (
      <>Нет свободных аккаунтов мастеров. В разделе <Link to="/admin/users" className="underline">Пользователи</Link> назначьте активному пользователю роль «Мастер».</>
    )
  }
  return (
    <Modal
      open={Boolean(editing)}
      onClose={() => !saving && onClose()}
      title={editing?.id ? 'Редактировать мастера' : 'Новый мастер'}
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
            form="master-form"
            disabled={saving || (!editing?.id && (usersLoading || usersError || !form.user))}
            className="rounded-xl bg-[var(--color-plum)] px-4 py-2 text-sm font-medium text-white disabled:opacity-50"
          >
            {saving ? 'Сохранение...' : 'Сохранить'}
          </button>
        </>
      }
    >
      <form id="master-form" onSubmit={handleSubmit} className="grid gap-4 sm:grid-cols-2">
        <SelectField
          label="Пользователь"
          required
          hint={accountHint}
          value={form.user}
          disabled={Boolean(editing?.id)}
          onChange={(event) => setForm({ ...form, user: event.target.value })}
          options={userOptions}
          placeholder="Выберите пользователя"
          className="sm:col-span-2"
        />
        <Field label="Имя, которое видят клиенты">
          <input
            value={form.display_name}
            onChange={(event) => setForm({ ...form, display_name: event.target.value })}
            className={inputClass}
            required
          />
        </Field>
        <SelectField
          label="Специализация"
          value={form.specialization}
          onChange={(event) => setForm({ ...form, specialization: event.target.value })}
          options={Object.entries(SPECIALIZATION_LABELS).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <div className="sm:col-span-2">
          <Field label="Фотография" hint="JPG, PNG или WebP.">
            <input
              type="file"
              accept="image/*"
              onChange={handlePhotoChange}
              className={`${inputClass} py-2`}
            />
          </Field>
          {(photoPreview || editing?.photo) && (
            <div className="mt-3">
              <Avatar
                src={photoPreview || editing?.photo}
                name={form.display_name}
                size="md"
              />
            </div>
          )}
        </div>
        <Field label="О себе" className="sm:col-span-2">
          <textarea
            value={form.info}
            onChange={(event) => setForm({ ...form, info: event.target.value })}
            rows="4"
            className={`${inputClass} min-h-24 py-3`}
          />
        </Field>
        <div className="sm:col-span-2">
          <CheckboxField
            label="Мастер работает в салоне"
            checked={form.is_active}
            onChange={(event) => setForm({ ...form, is_active: event.target.checked })}
          />
        </div>
      </form>
    </Modal>
  )
}
