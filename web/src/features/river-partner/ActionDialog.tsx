import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { QRCodeSVG } from 'qrcode.react'
import { useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'
import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { PasswordInput } from '@/components/password-input'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { Textarea } from '@/components/ui/textarea'
import {
  SecureVerificationDialog,
  useSecureVerification,
} from '@/features/auth/secure-verification'
import { handleServerError } from '@/lib/handle-server-error'

import { fingerprint, sendRiver } from './api'
import { ConnectionGuide } from './ConnectionGuide'
import { CustomerFields, CustomerCreated } from './CustomerFields'
import { IssueKeyFields, KeySpendingLimit } from './IssueKeyFields'
import {
  buildAction,
  customerError,
  isPolicy,
  policyError,
  modelList,
  fieldsFor,
  inputSchema,
  initialFields,
  keyNames,
  keyLimit,
  labels,
  options,
  quote,
  type Fields,
} from './lib/actions'
import { balances, money } from './lib/balances'
import { issueError, issueModels } from './lib/issue'
import { preferredCurrency, topUpPayload, topUpQuote } from './lib/top-up'
import { usesWallet, walletDefaults, walletPayload } from './lib/wallet'
import { PolicyFields } from './PolicyFields'
import { TopUpFields } from './TopUpFields'
import type { Catalog, Edit, Result, View } from './types'
import { WalletFields } from './Wallet'

type Props = {
  edit: Edit
  next: (edit: Edit) => void
  view: View
  close: () => void
  select: (id: number) => void
}

function Preview(props: { values: Fields; edit: Edit; view: View }) {
  const { t } = useTranslation()
  const a = props.view.agency
  if (!a || props.edit.action.Op !== 'credit') return null
  const c = a.Customers[String(props.edit.action.Customer)]
  if (!c) return null
  try {
    const { retail, cost } = quote(
      { Currency: 'USD', OriginalAmount: props.values.Amount },
      c.Rate
    )
    const current = balances(a, c.ID).available
    return (
      <div className='bg-muted space-y-1 rounded-lg p-4 text-sm tabular-nums'>
        <p>
          {c.Name} · {c.Rate / 10000}×
        </p>
        <p>
          {t('Customer balance')} {money(current)} →{' '}
          {money(cost <= a.Available ? current + retail : current)}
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
            {t('Insufficient balance')}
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
  const names = keyNames(props.edit.defaults?.Names || '')
  const showing = props.result.keys?.[selected] ?? key
  const customerAccount =
    props.view.agency?.Customers[String(props.edit.action.Customer)]
  const policy = Object.values(props.view.agency?.Keys ?? {}).find(
    (k) => k.Customer === customerAccount?.ID && k.Mask === showing?.slice(-6)
  )
  const authorized =
    customerAccount && props.view.agency
      ? issueModels(props.view.agency, customerAccount)
      : props.view.agency?.Models
  const restricted =
    policy?.Models ?? modelList(props.edit.defaults?.Models || '')
  const models = restricted.length
    ? authorized?.filter((m) => restricted.includes(m))
    : authorized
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
            {props.result.keys.map((issued, i) => (
              <NativeSelectOption key={issued.slice(-12)} value={i}>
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
            <ConnectionGuide view={props.view} models={models} />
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
  const wallet = usesWallet(edit.action.Op)
  const receipt = edit.action.Op === 'receipt'
  const issuing = edit.action.Op === 'issue'
  const changingLimit = edit.action.Op === 'limit'
  const keyForm = issuing || changingLimit
  const target = issuing
    ? a?.Customers[String(edit.action.Customer)]
    : undefined
  let issueBlocked = ''
  if (issuing) {
    if (
      !a ||
      !target?.Enabled ||
      target.TransferPending ||
      target.Transferred ||
      (props.view.actor.Role === 'customer' && !target.SelfKeys)
    ) {
      issueBlocked = 'Key issuance unavailable for this customer.'
    } else if (!issueModels(a, target).length) {
      issueBlocked = 'No available models'
    }
  }
  const customer = receipt
    ? a?.Customers[String(edit.action.Customer)]
    : undefined
  const exchange = props.view.receiptExchange
  const [defaults] = useState(() => {
    if (wallet) return walletDefaults(edit, props.view)
    if (receipt && a) {
      return {
        ...initialFields(edit, a),
        Currency: preferredCurrency(a.ID),
        Method: 'offline',
      }
    }
    return initialFields(edit, a)
  })
  const form = useForm<Fields>({
    resolver: zodResolver(inputSchema),
    defaultValues: defaults,
  })
  const setKeyField = (key: string, value: string) => {
    form.setValue(key, value, { shouldDirty: true })
    form.clearErrors(key === 'Unlimited' ? 'Limit' : key)
  }
  const fields = fieldsFor(edit.action)
  const values = useWatch({ control: form.control })
  const topUp = customer
    ? topUpQuote(form.getValues(), customer.Rate, exchange)
    : null
  const blocked =
    receipt &&
    (!a ||
      !customer?.Enabled ||
      customer.TransferPending ||
      customer.Transferred ||
      customer.Rate !== edit.action.Rate ||
      !topUp ||
      topUp.cost > a.Available)
  const policy = isPolicy(edit.action.Op)
  const customerForm = [
    'customer',
    'customerDefaults',
    'customerProfile',
    'retailRate',
    'customerLimits',
  ].includes(edit.action.Op)
  const [advanced, toggle] = useState(false)
  const [problem, report] = useState('')
  const catalog = useQuery({
    queryKey: ['river', props.view.actor.UserID, 'catalog'],
    enabled: policy,
    gcTime: 0,
    retry: false,
    queryFn: () =>
      sendRiver<Catalog>(JSON.stringify({ Action: { Op: 'catalog' } })),
  })
  const selectedAgency = ['agency', 'saveTemplate', 'archiveTemplate'].includes(
    edit.action.Op
  )
    ? undefined
    : a
  const mutation = useMutation({
    retry: false,
    gcTime: 0,
    mutationFn: async (input: Fields) => {
      let action
      if (receipt && a) action = topUpPayload(edit, input, id, a, exchange)
      else if (wallet) action = walletPayload(edit, input, props.view, id)
      else action = buildAction(edit, input, id)
      const payload = JSON.stringify({
        Agency: selectedAgency?.ID ?? 0,
        Action: action,
      })
      const proof = await verification.requestVerification({
        scope: 'river.write',
        context: { digest: await fingerprint(payload) },
        title: t('Confirm transaction'),
        description: t(edit.title),
      })
      if (!proof) return
      return sendRiver<Result>(payload, proof.proof_token)
    },
    onError: (error) => {
      handleServerError(error)
      if (receipt) void client.invalidateQueries({ queryKey: ['river'] })
    },
    onSuccess: async (response) => {
      if (!response) return
      if (
        response.url &&
        response.url.startsWith('https://checkout.stripe.com/')
      ) {
        window.location.assign(response.url)
        return
      }
      if (
        response.image ||
        response.key ||
        response.invitation ||
        (edit.action.Op === 'customer' && response.customer)
      ) {
        setResult(response)
      } else {
        if (edit.action.Op === 'walletTransfer' && response.status !== 'paid') {
          toast.warning(
            t(
              response.status === 'returned'
                ? 'Transfer returned'
                : 'Transfer pending. Do not submit again.'
            )
          )
        } else if (response.status === 'review') {
          toast.info(t('Association submitted for platform review'))
        } else if (edit.action.Op === 'accept') {
          toast.success(t('Invitation submitted'))
        } else {
          toast.success(
            response.status === 'received'
              ? t('Received, awaiting allocation')
              : t('Saved successfully'),
            { description: response.order }
          )
        }
        props.close()
        if (response.agency) props.select(response.agency)
      }
      await Promise.all([
        client.invalidateQueries({ queryKey: ['river'] }),
        client.invalidateQueries({ queryKey: ['users'] }),
      ])
    },
  })
  if (result?.customer && edit.action.Op === 'customer') {
    return (
      <CustomerCreated
        view={props.view}
        Customer={result.customer}
        invitation={result.invitation}
        pending={result.status === 'pending'}
        name={form.getValues('Name')}
        next={props.next}
        close={props.close}
      />
    )
  }
  if (result?.image) {
    return (
      <Dialog
        open
        title={t('Payment receipt')}
        description={String(edit.action.Original)}
        onOpenChange={(open) => {
          if (!open) props.close()
        }}
      >
        <img
          alt={t('Payment receipt')}
          src={`data:image/jpeg;base64,${result.image}`}
        />
      </Dialog>
    )
  }
  if (result) {
    return (
      <Delivery
        result={result}
        edit={{
          ...edit,
          defaults: {
            Names: form.getValues('Names'),
            Models: form.getValues('Models'),
          },
        }}
        view={props.view}
        close={props.close}
      />
    )
  }
  const submit = form.handleSubmit(
    (data) => {
      if (mutation.isPending || blocked || issueBlocked || data.Upload) return
      if (keyForm) {
        try {
          keyLimit(data)
        } catch (err) {
          form.setError('Limit', {
            message: err instanceof Error ? err.message : 'Invalid input',
          })
          return
        }
      }
      if (issuing && a && target) {
        const error = issueError(a, target, data)
        if (error) {
          if (error.key !== 'Names') toggle(true)
          form.setError(error.key, { message: error.message })
          return
        }
      }
      if (customerForm && a) {
        const error = customerError(edit.action.Op, a, data)
        if (error) {
          report(error)
          if (error !== 'Enter a customer name') toggle(true)
          return
        }
      }
      if (policy) {
        const issue = policyError(data)
        if (issue) {
          form.setError(issue.key, { message: issue.message })
          return
        }
        const route = catalog.data?.routes.find((r) => r.Group === data.Group)
        if (
          !route ||
          modelList(data.Models).some((m) => !route.Models.includes(m))
        ) {
          form.setError('Models', {
            message: 'Select available models in the channel group',
          })
          return
        }
      }
      if (wallet) {
        try {
          walletPayload(edit, data, props.view, id)
        } catch (err) {
          report(err instanceof Error ? err.message : 'Invalid input')
          return
        }
      }
      mutation.mutate(data)
    },
    () => toast.error(t('Invalid input'))
  )
  const open = !verification.isActive
  const onOpenChange = (next: boolean) => {
    if (!next && !mutation.isPending) props.close()
  }
  const description = [
    props.view.link?.Agency,
    props.view.link?.Name,
    selectedAgency?.Name,
    edit.action.Plan,
    a?.Customers[String(edit.action.Customer)]?.Name,
    edit.action.Original,
    edit.action.UserID,
    edit.action.Key,
    selectedAgency?.Orders[String(edit.action.Original)]?.Method,
  ]
    .filter(Boolean)
    .join(' · ')
  return (
    <>
      {(!fields.length && !wallet) ||
      ['walletCancel', 'walletProof'].includes(edit.action.Op) ? (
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
          contentClassName={policy ? 'sm:max-w-3xl' : undefined}
        >
          <form
            noValidate={policy || customerForm || keyForm}
            className='grid gap-4 sm:grid-cols-2'
            onSubmit={submit}
          >
            {edit.action.Op === 'agencyStatus' &&
              values.State === 'terminated' && (
                <p
                  className='text-destructive col-span-full text-sm'
                  role='alert'
                >
                  {t(
                    'Termination is permanent. Settle funds and customer links first. The owner and staff will lose reseller access.'
                  )}
                </p>
              )}
            {policy && catalog.isLoading && <LoadingState />}
            {policy && catalog.isError && (
              <ErrorState onRetry={() => void catalog.refetch()} />
            )}
            {policy && catalog.data && (
              <PolicyFields
                op={edit.action.Op}
                view={props.view}
                catalog={catalog.data}
                values={form.getValues()}
                set={(key, value) => {
                  form.setValue(key, value, { shouldDirty: true })
                  form.clearErrors()
                }}
              />
            )}
            {edit.action.Op === 'procurementReturn' && (
              <p className='col-span-full text-sm'>
                {t(
                  'Record only a completed refund. This action deducts available procurement credit.'
                )}
              </p>
            )}
            {customerForm && a && (
              <CustomerFields
                canPreview={props.view.actor.Role === 'owner'}
                customer={
                  typeof edit.action.Customer === 'string'
                    ? a.Customers[edit.action.Customer]
                    : undefined
                }
                op={edit.action.Op}
                agency={a}
                values={form.getValues()}
                advanced={advanced}
                toggle={() => toggle(!advanced)}
                set={(key, value) => {
                  form.setValue(key, value, { shouldDirty: true })
                  report('')
                }}
              />
            )}
            {issueBlocked && (
              <p
                role='alert'
                className='text-destructive col-span-full text-sm'
              >
                {t(issueBlocked)}
              </p>
            )}
            {issuing && a && target && !issueBlocked && (
              <IssueKeyFields
                agency={a}
                customer={target}
                exchange={exchange}
                values={form.getValues()}
                advanced={advanced}
                toggle={() => toggle(!advanced)}
                set={setKeyField}
              />
            )}
            {changingLimit && (
              <div className='col-span-full'>
                <KeySpendingLimit
                  values={form.getValues()}
                  set={setKeyField}
                  exchange={exchange}
                />
              </div>
            )}
            {receipt && a && customer && (
              <TopUpFields
                agency={a}
                customer={customer}
                values={form.getValues()}
                exchange={exchange}
                set={(key, value) =>
                  form.setValue(key, value, { shouldDirty: true })
                }
              />
            )}
            {receipt &&
              (!customer?.Enabled ||
                customer.Rate !== edit.action.Rate ||
                customer.TransferPending ||
                customer.Transferred) && (
                <p className='text-destructive col-span-full' role='alert'>
                  {t('Conflicting operation')}
                </p>
              )}
            {wallet && (
              <WalletFields
                edit={edit}
                v={form.getValues()}
                view={props.view}
                set={(key, value) => {
                  form.setValue(key, value)
                  report('')
                }}
              />
            )}
            {(wallet || customerForm) && problem && (
              <p
                className='text-destructive col-span-full text-sm'
                role='alert'
              >
                {t(problem)}
              </p>
            )}
            {!policy &&
              !keyForm &&
              !customerForm &&
              !wallet &&
              !receipt &&
              fields.map((k) => {
                const creditKind = edit.action.Op === 'credit' && k === 'Method'
                const label = t(creditKind ? 'Credit type' : (labels[k] ?? k))
                const locked =
                  edit.action.Op === 'proof' &&
                  Boolean(props.view.agency?.CollectionCurrency) &&
                  (k === 'Currency' ||
                    k === 'Exchange' ||
                    (k === 'Method' && !!props.view.agency?.CollectionMethod))
                const input = form.register(k)
                let control = (
                  <Input
                    {...input}
                    autoComplete='off'
                    readOnly={
                      locked || (k === 'Exchange' && values.Currency === 'USD')
                    }
                    required={k === 'Method' && edit.action.Op !== 'offline'}
                    type={
                      ['Expires', 'PaidAt'].includes(k)
                        ? 'datetime-local'
                        : 'text'
                    }
                  />
                )
                const choices = creditKind
                  ? ['gift', 'trial', 'adjustment']
                  : options[k]
                if (choices) {
                  control = (
                    <NativeSelect
                      {...input}
                      className='w-full'
                      onChange={(e) => {
                        void input.onChange(e)
                        if (k === 'Currency') {
                          form.setValue(
                            'Exchange',
                            e.target.value === 'USD' ? '1' : ''
                          )
                        }
                      }}
                    >
                      {(locked ? [String(values[k])] : choices).map((item) => (
                        <NativeSelectOption key={item} value={item}>
                          {t(item)}
                        </NativeSelectOption>
                      ))}
                    </NativeSelect>
                  )
                }
                if (k === 'Secret' || k === 'Webhook') {
                  control = (
                    <PasswordInput {...input} autoComplete='new-password' />
                  )
                }
                if (['Offline', 'Note', 'Terms', 'Home'].includes(k)) {
                  control = <Textarea {...input} />
                }
                return (
                  <label key={k} className='grid min-w-0 gap-1.5 text-sm'>
                    {label}
                    {control}
                  </label>
                )
              })}
            {!receipt && !keyForm && (
              <div className='col-span-full'>
                <Preview
                  values={inputSchema.safeParse(values).data ?? {}}
                  view={props.view}
                  edit={edit}
                />
              </div>
            )}
            {(policy || keyForm) &&
              Object.entries(form.formState.errors).map(([key, issue]) => (
                <p
                  key={key}
                  role='alert'
                  className='text-destructive col-span-full text-sm'
                >
                  {issuing && key === 'Models'
                    ? t('Available models')
                    : t(labels[key] ?? key)}{' '}
                  · {t(issue?.message || 'Invalid input')}
                </p>
              ))}
            <Button
              type='submit'
              disabled={
                mutation.isPending ||
                !!issueBlocked ||
                blocked ||
                !!values.Upload ||
                (customerForm && !a) ||
                (values.AccountMode === 'link' && !values.MatchedUser) ||
                (policy && (!catalog.data?.routes.length || catalog.isError))
              }
              className='col-span-full'
            >
              {receipt && t('Confirm top-up')}
              {edit.action.Op === 'customer' &&
                (values.AccountMode === 'link'
                  ? t('Request association')
                  : t('Create customer'))}
              {!receipt &&
                edit.action.Op !== 'customer' &&
                t('Review and confirm')}
            </Button>
          </form>
        </Dialog>
      )}
      <SecureVerificationDialog {...verification.dialogProps} />
    </>
  )
}
