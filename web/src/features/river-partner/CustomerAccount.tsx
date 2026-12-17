import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

import { sendRiver } from './api'
import type { Fields } from './lib/actions'

export function CustomerAccountChoice({
  values,
  set,
}: {
  values: Fields
  set: (key: string, value: string) => void
}) {
  const { t } = useTranslation()
  const [query, change] = useState('')
  const [busy, pending] = useState(false)
  const [error, report] = useState(false)
  const linked = values.AccountMode === 'link'
  function clear() {
    set('MatchedUser', '')
    set('MatchedLabel', '')
    report(false)
  }
  async function lookup() {
    if (!query.trim() || busy) return
    clear()
    pending(true)
    try {
      const result = await sendRiver<{ id: number; label: string }>(
        JSON.stringify({ Action: { Op: 'linkLookup', Search: query.trim() } })
      )
      set('MatchedUser', String(result.id))
      set('MatchedLabel', result.label)
    } catch {
      report(true)
    } finally {
      pending(false)
    }
  }
  return (
    <div className='col-span-full grid gap-3 text-sm'>
      <label className='grid gap-1.5'>
        {t('Creation method')}
        <NativeSelect
          value={linked ? 'link' : 'new'}
          disabled={busy}
          onChange={(e) => {
            clear()
            change('')
            set('AccountMode', e.target.value)
          }}
        >
          <NativeSelectOption value='new'>
            {t('Create new customer')}
          </NativeSelectOption>
          <NativeSelectOption value='link'>
            {t('Link existing user')}
          </NativeSelectOption>
        </NativeSelect>
      </label>
      {linked && (
        <>
          <p className='text-muted-foreground'>
            {t(
              'Only ordinary RIVER accounts with no previous reseller affiliation are eligible. The user must confirm in their console.'
            )}
          </p>
          <div className='flex items-end gap-2'>
            <label className='grid flex-1 gap-1.5'>
              {t('User ID or exact email')}
              <Input
                required
                value={query}
                disabled={busy}
                maxLength={50}
                autoComplete='off'
                onChange={(event) => {
                  clear()
                  change(event.target.value)
                }}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault()
                    void lookup()
                  }
                }}
              />
            </label>
            <Button
              type='button'
              variant='outline'
              disabled={busy || !query.trim()}
              onClick={() => void lookup()}
            >
              {busy ? t('Loading...') : t('Find account')}
            </Button>
          </div>
          {error && (
            <p className='text-destructive' role='alert'>
              {t('Account unavailable for linking')}
            </p>
          )}
          {values.MatchedUser && (
            <p role='status'>
              {values.MatchedLabel} · #{values.MatchedUser}
            </p>
          )}
        </>
      )}
    </div>
  )
}
