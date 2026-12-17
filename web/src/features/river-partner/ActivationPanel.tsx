import { useQuery } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { formatTimestamp } from '@/lib/format'
import { handleServerError } from '@/lib/handle-server-error'
import { useAuthStore } from '@/stores/auth-store'

import { fingerprint, sendRiver } from './api'
import { accountLabels } from './lib/account-labels'

type Details = {
  username: string
  displayName: string
  customerName: string
  agencyName: string
  state: string
  canIssue: boolean
  activatedAt: number
  expires: number
}
type Delivery = { invitation: string; expires: number }

export function ActivationPanel({
  agency,
  customer,
  user,
  manage,
}: {
  agency: number
  customer: string
  user: number
  manage?: () => void
}) {
  const { t } = useTranslation()
  const actor = useAuthStore((s) => s.auth.user?.id)
  const verification = useSecureVerification()
  const [busy, setBusy] = useState(false)
  const [delivery, setDelivery] = useState<Delivery>()
  const target = { Customer: customer, UserID: user }
  const query = useQuery({
    queryKey: ['river', actor, 'customerAccount', agency, customer, user],
    gcTime: 0,
    retry: false,
    refetchInterval: 30000,
    queryFn: ({ signal }) =>
      sendRiver<Details>(
        JSON.stringify({
          Agency: agency,
          Action: { Op: 'customerAccount', ...target },
        }),
        undefined,
        signal
      ),
  })
  async function issue() {
    if (busy) return
    setBusy(true)
    try {
      const payload = JSON.stringify({
        Agency: agency,
        Action: { Op: 'invitation', ID: crypto.randomUUID(), ...target },
      })
      const authorization = await verification.requestVerification({
        scope: 'river.write',
        context: { digest: await fingerprint(payload) },
        title: t('Generate activation link'),
        description: [query.data?.agencyName, query.data?.username].join(' · '),
      })
      if (!authorization) return
      setDelivery(undefined)
      const result = await sendRiver<Delivery>(
        payload,
        authorization.proof_token
      )
      if (!result.invitation || !result.expires) {
        throw new Error(t('Reissue activation link'))
      }
      setDelivery(result)
      await query.refetch()
    } catch (error) {
      handleServerError(error)
    } finally {
      setBusy(false)
    }
  }
  const info = query.data
  if (query.isLoading) return <LoadingState />
  if (!info || query.isError) {
    return <ErrorState onRetry={() => void query.refetch()} />
  }
  const expires = info.expires
  const activeLink =
    delivery && delivery.expires === expires ? delivery.invitation : undefined
  const facts = [
    [t('Customer login'), info.username],
    [t('Display name'), info.displayName],
    [t('Customer name'), info.customerName],
    [t('Reseller'), info.agencyName],
    [t('Account status'), t(accountLabels[info.state] ?? info.state)],
  ]
  if (info.activatedAt) {
    facts.push([t('Activated at'), formatTimestamp(info.activatedAt)])
  }
  return (
    <section className='grid gap-4 rounded-xl border p-4 text-sm'>
      <dl className='grid gap-3 sm:grid-cols-2'>
        {facts.map(([label, value]) => (
          <div key={label} className='min-w-0'>
            <dt className='text-muted-foreground text-xs'>{label}</dt>
            <dd className='mt-1 font-medium break-words'>{value || '—'}</dd>
          </div>
        ))}
      </dl>
      {info.canIssue && (
        <div className='grid gap-3 border-t pt-4'>
          <div className='flex flex-wrap items-center justify-between gap-2'>
            <h3 className='font-semibold'>{t('Activation link')}</h3>
            <Button
              type='button'
              size='sm'
              variant={expires ? 'outline' : 'default'}
              disabled={busy}
              onClick={() => void issue()}
            >
              {expires
                ? t('Reissue activation link')
                : t('Generate activation link')}
            </Button>
          </div>
          {activeLink && (
            <>
              <div className='flex min-w-0 items-center gap-2'>
                <Input
                  aria-label={t('Activation link')}
                  value={activeLink}
                  readOnly
                  onFocus={(event) => event.target.select()}
                />
                <CopyButton value={activeLink}>
                  {t('Copy activation link')}
                </CopyButton>
              </div>
              <QRCodeSVG
                value={activeLink}
                size={168}
                marginSize={4}
                className='justify-self-center'
                title={t('Invitation QR code')}
              />
            </>
          )}
          {expires > 0 && (
            <p>
              {t('Expires at')} · {formatTimestamp(expires)}
            </p>
          )}
          <p className='text-muted-foreground text-xs'>
            {t(
              'Only the customer sets the password. Links are shown once, last 24 hours and replace any previous link.'
            )}
          </p>
        </div>
      )}
      {info.state === 'active' && manage && (
        <Button type='button' variant='outline' onClick={manage}>
          {t('Manage account')}
        </Button>
      )}
      <SecureVerificationDialog {...verification.dialogProps} />
    </section>
  )
}
