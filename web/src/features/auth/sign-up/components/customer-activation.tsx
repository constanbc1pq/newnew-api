import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { PasswordInput } from '@/components/password-input'
import { Turnstile } from '@/components/turnstile'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { LegalConsent } from '@/features/auth/components/legal-consent'
import { useTurnstile } from '@/features/auth/hooks/use-turnstile'
import { useStatus } from '@/hooks/use-status'
import { api } from '@/lib/api'
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'

export function CustomerActivation({ invite }: { invite: string }) {
  const { t } = useTranslation()
  const { status } = useStatus()
  const turnstile = useTurnstile()
  const [widget, reset] = useState(0)
  const [identity, show] = useState<{ agency: string; customer: string }>()
  const [email, changeEmail] = useState('')
  const [consent, agree] = useState(false)
  const [busy, pending] = useState(false)
  const [done, finish] = useState(false)
  const required =
    status?.user_agreement_enabled || status?.privacy_policy_enabled
  if (!/^[a-f0-9]{64}$/.test(invite)) {
    return <p role='alert'>{t('Invitation expired')}</p>
  }
  if (done) {
    return (
      <p role='status'>
        {t('Account activated. Sign in with your new credentials.')}
      </p>
    )
  }
  async function submit(form: HTMLFormElement, send: boolean) {
    if (busy || !turnstile.validateTurnstile()) return
    const values = new FormData(form)
    if (!send && values.get('Password') !== values.get('confirm')) {
      toast.error(t('Passwords do not match'))
      return
    }
    if (!send && required && !consent) {
      toast.error(t('Please agree to the legal terms first'))
      return
    }
    pending(true)
    try {
      const action = send
        ? { Step: 'send' }
        : {
            Step: 'activate',
            Username: values.get('Username'),
            Code: values.get('Code'),
            Password: values.get('Password'),
            Consent: consent,
          }
      const { data } = await api.post<{
        success: boolean
        data: { agency: string; customer: string }
        message: string
      }>(
        '/api/river/activate',
        { ...action, Email: email, Invite: invite },
        {
          headers: { 'X-River-Console': '1' },
          params: { turnstile: turnstile.turnstileToken },
          singleUseAuthorization: true,
        }
      )
      const reply = requireServerSuccess(data)
      if (send) {
        show(reply.data)
        toast.success(t('Verification code sent'))
      } else {
        finish(true)
      }
    } catch (error) {
      handleServerError(error)
    } finally {
      pending(false)
      turnstile.setTurnstileToken('')
      reset((x) => x + 1)
    }
  }
  return (
    <form
      className='grid gap-4 text-sm'
      onSubmit={(event) => {
        event.preventDefault()
        void submit(event.currentTarget, !identity)
      }}
    >
      <p className='text-muted-foreground'>
        {t(
          'Verify your email to activate your existing customer account. Your balance and API keys will stay the same.'
        )}
      </p>
      <label className='grid gap-1.5'>
        {t('Email')}
        <Input
          autoComplete='email'
          type='email'
          required
          maxLength={50}
          value={email}
          disabled={busy}
          onChange={(e) => {
            changeEmail(e.target.value)
            show(undefined)
          }}
        />
      </label>
      {identity && (
        <>
          <p className='bg-muted rounded-lg p-3'>
            {t('Reseller')} · {identity.agency}
            <br />
            {t('Customer')} · {identity.customer}
          </p>
          <label className='grid gap-1.5'>
            {t('Verification code')}
            <Input
              name='Code'
              autoComplete='one-time-code'
              inputMode='numeric'
              required
              pattern='[0-9]{8}'
              maxLength={8}
            />
          </label>
          <Button
            variant='outline'
            type='button'
            disabled={busy}
            onClick={(e) => {
              const form = e.currentTarget.closest('form')
              if (form) void submit(form, true)
            }}
          >
            {t('Resend code')}
          </Button>
          <label className='grid gap-1.5'>
            {t('Username')}
            <Input
              name='Username'
              autoComplete='username'
              required
              minLength={3}
              maxLength={20}
              pattern='[a-zA-Z0-9_][a-zA-Z0-9_.\x2d]{2,19}'
            />
            <span className='text-muted-foreground text-xs'>
              {t(
                'Use 3–20 letters, digits, underscores, dots or hyphens. Start with a letter, digit or underscore.'
              )}
            </span>
          </label>
          <label className='grid gap-1.5'>
            {t('Password')}
            <PasswordInput
              name='Password'
              autoComplete='new-password'
              minLength={8}
              maxLength={128}
              required
            />
          </label>
          <label className='grid gap-1.5'>
            {t('Confirm password')}
            <PasswordInput
              name='confirm'
              autoComplete='new-password'
              minLength={8}
              maxLength={128}
              required
            />
          </label>
          <LegalConsent
            status={status}
            checked={consent}
            onCheckedChange={agree}
          />
        </>
      )}
      {turnstile.isTurnstileEnabled && (
        <Turnstile
          key={widget}
          siteKey={turnstile.turnstileSiteKey}
          onVerify={turnstile.setTurnstileToken}
        />
      )}
      <Button
        type='submit'
        disabled={busy || !status || Boolean(identity && required && !consent)}
      >
        {identity
          ? t('Activate customer account')
          : t('Send verification code')}
      </Button>
    </form>
  )
}
