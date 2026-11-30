/** The Web access settings page: advertised root and trusted request authorities. */

import { SettingsForm, SettingsValueField } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import { formLabels } from './locales.ts'
import type { WebAccessFace } from './access-settings.ts'
import css from './WebAccessSection.module.css'

/** Props the renderer binds for the Web access page. */
export type WebAccessSectionProps =
  PropsRuntime<'settings.section'>
  & PropsLocale<'settings.webAccess'>
  & InjectFace<WebAccessFace>

/**
 * Render the advertised root and trusted hosts as two staged forms.
 * @param props - locale copy, the form snapshots, and their actions.
 * @returns the Web access page.
 */
export function WebAccessSection(props: WebAccessSectionProps) {
  const { t } = props
  const advertised = props.useAdvertisedUrl(state => state)
  const trusted = props.useTrustedHosts(state => state)
  return <div className={css.section}>
    <header className={css.header}>
      <h2 className={css.title}>{t('title')}</h2>
      <p className={css.description}>{t('description')}</p>
    </header>
    <section className={css.card} aria-label={t('advertisedUrlTitle')}>
      <h3 className={css.cardTitle}>{t('advertisedUrlTitle')}</h3>
      <SettingsForm
        labels={formLabels(t)}
        state={advertised.shell}
        onSave={props.saveAdvertisedUrl}
        onDiscard={props.discardAdvertisedUrl}
      >
        <SettingsValueField
          id="web-access-advertised-url"
          label={t('advertisedUrlLabel')}
          hint={t('advertisedUrlHint')}
          placeholder={t('advertisedUrlPlaceholder')}
          overriddenLabel={t('overridden')}
          resetLabel={t('reset')}
          invalidLabel={t('invalidUrl')}
          disabled={!advertised.shell.writable || advertised.shell.saving}
          {...advertised.field}
          onEdit={props.editAdvertisedUrl}
          onReset={props.resetAdvertisedUrl}
        />
      </SettingsForm>
    </section>
    <section className={css.card} aria-label={t('trustedHostsTitle')}>
      <h3 className={css.cardTitle}>{t('trustedHostsTitle')}</h3>
      <SettingsForm
        labels={formLabels(t)}
        state={trusted.shell}
        onSave={props.saveTrustedHosts}
        onDiscard={props.discardTrustedHosts}
      >
        <SettingsValueField
          id="web-access-trusted-hosts"
          label={t('trustedHostsLabel')}
          hint={t('trustedHostsHint')}
          placeholder={t('trustedHostsPlaceholder')}
          overriddenLabel={t('overridden')}
          resetLabel={t('reset')}
          invalidLabel={t('invalidHosts')}
          disabled={!trusted.shell.writable || trusted.shell.saving}
          {...trusted.field}
          onEdit={props.editTrustedHosts}
          onReset={props.resetTrustedHosts}
        />
      </SettingsForm>
    </section>
    <p className={css.note}>{t('appliesNote')}</p>
  </div>
}
