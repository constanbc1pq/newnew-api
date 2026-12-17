import { Link } from '@tanstack/react-router'
import { KeyRound } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'

import { EmptyState } from '@/components/empty-state'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useRiverView } from '@/features/river-partner/api'
import { issueModels } from '@/features/river-partner/lib/issue'
import type { Actor, View } from '@/features/river-partner/types'

import type { ModelOption } from './types'

export type CustomerSelection = {
  tokenId: number
  models: ModelOption[]
  picker: (disabled: boolean) => ReactNode
}

function chatKeys(view: View, customerId: string) {
  const agency = view.agency
  const customer = agency?.Customers[customerId]
  if (
    !agency?.Enabled ||
    !customer?.Enabled ||
    customer.TransferPending ||
    customer.Transferred ||
    view.actor.Role !== 'customer' ||
    view.actor.Customer !== customerId
  ) {
    return []
  }
  const chat = issueModels(agency, customer).filter((name) =>
    view.endpoints?.[name]?.includes('/v1/chat/completions')
  )
  const now = Date.now() / 1000
  return Object.values(agency.Keys ?? {}).flatMap((key) => {
    if (
      key.Customer !== customerId ||
      !Number.isSafeInteger(key.TokenID) ||
      key.TokenID <= 0 ||
      !key.Enabled ||
      key.Revoked ||
      (key.Expires > 0 && key.Expires <= now) ||
      (key.Limit > 0 && key.Spent >= key.Limit)
    ) {
      return []
    }
    const models = chat
      .filter((name) => !key.Models?.length || key.Models.includes(name))
      .map((value) => ({ value, label: value }))
    return models.length
      ? [
          {
            tokenId: key.TokenID,
            label: `${key.Name} · ••••${key.Mask}`,
            models,
          },
        ]
      : []
  })
}

export function CustomerKeys({
  actor,
  children,
}: {
  actor: Actor
  children: (selection: CustomerSelection) => ReactNode
}) {
  const { t } = useTranslation()
  const view = useRiverView(actor.Agency, 0)
  const [chosen, choose] = useState('')
  if (view.isLoading) return <LoadingState />
  if (view.isError || !view.data) {
    return <ErrorState onRetry={() => void view.refetch()} />
  }
  const keys = chatKeys(view.data, actor.Customer)
  const onlyKey = keys.length === 1 ? keys[0] : undefined
  const selected = chosen
    ? keys.find((key) => String(key.tokenId) === chosen)
    : onlyKey
  const refresh = (
    <Button
      size='sm'
      variant='outline'
      disabled={view.isFetching}
      onClick={() => void view.refetch()}
    >
      {t('Refresh')}
    </Button>
  )
  if (!keys.length) {
    return (
      <EmptyState
        icon={KeyRound}
        title={t('No API key available for chat')}
        description={t('Check your API keys and authorized chat models.')}
        action={
          <div className='flex gap-2'>
            {refresh}
            <Button size='sm' render={<Link to='/keys' />}>
              {t('API Keys')}
            </Button>
          </div>
        }
      />
    )
  }
  const picker = (disabled: boolean) => (
    <div className='border-b px-4 py-3'>
      <div className='mx-auto flex max-w-4xl flex-wrap items-center gap-2'>
        <label htmlFor='playground-key' className='text-sm font-medium'>
          {t('Billing key')}
        </label>
        <NativeSelect
          className='min-w-0 flex-1 sm:max-w-xs'
          id='playground-key'
          disabled={disabled}
          value={selected?.tokenId ?? ''}
          onChange={(event) => choose(event.target.value)}
        >
          {!selected && (
            <NativeSelectOption disabled value=''>
              {t('Select an API key')}
            </NativeSelectOption>
          )}
          {keys.map((key) => (
            <NativeSelectOption key={key.tokenId} value={key.tokenId}>
              {key.label}
            </NativeSelectOption>
          ))}
        </NativeSelect>
        {!disabled && refresh}
        <span className='text-muted-foreground w-full text-xs lg:ml-auto lg:w-auto'>
          {t(
            'Chat usage counts toward this key and is charged to your customer balance.'
          )}
        </span>
      </div>
    </div>
  )
  if (!selected) {
    return (
      <>
        {picker(false)}
        <EmptyState icon={KeyRound} title={t('Select an API key')} />
      </>
    )
  }
  return children({
    tokenId: selected.tokenId,
    models: selected.models,
    picker,
  })
}
