import { useTranslation } from 'react-i18next'

import { accountLabels } from '@/features/river-partner/lib/account-labels'

import type { User } from '../types'

export function ResellerIdentity({
  membership: m,
}: {
  membership: NonNullable<User['river']>
}) {
  const { t } = useTranslation()
  const titles: Record<string, string> = {
    owner: 'Reseller',
    customer: 'End customer',
    pending: 'Pending approvals',
  }
  return (
    <div className='grid min-w-0 gap-0.5 text-sm'>
      <span>
        {t(titles[m.Role] ?? m.Role)}
        {!m.AccountState &&
          !m.Enabled &&
          m.Role !== 'pending' &&
          ` · ${t('Disabled')}`}
      </span>
      <span
        className='text-muted-foreground max-w-48 truncate text-xs'
        title={m.Name}
      >
        {m.Name} · #{m.Agency}
      </span>
      <span className='text-muted-foreground text-xs'>
        {t(
          m.AccountState
            ? (accountLabels[m.AccountState] ?? m.AccountState)
            : m.State
        )}
        {m.Pending && m.Role !== 'pending' && ` · ${t('Pending approvals')}`}
      </span>
    </div>
  )
}
