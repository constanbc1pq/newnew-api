import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { QRCodeSVG } from 'qrcode.react'
import { Dialog } from '@/components/dialog'
import { ConfirmDialog } from '@/components/confirm-dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { PasswordInput } from '@/components/password-input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { CopyButton } from '@/components/copy-button'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { handleServerError } from '@/lib/handle-server-error'
import { fingerprint, sendRiver } from './api'
import { balances, money } from './lib/balances'
import {
  buildAction,
  fieldsFor,
  inputSchema,
  initialFields,
  labels,
  options,
  quote,
  type Fields,
} from './lib/actions'
import type { Edit, Result, View } from './types'

type Props = {
  edit: Edit
  view: View
  close: () => void
  select: (id: number) => void
}

function Preview(props: { values: Fields; edit: Edit; view: View }) {
  const { t } = useTranslation()
  const a = props.view.agency
  if (!a || props.edit.action.Op !== 'receipt') return null
  const c = a.Customers[String(props.edit.action.Customer)]
  if (!c) return null
  try {
    const { retail, cost } = quote(props.values, c.Rate)
    const current = balances(a, c.ID).available
    return (
      <div className='bg-muted space-y-1 rounded-lg p-4 text-sm tabular-nums'>
        <p>
          {c.Name} · {c.Rate / 10000}×
        </p>
        <p>
          {t('Factory balance')} {money(current)} → {money(current + retail)}
        </p>
        <p>
          {t('Available procurement')} {money(a.Available)} →{' '}
          {money(a.Available >= cost ? a.Available - cost : a.Available)}
        </p>
        <p>
          {t('Required procurement')} {money(cost)}
        </p>
        {cost > a.Available && (
          <p role='alert' className='text-destructive'>
            {t('Insufficient backing. Receipt will await allocation.')}
          </p>
        )}
      </div>
    )
  } catch {
    return <p>{t('Enter the amount and exchange rate to preview.')}</p>
  }
}

function Delivery(props: {
  result: Result
  view: View
  edit: Edit
  close: () => void
}) {
  const { t } = useTranslation()
  const { key, invitation } = props.result
  const [selected, setSelected] = useState(0)
  const names = props.edit.defaults?.Names?.split('\n') ?? []
  const showing = props.result.keys?.[selected] ?? key
  const factory =
    props.view.agency?.Customers[String(props.edit.action.Customer)]
  const policy = Object.values(props.view.agency?.Keys ?? {}).find(
    (k) => k.Customer === factory?.ID && k.Mask === showing?.slice(-6)
  )
  const authorized = factory?.Models?.length
    ? factory.Models
    : props.view.agency?.Models
  const models = policy?.Models?.length
    ? authorized?.filter((m) => policy.Models?.includes(m))
    : authorized
  const config = [
    'model_provider = "river"',
    '[model_providers.river]',
    'name = "RIVER"',
    'base_url = ' + JSON.stringify(props.view.gateway),
    'wire_api = "responses"',
    'env_key = "RIVER_API_KEY"',
  ].join('\n')
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) props.close()
      }}
      title={t('One-time delivery')}
      description={t('Save this now. It cannot be displayed again.')}
    >
      <div className='space-y-3'>
        {props.result.keys && props.result.keys.length > 1 && (
          <NativeSelect
            aria-label={t('Key')}
            value={selected}
            onChange={(e) => setSelected(Number(e.target.value))}
          >
            {props.result.keys.map((_, i) => (
              <NativeSelectOption key={i} value={i}>
                {names[i] || String(i + 1)}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        )}
        <div className='flex items-center gap-2'>
          <code className='min-w-0 break-all'>{showing || invitation}</code>
          <CopyButton value={showing || invitation || ''} />
        </div>
        {invitation && (
          <QRCodeSVG
            value={invitation}
            size={168}
            title={t('Invitation QR code')}
          />
        )}
        {key && (
          <>
            <p>
              {t('Available models')} · {models?.join(', ')}
            </p>
            <p>
              {t(
                'Set RIVER_API_KEY in your environment and select river as the Codex model provider.'
              )}
            </p>
            <pre className='bg-muted overflow-auto rounded-lg p-3'>
              {config}
            </pre>
            <CopyButton size='sm' variant='outline' value={config}>
              {t('Copy Codex configuration')}
            </CopyButton>
            <CopyButton
              size='sm'
              variant='outline'
              value={[props.view.gateway, showing, models?.join(', ')].join(
                '\n'
              )}
            >
              {t('Copy connection details')}
            </CopyButton>
          </>
        )}
      </div>
    </Dialog>
  )
}

export function ActionDialog(props: Props) {
  const { t } = useTranslation()
  const client = useQueryClient()
  const verification = useSecureVerification()
  const [id] = useState(() => crypto.randomUUID())
  const [result, setResult] = useState<Result>()
  const a = props.view.agency
  const edit = props.edit
  const form = useForm<Fields>({
    resolver: zodResolver(inputSchema),
    defaultValues: initialFields(edit, a),
  })
  const fields = fieldsFor(edit.action)
  const values = useWatch({ control: form.control })
  const mutation = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (input: Fields) => {
      const action = buildAction(edit, input, id)
      const payload = JSON.stringify({ Agency: a?.ID ?? 0, Action: action })
      const proof = await verification.requestVerification({
        scope: 'river.write',
        context: { digest: await fingerprint(payload) },
        title: t('Confirm transaction'),
        description: t(edit.title),
      })
      if (!proof) return
      return sendRiver<Result>(payload, proof.proof_token)
    },
    onError: (error) => handleServerError(error),
    onSuccess: async (response) => {
      if (!response) return
      if (
        response.url &&
        response.url.startsWith('https://checkout.stripe.com/')
      ) {
        window.location.assign(response.url)
        return
      }
      if (response.key || response.invitation) setResult(response)
      else {
        if (edit.action.Op === 'accept')
          toast.success(t('Invitation submitted'))
        else
          toast.success(
            response.status === 'received'
              ? t('Received, awaiting allocation')
              : t('Saved successfully'),
            { description: response.order }
          )
        props.close()
        if (response.agency) props.select(response.agency)
      }
      await client.invalidateQueries({ queryKey: ['river'] })
    },
  })
  if (result)
    return (
      <Delivery
        result={result}
        edit={{ ...edit, defaults: { Names: form.getValues('Names') } }}
        view={props.view}
        close={props.close}
      />
    )
  const submit = form.handleSubmit(
    (data) => mutation.mutate(data),
    () => toast.error(t('Invalid input'))
  )
  const open = !verification.isActive
  const onOpenChange = (next: boolean) => {
    if (!next && !mutation.isPending) props.close()
  }
  const description = [
    a?.Name,
    a?.Customers[String(edit.action.Customer)]?.Name,
    edit.action.Original,
    edit.action.UserID,
    edit.action.Key,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <>
      {!fields.length ? (
        <ConfirmDialog
          open={open}
          onOpenChange={onOpenChange}
          title={t(edit.title)}
          desc={description || t('Confirm transaction')}
          handleConfirm={() => void submit()}
          isLoading={mutation.isPending}
        />
      ) : (
        <Dialog
          open={open}
          onOpenChange={onOpenChange}
          title={t(edit.title)}
          description={description || t('Confirm transaction')}
        >
          <form className='grid gap-4 sm:grid-cols-2' onSubmit={submit}>
            {fields.includes('Plan') && !!props.view.plans?.length && (
              <label className='col-span-full grid gap-1.5 text-sm'>
                {t('Apply price template')}
                <NativeSelect
                  defaultValue=''
                  onChange={(event) => {
                    const plan = props.view.plans?.find(
                      (p) => p.Name === event.target.value
                    )
                    if (!plan) return
                    form.setValue('Plan', plan.Name)
                    form.setValue('Rate', String(plan.Rate / 10000))
                    form.setValue(
                      'Rates',
                      Object.entries(plan.Rates ?? {})
                        .map(([model, rate]) => model + '=' + rate / 10000)
                        .join(', ')
                    )
                  }}
                >
                  <NativeSelectOption value=''>
                    {t('Select a template')}
                  </NativeSelectOption>
                  {props.view.plans.map((p) => (
                    <NativeSelectOption key={p.Name} value={p.Name}>
                      {p.Name} · {p.Rate / 10000}×
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
              </label>
            )}
            {edit.action.Op === 'procurementReturn' && (
              <p className='col-span-full text-sm'>
                {t(
                  'Record only a completed refund. This action deducts available procurement credit.'
                )}
              </p>
            )}
            {fields.map((k) => {
              const label = t(labels[k] ?? k)
              const input = form.register(k)
              let control = (
                <Input
                  {...input}
                  autoComplete='off'
                  type={
                    ['Expires', 'PaidAt'].includes(k)
                      ? 'datetime-local'
                      : 'text'
                  }
                />
              )
              if (options[k])
                control = (
                  <NativeSelect {...input} className='w-full'>
                    {options[k].map((item) => (
                      <NativeSelectOption key={item} value={item}>
                        {t(item)}
                      </NativeSelectOption>
                    ))}
                  </NativeSelect>
                )
              if (k === 'Secret' || k === 'Webhook')
                control = (
                  <PasswordInput {...input} autoComplete='new-password' />
                )
              if (
                [
                  'Names',
                  'ProcurementInstructions',
                  'Offline',
                  'Note',
                  'Terms',
                  'Home',
                  'Rates',
                ].includes(k)
              )
                control = <Textarea {...input} />
              return (
                <label key={k} className='grid min-w-0 gap-1.5 text-sm'>
                  {label}
                  {control}
                </label>
              )
            })}
            <div className='col-span-full'>
              <Preview
                values={inputSchema.safeParse(values).data ?? {}}
                view={props.view}
                edit={edit}
              />
            </div>
            <Button
              type='submit'
              disabled={mutation.isPending}
              className='col-span-full'
            >
              {t('Review and confirm')}
            </Button>
          </form>
        </Dialog>
      )}
      <SecureVerificationDialog {...verification.dialogProps} />
    </>
  )
}
