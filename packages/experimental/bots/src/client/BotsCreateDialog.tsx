/**
 * Create a bot: the dialog the panel opens. A bot gets a name, a description of
 * what it owns, and the computer and agent its runs start from.
 */

import { useCallback, useEffect, useState } from 'react'
import { Button, IconChevronDownOutlineRegular, Menu, Modal } from '@deepseek-ai/dsh-client-ui-primitives/client'
import { BotsIcon } from './BotsIcon.tsx'
import { BotAvatar } from './BotAvatar.tsx'
import type { BotsKey } from './locales.ts'
import css from './BotsCreateDialog.module.css'

/** One choice offered by the Host. */
export interface CreateOption {
  id: string
  label: string
}

/** The shares this dialog reads. */
export interface BotsCreateDialogProps {
  /** Resolves a key in this plugin's dictionary. */
  t: (key: BotsKey) => string
  /** Whether the dialog is showing. */
  open: boolean
  /** Close command from the dialog, Escape, or the mask. */
  onClose: () => void
  /** Register the bot; resolves once the Host accepted it. */
  onCreate: (request: { name: string; role: string; computer: string; agent: string }) => Promise<void>
}

/** The choice sets the Host reports. */
interface Options {
  computers: CreateOption[]
  agents: CreateOption[]
}

/**
 * Render the create dialog.
 * @param props - translated copy, open state, and the callbacks.
 * @returns the dialog element.
 */
export function BotsCreateDialog(props: BotsCreateDialogProps): React.ReactNode {
  const { t, open, onClose, onCreate } = props
  const [name, setName] = useState('')
  const [role, setRole] = useState('')
  const [options, setOptions] = useState<Options>({ computers: [], agents: [] })
  const [computer, setComputer] = useState<CreateOption | null>(null)
  const [agent, setAgent] = useState<CreateOption | null>(null)
  const [busy, setBusy] = useState(false)
  const [picker, setPicker] = useState<'computer' | 'agent' | null>(null)

  useEffect(() => {
    if (!open) return
    // An object holds the flag so narrowing inside the callback cannot hide the check.
    const state = { live: true }
    void (async () => {
      try {
        const response = await fetch('/bots/api/options')
        if (!response.ok) return
        const body = await response.json() as Partial<Options>
        // The wire is a boundary: a body without both lists leaves the pickers empty.
        if (!state.live || !Array.isArray(body.computers) || !Array.isArray(body.agents)) return
        setOptions({ computers: body.computers, agents: body.agents })
        setComputer(body.computers[0] ?? null)
        setAgent(body.agents[0] ?? null)
      } catch {
        // The dialog still works without the pickers; the panel reports a failed create.
        return
      }
    })()
    return () => { state.live = false }
  }, [open])

  const submit = useCallback(async () => {
    // The create button is the only caller and stays disabled until a name exists.
    setBusy(true)
    try {
      await onCreate({ name, role, computer: computer?.id ?? '', agent: agent?.id ?? '' })
      setName('')
      setRole('')
      onClose()
    } finally {
      setBusy(false)
    }
  }, [agent, computer, name, onClose, onCreate, role])

  return (
    <Modal
      open={open}
      onClose={onClose}
      closeLabel={t('close')}
      title={t('createTitle')}
      footer={(
        <>
          <Button variant="ghost" onClick={onClose}>{t('cancel')}</Button>
          <Button variant="primary" disabled={busy || name.trim() === ''} onClick={() => { void submit() }}>
            {busy ? t('creating') : t('create')}
          </Button>
        </>
      )}
    >
      <div className={css.body}>
        <div className={css.identity}>
          {name.trim() === ''
            ? <span className={css.avatar} aria-hidden><BotsIcon /></span>
            : <BotAvatar name={name} className={css.avatar} />}
          {/* A heading-shaped field: the primitive input chrome would box the name. */}
          <input
            className={css.name}
            value={name}
            aria-label={t('nameLabel')}
            placeholder={t('namePlaceholder')}
            onChange={(event) =>{  setName(event.target.value) }}
          />
        </div>
        <textarea
          className={css.details}
          value={role}
          aria-label={t('rolePlaceholder')}
          placeholder={t('rolePlaceholder')}
          onChange={(event) =>{  setRole(event.target.value) }}
        />
        <div className={css.pickers}>
          <div className={css.picker}>
            <span className={css.pickerLabel}>{t('computer')}</span>
            <Menu
              open={picker === 'computer'}
              anchor={(
                <Button
                  variant="outline"
                  className={css.pickerButton}
                  disabled={options.computers.length === 0}
                  onClick={() =>{  setPicker(picker === 'computer' ? null : 'computer') }}
                >
                  <span>{computer?.label ?? t('computerNone')}</span>
                  <span className={css.chevron} aria-hidden><IconChevronDownOutlineRegular /></span>
                </Button>
              )}
              items={options.computers.map(option => ({ id: option.id, label: option.label }))}
              selectedId={computer?.id}
              onSelect={(id) => {
                const next = options.computers.find(option => option.id === id)
                // Only a row the Host offered can be chosen.
                /* v8 ignore next -- the menu only offers ids from this list. */
                if (next !== undefined) setComputer(next)
              }}
              onClose={() =>{  setPicker(null) }}
            />
          </div>
          <div className={css.picker}>
            <span className={css.pickerLabel}>{t('agent')}</span>
            <Menu
              open={picker === 'agent'}
              anchor={(
                <Button
                  variant="outline"
                  className={css.pickerButton}
                  disabled={options.agents.length === 0}
                  onClick={() =>{  setPicker(picker === 'agent' ? null : 'agent') }}
                >
                  <span>{agent?.label ?? t('agentNone')}</span>
                  <span className={css.chevron} aria-hidden><IconChevronDownOutlineRegular /></span>
                </Button>
              )}
              items={options.agents.map(option => ({ id: option.id, label: option.label }))}
              selectedId={agent?.id}
              onSelect={(id) => {
                const next = options.agents.find(option => option.id === id)
                // Only a row the Host offered can be chosen.
                /* v8 ignore next -- the menu only offers ids from this list. */
                if (next !== undefined) setAgent(next)
              }}
              onClose={() =>{  setPicker(null) }}
            />
          </div>
        </div>
      </div>
    </Modal>
  )
}
