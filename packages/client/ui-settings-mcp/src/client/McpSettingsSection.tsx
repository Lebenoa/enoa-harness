/** MCP settings page: live server status, restart and probe, and the managed server entries. */

import { useState } from 'react'
import { Button, Switch } from '@deepseek-ai/dsh-client-ui-primitives/client'
import type { InjectFace, PropsLocale, PropsRuntime } from '@deepseek-ai/dsh-client-ui-slots/client'
import type { McpManagedServerStatus } from '@deepseek-ai/dsh-mcp-manager/types'
import type { McpNotice, McpServerDraft, McpServerRow, McpSettingsFace } from './mcp-settings-controller.ts'
import css from './McpSettingsSection.module.css'

/** Props the renderer binds for the MCP page. */
export type McpSettingsSectionProps =
  PropsRuntime<'settings.section'>
  & PropsLocale<'settings.mcp'>
  & InjectFace<McpSettingsFace>

type T = McpSettingsSectionProps['t']

/** The status line of one server. */
function statusText(t: T, status: McpManagedServerStatus): string {
  switch (status.state) {
    case 'closed': return t('statusClosed')
    case 'waiting-credentials': return t('statusWaitingCredentials')
    case 'waiting-authorization': return t('statusWaitingAuthorization')
    case 'connecting': return t('statusConnecting')
    case 'reconnecting': return t('statusReconnecting', { attempt: String(status.attempt), max: String(status.maxAttempts) })
    case 'connected': return t('statusConnected', { count: String(status.toolCount) })
    case 'failed':
      if (status.reason === 'cleanup') return t('statusCleanup')
      return status.reason === 'load' ? t('statusLoadFailed') : t('statusFailed')
    case 'disabled': return t('statusDisabled')
  }
}

/** The last error a status carries, when the state reports one. */
function statusError(status: McpManagedServerStatus): string | undefined {
  switch (status.state) {
    case 'waiting-credentials': return status.lastError
    case 'waiting-authorization': return status.lastError
    case 'reconnecting': return status.lastError
    case 'failed': return status.reason === 'cleanup' ? undefined : status.lastError
    default: return undefined
  }
}

/** The transport detail one configured server shows. */
function targetOf(row: McpServerRow): string | undefined {
  const target = row.config?.transport === 'streamable-http' ? row.config.url : row.config?.command
  return typeof target === 'string' && target !== '' ? target : undefined
}

/** Seed the editor with one server's editable facts. */
function draftOf(row: McpServerRow): McpServerDraft {
  const transport = row.config?.transport === 'streamable-http' ? 'streamable-http' : 'stdio'
  return {
    original: row.view.name,
    name: row.view.name,
    transport,
    target: targetOf(row) ?? '',
    args: Array.isArray(row.config?.args) ? row.config.args.filter((arg): arg is string => typeof arg === 'string') : [],
    enabled: row.enabled,
  }
}

/** Localize one operation outcome. */
function noticeText(t: T, notice: McpNotice): string {
  switch (notice.key) {
    case 'tested': return t('tested', { count: notice.detail ?? '0' })
    case 'testFailed':
    case 'requestFailed': return `${t(notice.key)} ${notice.detail ?? ''}`.trim()
    default: return t(notice.key)
  }
}

/**
 * Render the managed servers, their actions, and the entry editor.
 * @param props - locale copy, page state, and its actions.
 * @returns the MCP settings page.
 */
export function McpSettingsSection(props: McpSettingsSectionProps) {
  const { t } = props
  const state = props.useMcp(snapshot => snapshot)
  const [draft, setDraft] = useState<McpServerDraft | null>(null)
  const [removing, setRemoving] = useState<string | null>(null)
  return <div className={css.section}>
    <header className={css.header}>
      <div className={css.titleRow}>
        <h2 className={css.title}>{t('title')}</h2>
        <Button variant="outline" size="sm" disabled={!state.available || draft !== null} onClick={() => { setDraft({ name: '', transport: 'stdio', target: '', args: [], enabled: true }) }}>
          {t('add')}
        </Button>
      </div>
      <p className={css.description}>{t('description')}</p>
    </header>
    {!state.linked && <p className={css.error} role="alert">{t('linkedLost')}</p>}
    {state.servers.length === 0 && <p className={css.empty}>{t('empty')}</p>}
    {state.servers.length > 0 && <ul className={css.list}>
      {state.servers.map((row) => {
        const busy = state.busy.includes(row.view.name)
        const notice = state.notices.get(row.view.name)
        const error = statusError(row.view.status)
        const authorization = row.view.authorization
        return <li key={row.view.name} className={css.row}>
          <div className={css.rowHead}>
            <code className={css.name}>{row.view.name}</code>
            <span className={css.status} data-state={row.view.status.state}>{statusText(t, row.view.status)}</span>
            <Switch
              checked={row.enabled}
              label={t(row.enabled ? 'disableLabel' : 'enableLabel', { name: row.view.name })}
              disabled={!state.available || !state.writable || busy}
              onChange={(enabled) => { props.toggle(row.view.name, enabled) }}
            />
          </div>
          {targetOf(row) !== undefined && <p className={css.detail}><code>{targetOf(row)}</code></p>}
          {error !== undefined && <p className={css.detail}>{error}</p>}
          {authorization?.authorizationUrl !== undefined && <p className={css.detail}>
            <a href={authorization.authorizationUrl} target="_blank" rel="noreferrer">{t('openAuthorization')}</a>
          </p>}
          {authorization !== undefined && authorization.authorizationUrl === undefined && authorization.phase !== 'authorized'
            && <p className={css.detail}>{t('authorizationPending')}</p>}
          <div className={css.actions}>
            <Button variant="outline" size="sm" disabled={busy} onClick={() => { props.restart(row.view.name) }}>
              {busy ? t('restarting') : t('restart')}
            </Button>
            <Button variant="outline" size="sm" disabled={busy || !state.available} onClick={() => { props.probe(row.view.name) }}>
              {busy ? t('testing') : t('test')}
            </Button>
            <Button variant="outline" size="sm" disabled={!state.available} onClick={() => { setDraft(draftOf(row)) }}>
              {t('edit')}
            </Button>
            {row.removable && (removing === row.view.name
              ? <>
                <Button variant="outline" size="sm" disabled={!state.writable} onClick={() => {
                  props.remove(row.view.name)
                  setRemoving(null)
                }}>{t('confirm')}</Button>
                <Button size="sm" onClick={() => { setRemoving(null) }}>{t('cancel')}</Button>
              </>
              : <Button variant="outline" size="sm" onClick={() => { setRemoving(row.view.name) }}>{t('remove')}</Button>)}
          </div>
          {notice !== undefined && <div className={notice.kind === 'error' ? css.errorRow : css.noticeRow}>
            <p className={notice.kind === 'error' ? css.error : css.notice} role="status">{noticeText(t, notice)}</p>
            <Button size="sm" onClick={() => { props.dismissNotice(row.view.name) }}>{t('cancel')}</Button>
          </div>}
        </li>
      })}
    </ul>}
    {!state.available && <p className={css.unavailable}>{t('unavailable')}</p>}
    {draft !== null && <form className={css.editor} onSubmit={(event) => {
      event.preventDefault()
      props.save(draft)
    }}>
      <h3 className={css.editorTitle}>{t(draft.original === undefined ? 'addTitle' : 'editTitle')}</h3>
      {state.editorNotice !== undefined && <div className={css.errorRow}>
        <p className={css.error} role="alert">{noticeText(t, state.editorNotice)}</p>
        <Button size="sm" onClick={props.dismissEditorNotice}>{t('cancel')}</Button>
      </div>}
      <label className={css.field}>
        <span className={css.label}>{t('name')}</span>
        <input
          className={css.input}
          value={draft.name}
          readOnly={draft.original !== undefined}
          onChange={(event) => { setDraft({ ...draft, name: event.target.value }) }}
        />
      </label>
      <label className={css.field}>
        <span className={css.label}>{t('transport')}</span>
        <select
          className={css.input}
          value={draft.transport}
          onChange={(event) => {
            const transport = event.target.value === 'streamable-http' ? 'streamable-http' : 'stdio'
            setDraft({ ...draft, transport })
          }}
        >
          <option value="stdio">{t('transportStdio')}</option>
          <option value="streamable-http">{t('transportHttp')}</option>
        </select>
      </label>
      <label className={css.field}>
        <span className={css.label}>{t(draft.transport === 'stdio' ? 'targetCommand' : 'targetUrl')}</span>
        <input
          className={css.input}
          value={draft.target}
          onChange={(event) => { setDraft({ ...draft, target: event.target.value }) }}
        />
      </label>
      {draft.transport === 'stdio' && <label className={css.field}>
        <span className={css.label}>{t('arguments')}</span>
        <textarea
          className={css.input}
          rows={3}
          value={draft.args.join('\n')}
          onChange={(event) => { setDraft({ ...draft, args: event.target.value === '' ? [] : event.target.value.split('\n') }) }}
        />
      </label>}
      <label className={css.checkbox}>
        <input
          type="checkbox"
          checked={draft.enabled}
          onChange={(event) => { setDraft({ ...draft, enabled: event.target.checked }) }}
        />
        <span>{t('enabled')}</span>
      </label>
      <div className={css.actions}>
        <Button type="submit" variant="primary" size="sm" disabled={!state.writable}>{t('save')}</Button>
        <Button size="sm" onClick={() => { setDraft(null) }}>{t('cancel')}</Button>
      </div>
    </form>}
  </div>
}
