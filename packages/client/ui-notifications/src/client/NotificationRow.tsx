/** General Settings row: notification channels, sound choice, event kinds, permission, and preview. */

import { useCallback, useRef, useState } from 'react'
import { IconChevronDownOutlineRegular, Menu, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime, PropsStore } from '@deepseek-ai/dsh-client-ui-slots/client'
import { NOTIFICATION_SOUND_IDS, type NotificationSettings, type NotificationSoundId } from '../settings.ts'
import type { CustomSoundRejection } from './custom-sound.ts'
import { CUSTOM_SOUND_MAX_BYTES } from './custom-sound.ts'
import type { NotificationKey } from './locales.ts'
import type { createNotificationRowStore } from './settings-store.ts'
import css from './NotificationRow.module.css'

/** Registration-side writers for the row. */
export interface NotificationRowInjected {
  /**
   * Persist one preference field.
   * @param field - preference to write.
   * @param value - next value for that field.
   */
  setField: <K extends keyof NotificationSettings>(field: K, value: NotificationSettings[K]) => void
  /**
   * Persist the chosen sound and audition it once the Host accepts.
   * @param sound - selected sound.
   */
  setSoundId: (sound: NotificationSoundId) => void
  /**
   * Keep one picked audio file in this browser and audition it.
   * @param file - file the user picked.
   */
  chooseSoundFile: (file: File) => void
  /** Drop the audio file this browser keeps. */
  clearSoundFile: () => void
  /** Play the selected sound and show a system notification the browser allows. */
  preview: () => void
  /** Ask the browser for notification permission from this user gesture. */
  requestPermission: () => void
}

/** Full component props: runtime share + store share + locale seat + injected face. */
export type NotificationRowProps = PropsRuntime<'settings.general.group.notifications.item'>
  & PropsStore<ReturnType<typeof createNotificationRowStore>>
  & PropsLocale<'settings.notifications'>
  & InjectFace<NotificationRowInjected>

/** One boolean preference rendered as a switch row. */
interface ToggleSpec {
  readonly field: 'desktop' | 'sound' | 'backgroundOnly' | 'onComplete' | 'onAttention'
  readonly titleKey: NotificationKey
  readonly descriptionKey: NotificationKey
}

/** Toggle fields are the boolean keys of the persisted preferences. */
type ToggleField = ToggleSpec['field']

const CHANNEL_TOGGLES: readonly ToggleSpec[] = [
  { field: 'desktop', titleKey: 'notifications.desktop.title', descriptionKey: 'notifications.desktop.description' },
  { field: 'sound', titleKey: 'notifications.sound.title', descriptionKey: 'notifications.sound.description' },
]

const OTHER_TOGGLES: readonly ToggleSpec[] = [
  { field: 'backgroundOnly', titleKey: 'notifications.backgroundOnly.title', descriptionKey: 'notifications.backgroundOnly.description' },
  { field: 'onComplete', titleKey: 'notifications.complete.title', descriptionKey: 'notifications.complete.description' },
  { field: 'onAttention', titleKey: 'notifications.attention.title', descriptionKey: 'notifications.attention.description' },
]

/** Sound names share the row's namespace so each locale can translate or keep them. */
const SOUND_LABEL_KEYS: Record<NotificationSoundId, NotificationKey> = {
  chime: 'notifications.soundStyle.chime',
  bell: 'notifications.soundStyle.bell',
  ping: 'notifications.soundStyle.ping',
  pulse: 'notifications.soundStyle.pulse',
  custom: 'notifications.soundStyle.custom',
}

/** Refusal copy for one failed file pick. */
const REJECTION_KEYS: Record<CustomSoundRejection, NotificationKey> = {
  'unsupported-type': 'notifications.custom.unsupportedType',
  'too-large': 'notifications.custom.tooLarge',
  'unreadable': 'notifications.custom.unreadable',
  'unsaved': 'notifications.custom.unsaved',
}

/** Rounding keeps the dragged range value at integer percents like the persisted schema. */
const VOLUME_STEP = 1
/** Above 100 the player amplifies; the ceiling bounds how far a user can push it. */
const VOLUME_MAX = 200
/** File bound in the copy, derived from the intake limit the store enforces. */
const CUSTOM_SOUND_SIZE_LABEL = `${CUSTOM_SOUND_MAX_BYTES / 1024} KB`

/**
 * Render one boolean preference as a switch row. The write handler is
 * stabilized so the primitive receives a stable callback.
 * @param props - the toggle's field, localized copy, live values, and the write callback.
 * @returns the switch row.
 */
function NotificationSwitchRow({ field, title, description, checked, disabled, onChange }: {
  field: ToggleField
  title: string
  description: string
  checked: boolean
  disabled: boolean
  onChange: (field: ToggleField, next: boolean) => void
}) {
  const change = useCallback((next: boolean) => { onChange(field, next) }, [onChange, field])
  return (
    <div className={css.row}>
      <div className={css.copy}>
        <div className={css.title}>{title}</div>
        <div className={css.description}>{description}</div>
      </div>
      <Switch checked={checked} disabled={disabled} label={title} onChange={change} />
    </div>
  )
}

/**
 * Render the notification preferences.
 * @param props - composed slot props.
 * @returns the General Settings notifications group content.
 */
export function NotificationRow({
  t, useStore, setField, setSoundId, chooseSoundFile, clearSoundFile, preview, requestPermission,
}: NotificationRowProps) {
  const settings = useStore(s => s.settings)
  const customSound = useStore(s => s.customSound)
  const permission = useStore(s => s.permission)
  const writable = useStore(s => s.writable)
  const saving = useStore(s => s.saving)
  const failed = useStore(s => s.failed)
  const soundError = useStore(s => s.soundError)
  const locked = !writable || saving !== undefined
  const soundLocked = locked || !settings.sound
  const toggleRow = ({ field, titleKey, descriptionKey }: ToggleSpec) => (
    <NotificationSwitchRow
      key={field}
      field={field}
      title={t(titleKey)}
      description={t(descriptionKey)}
      checked={settings[field]}
      disabled={locked}
      onChange={setField}
    />
  )
  return (
    <div className={css.group}>
      {CHANNEL_TOGGLES.map(toggleRow)}
      <SoundStyleRow
        label={t('notifications.soundStyle.title')}
        description={t('notifications.soundStyle.description')}
        selectedLabel={t(SOUND_LABEL_KEYS[settings.soundId])}
        value={settings.soundId}
        options={NOTIFICATION_SOUND_IDS.map(id => ({ id, label: t(SOUND_LABEL_KEYS[id]) }))}
        disabled={soundLocked}
        onSelect={setSoundId}
      />
      {settings.soundId === 'custom' && (
        <div className={css.row}>
          <div className={css.copy}>
            <div className={css.title}>{t('notifications.custom.title')}</div>
            <div className={css.description}>
              {customSound === undefined
                ? t('notifications.custom.missing', { size: CUSTOM_SOUND_SIZE_LABEL })
                : customSound.name}
            </div>
            {soundError !== undefined && (
              <div className={css.error} role="alert">
                {t(REJECTION_KEYS[soundError], { size: CUSTOM_SOUND_SIZE_LABEL })}
              </div>
            )}
          </div>
          <CustomSoundActions
            chosen={customSound !== undefined}
            locked={soundLocked}
            chooseLabel={t('notifications.custom.choose')}
            replaceLabel={t('notifications.custom.replace')}
            removeLabel={t('notifications.custom.remove')}
            onChoose={chooseSoundFile}
            onRemove={clearSoundFile}
          />
        </div>
      )}
      <div className={css.row}>
        <div className={css.copy}>
          <div className={css.title}>{t('notifications.volume.title')}</div>
          <div className={css.description}>{t('notifications.volume.description')}</div>
        </div>
        <div className={css.volume}>
          <input
            type="range"
            className={css.range}
            min={0}
            max={VOLUME_MAX}
            step={VOLUME_STEP}
            value={settings.volume}
            aria-label={t('notifications.volume.title')}
            aria-valuetext={t('notifications.volume.percent', { value: String(settings.volume) })}
            disabled={soundLocked}
            onChange={(event) => { setField('volume', Number(event.target.value)) }}
          />
          <span className={css.volumeValue}>{t('notifications.volume.percent', { value: String(settings.volume) })}</span>
        </div>
      </div>
      {OTHER_TOGGLES.map(toggleRow)}
      <div className={css.row}>
        <div className={css.copy}>
          {permission === 'default' && (
            <button type="button" className={css.action} onClick={requestPermission}>
              {t('notifications.desktop.allow')}
            </button>
          )}
          {permission === 'denied' && (
            <div className={css.description} role="note">{t('notifications.desktop.denied')}</div>
          )}
          {permission === 'unsupported' && (
            <div className={css.description} role="note">{t('notifications.desktop.unsupported')}</div>
          )}
          {failed && <div className={css.error} role="alert">{t('notifications.saveFailed')}</div>}
        </div>
        <button type="button" className={css.action} onClick={preview}>{t('notifications.preview')}</button>
      </div>
    </div>
  )
}

/**
 * Render the sound name in a menu selector.
 * @param props - localized copy, current sound, choices, and the write callback.
 * @returns the labelled row the menu anchors to.
 */
function SoundStyleRow({ label, description, selectedLabel, value, options, disabled, onSelect }: {
  label: string
  description: string
  selectedLabel: string
  value: NotificationSoundId
  options: readonly { id: NotificationSoundId; label: string }[]
  disabled: boolean
  onSelect: (sound: NotificationSoundId) => void
}) {
  const [open, setOpen] = useState(false)
  const selectorRef = useRef<HTMLButtonElement>(null)
  const closeMenu = useCallback(() => { setOpen(false) }, [])
  const selectSound = useCallback((id: string) => {
    selectorRef.current?.focus({ preventScroll: true })
    setOpen(false)
    onSelect(id as NotificationSoundId)
  }, [onSelect])
  const selector = (
    <button
      ref={selectorRef}
      type="button"
      className={css.selector}
      aria-haspopup="menu"
      aria-expanded={open}
      disabled={disabled}
      onClick={() => { setOpen(next => !next) }}
    >
      {selectedLabel}
      <IconChevronDownOutlineRegular className={css.chevron} />
    </button>
  )
  return (
    <div className={css.row}>
      <div className={css.copy}>
        <div className={css.title}>{label}</div>
        <div className={css.description}>{description}</div>
      </div>
      <Menu
        open={open}
        onClose={closeMenu}
        items={options.map(option => ({ id: option.id, label: option.label }))}
        selectedId={value}
        onSelect={selectSound}
        align="end"
        portal
        anchor={selector}
      />
    </div>
  )
}

/**
 * Render the file picker and removal for the custom sound.
 * @param props - localized button labels, whether a file is kept, and the actions.
 * @returns the row's controls, with a hidden file input behind the picker button.
 */
function CustomSoundActions({ chosen, locked, chooseLabel, replaceLabel, removeLabel, onChoose, onRemove }: {
  chosen: boolean
  locked: boolean
  chooseLabel: string
  replaceLabel: string
  removeLabel: string
  onChoose: (file: File) => void
  onRemove: () => void
}) {
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <div className={css.actions}>
      <input
        ref={inputRef}
        className={css.fileInput}
        type="file"
        accept="audio/*"
        aria-hidden="true"
        tabIndex={-1}
        onChange={(event) => {
          const file = event.target.files?.[0]
          // Clearing the value lets the next pick repeat the same file after a refusal.
          event.target.value = ''
          if (file !== undefined) onChoose(file)
        }}
      />
      <button
        type="button"
        className={css.action}
        disabled={locked}
        onClick={() => { inputRef.current?.click() }}
      >
        {chosen ? replaceLabel : chooseLabel}
      </button>
      {chosen && (
        <button type="button" className={css.action} disabled={locked} onClick={onRemove}>
          {removeLabel}
        </button>
      )}
    </div>
  )
}
