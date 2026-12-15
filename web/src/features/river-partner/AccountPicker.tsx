import { useQuery } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'
import {
  Combobox,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxList,
} from '@/components/ui/combobox'
import { useDebounce } from '@/hooks/use-debounce'

import { sendRiver } from './api'
import type { Candidate } from './types'

function accountLabel(u: Candidate) {
  return [
    u.name || u.username,
    u.name && u.username !== u.name ? u.username : '',
    u.email,
    `#${u.id}`,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function AccountPicker(props: {
  actor: number
  id: string
  select: (candidate?: Candidate) => void
}) {
  const { t } = useTranslation()
  const [search, setSearch] = useState('')
  const [offset, setOffset] = useState(0)
  const [open, setOpen] = useState(false)
  const term = useDebounce(search.trim(), 250)
  const id = Number(props.id || 0)
  const byId = !!id && !open
  const query = useQuery({
    queryKey: ['river', props.actor, 'candidates', byId ? id : 0, term, offset],
    gcTime: 0,
    retry: false,
    queryFn: () =>
      sendRiver<{ users: Candidate[]; more: boolean }>(
        JSON.stringify({
          Action: {
            Op: 'candidates',
            UserID: byId ? id : 0,
            Search: term,
            Offset: offset,
          },
        })
      ),
  })
  const users = query.data?.users ?? []
  const selected = users.find((u) => u.id === id)
  const [chosen, setChosen] = useState<Candidate>()
  const select = props.select
  useEffect(() => {
    if (byId && selected && !chosen) {
      setChosen(selected)
      select(selected)
    }
  }, [byId, chosen, selected, select])
  const busy = query.isFetching || search.trim() !== term
  const label = chosen ? accountLabel(chosen) : ''
  const title = t('Select a platform user')
  return (
    <div className='grid min-w-0 gap-1.5'>
      <label htmlFor='agency-account'>{title}</label>
      <Combobox<Candidate>
        open={open}
        onOpenChange={(next, details) => {
          setOpen(next)
          if (details.reason !== 'input-change') setSearch('')
          setOffset(0)
        }}
        items={busy ? [] : users}
        filter={null}
        value={chosen ?? selected ?? null}
        itemToStringLabel={accountLabel}
        isItemEqualToValue={(a, b) => a.id === b.id}
        inputValue={open ? search : label}
        onInputValueChange={(value, details) => {
          if (details.reason === 'input-change') {
            setSearch(value)
            setOffset(0)
            if (id) {
              setChosen(undefined)
              select()
            }
          }
        }}
        onValueChange={(u) => {
          if (u) {
            setChosen(u)
            select(u)
          }
        }}
      >
        <ComboboxInput
          id='agency-account'
          placeholder={t('Search by ID, username or email')}
          triggerAriaLabel={title}
        />
        <ComboboxContent>
          <ComboboxEmpty>
            {busy ? t('Loading...') : t('No eligible users found')}
          </ComboboxEmpty>
          <ComboboxList>
            {(user: Candidate) => (
              <ComboboxItem value={user} key={user.id}>
                <span className='break-all'>{accountLabel(user)}</span>
              </ComboboxItem>
            )}
          </ComboboxList>
          {(offset > 0 || query.data?.more) && (
            <div className='flex justify-between gap-2 p-2'>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={busy || !offset}
                onClick={() => setOffset(offset - 40)}
              >
                {t('Previous')}
              </Button>
              <Button
                type='button'
                size='sm'
                variant='outline'
                disabled={busy || !query.data?.more}
                onClick={() => setOffset(offset + 40)}
              >
                {t('Next')}
              </Button>
            </div>
          )}
        </ComboboxContent>
      </Combobox>
      {byId && !busy && !selected && (
        <p role='alert' className='text-destructive'>
          {t('This account is unavailable')}
        </p>
      )}
      {query.isError && (
        <Button
          type='button'
          variant='outline'
          onClick={() => void query.refetch()}
        >
          {t('Retry')}
        </Button>
      )}
    </div>
  )
}
