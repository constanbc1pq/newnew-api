import {
  Check,
  ChevronDown,
  CircleCheck,
  Copy,
  Eye,
  EyeOff,
  ShieldAlert,
} from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ConfirmDialog } from '@/components/confirm-dialog'
import { CopyButton } from '@/components/copy-button'
import { Dialog } from '@/components/dialog'
import { Alert, AlertTitle, AlertDescription } from '@/components/ui/alert'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  Collapsible,
  CollapsibleTrigger,
  CollapsibleContent,
} from '@/components/ui/collapsible'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'
import { useCopyToClipboard } from '@/hooks/use-copy-to-clipboard'
import { formatNumber } from '@/lib/format'

import { ConnectionGuide } from './ConnectionGuide'
import { gatewayURL } from './lib/issue'
import type { View } from './types'

type Props = {
  view: View
  customer?: string
  names: string[]
  keys: string[]
  models: string[]
  rotated: boolean
  close: () => void
}

export function KeyDelivery(props: Props) {
  const { t } = useTranslation()
  const [index, select] = useState(0)
  const [visible, reveal] = useState(false)
  const [confirm, setConfirm] = useState(false)
  const [copied, mark] = useState<Set<number>>(() => new Set())
  const [failed, fail] = useState<number>()
  const [busy, setBusy] = useState(false)
  const { copyToClipboard, copiedText } = useCopyToClipboard({ notify: false })
  const secret = props.keys[index]
  const batch = props.keys.length > 1
  const base = props.view.gateway ? gatewayURL(props.view.gateway) : ''
  const details = [base, secret, props.models.join(', ')].join('\n')
  async function copy(value: string) {
    setBusy(true)
    try {
      if (await copyToClipboard(value)) {
        mark((previous) => new Set(previous).add(index))
        fail(undefined)
      } else fail(index)
    } finally {
      setBusy(false)
    }
  }
  let title = t('API Key created successfully')
  if (props.rotated) {
    title = t('API key rotated')
  } else if (batch) {
    title = t('Successfully created {{count}} API Key(s)', {
      count: props.keys.length,
    })
  }
  const warning = t(
    'Full keys cannot be viewed after closing. Store them securely and never share screenshots.'
  )
  return (
    <Dialog
      open
      onOpenChange={(open) => {
        if (!open) {
          reveal(false)
          setConfirm(true)
        }
      }}
      title={
        <span className='flex items-center gap-2 text-lg'>
          <CircleCheck aria-hidden className='text-success size-5 shrink-0' />
          {title}
        </span>
      }
      description={
        props.customer && (
          <span className='wrap-anywhere'>
            {t('Customer')} · {props.customer}
          </span>
        )
      }
      headerClassName='gap-1 pr-6'
      bodyClassName='space-y-4'
      footerClassName='border-t sm:pt-4'
      footer={
        <>
          {base && (
            <Button
              variant='outline'
              disabled={busy}
              className='h-auto min-h-9 whitespace-normal'
              onClick={() => void copy(details)}
            >
              {copiedText === details ? (
                <Check aria-hidden />
              ) : (
                <Copy aria-hidden />
              )}
              {t('Copy connection details (includes API key)')}
            </Button>
          )}
          <Button
            className='h-auto min-h-9 whitespace-normal'
            disabled={busy}
            onClick={() => {
              if (batch && copied.size < props.keys.length) {
                reveal(false)
                setConfirm(true)
              } else props.close()
            }}
          >
            {t('I have saved my keys')}
          </Button>
        </>
      }
    >
      <Alert className='border-warning/40 bg-warning/10 gap-y-1 p-3'>
        <ShieldAlert className='text-warning' aria-hidden />
        <AlertTitle className='font-semibold'>
          {t('Save your API key now')}
        </AlertTitle>
        <AlertDescription className='text-foreground/85 leading-relaxed'>
          {warning}
        </AlertDescription>
      </Alert>
      <div className='space-y-3 rounded-xl border p-3 sm:p-4'>
        <div className='flex min-w-0 flex-wrap items-center justify-between gap-2'>
          {batch ? (
            <NativeSelect
              className='max-w-full'
              aria-label={t('API Key Name')}
              value={index}
              disabled={busy}
              onChange={(e) => {
                select(Number(e.target.value))
                reveal(false)
                fail(undefined)
              }}
            >
              {props.keys.map((entry, i) => (
                <NativeSelectOption
                  key={`${props.names[i]}-${entry.slice(-6)}`}
                  value={i}
                >
                  {formatNumber(i + 1)} · {props.names[i] || t('API Key')}
                  {copied.has(i) ? ` · ${t('Copied')}` : ''}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          ) : (
            <span className='font-semibold wrap-anywhere'>
              {props.names[0] || t('API Key')}
            </span>
          )}
          {batch && (
            <span
              role='status'
              className='text-muted-foreground text-xs tabular-nums'
            >
              {t('Copied')} {formatNumber(copied.size)} /{' '}
              {formatNumber(props.keys.length)}
            </span>
          )}
        </div>
        <div className='flex min-w-0 flex-col gap-2 sm:flex-row sm:items-center'>
          <div className='bg-muted/60 flex min-w-0 flex-1 items-center gap-2 rounded-lg border py-1 ps-3 pe-1'>
            <code className='min-w-0 flex-1 font-mono text-sm leading-relaxed break-all select-all'>
              {visible ? secret : `••••••••••••${secret.slice(-6)}`}
            </code>
            <Button
              size='icon'
              variant='ghost'
              className='shrink-0'
              aria-label={visible ? t('Hide API key') : t('Reveal API key')}
              onClick={() => reveal(!visible)}
            >
              {visible ? <EyeOff aria-hidden /> : <Eye aria-hidden />}
            </Button>
          </div>
          <Button disabled={busy} onClick={() => void copy(secret)}>
            {copiedText === secret ? (
              <Check aria-hidden />
            ) : (
              <Copy aria-hidden />
            )}
            {copiedText === secret ? t('Copied') : t('Copy API key')}
          </Button>
        </div>
        {failed === index && (
          <p className='text-destructive text-sm' role='alert'>
            {t('Copy failed. Reveal the key and copy it manually.')}
          </p>
        )}
      </div>
      <div className='grid min-w-0 gap-3 text-sm'>
        {base && (
          <div className='grid min-w-0 gap-1 sm:grid-cols-[7rem_minmax(0,1fr)] sm:items-center'>
            <span className='text-muted-foreground'>{t('Base URL')}</span>
            <div className='flex min-w-0 items-center gap-2'>
              <code className='min-w-0 break-all select-all'>{base}</code>
              <CopyButton
                className='size-7'
                aria-label={t('Copy base URL')}
                value={base}
              />
            </div>
          </div>
        )}
        <div className='grid min-w-0 gap-1.5 sm:grid-cols-[7rem_minmax(0,1fr)]'>
          <span className='text-muted-foreground'>{t('Available models')}</span>
          <div className='flex max-h-24 min-w-0 flex-wrap gap-1.5 overflow-y-auto'>
            {props.models.length
              ? props.models.map((model) => (
                  <Badge
                    key={model}
                    variant='secondary'
                    className='h-auto max-w-full font-mono wrap-anywhere whitespace-normal'
                  >
                    {model}
                  </Badge>
                ))
              : t('No available models')}
          </div>
        </div>
      </div>
      {base && props.models.length > 0 && (
        <Collapsible className='border-t pt-2'>
          <CollapsibleTrigger
            render={
              <Button
                variant='ghost'
                className='group w-full justify-between px-1'
              />
            }
          >
            {t('Connection guide')}
            <ChevronDown
              aria-hidden
              className='transition-transform group-aria-expanded:rotate-180'
            />
          </CollapsibleTrigger>
          <CollapsibleContent className='pt-2'>
            <ConnectionGuide embedded view={props.view} models={props.models} />
          </CollapsibleContent>
        </Collapsible>
      )}
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('Have you saved all your keys?')}
        desc={warning}
        confirmText={t('Close anyway')}
        destructive
        handleConfirm={props.close}
      />
    </Dialog>
  )
}
