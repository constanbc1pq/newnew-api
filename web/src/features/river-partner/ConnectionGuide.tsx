import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import { CopyButton } from '@/components/copy-button'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

import { gatewayURL } from './lib/issue'
import type { View } from './types'

type Props = { view: View; models?: string[] | null; embedded?: boolean }
export function ConnectionGuide(props: Props) {
  const { t } = useTranslation()
  const [choice, choose] = useState('')
  const [client, select] = useState('')
  const models = props.models ?? []
  const model = models.includes(choice) ? choice : models[0]
  const paths = props.view.endpoints?.[model] ?? []
  const v1 = gatewayURL(props.view.gateway)
  const origin = v1.slice(0, -3)
  const chat = paths.includes('/v1/chat/completions')
  const responses = paths.includes('/v1/responses')
  const messages = paths.includes('/v1/messages')
  const clients = ['General API']
  if (chat || responses) clients.push('OpenAI SDK', 'CC Switch')
  if (chat) clients.push('Cherry Studio')
  if (responses) clients.push('Codex')
  if (messages) clients.push('Claude Code')
  if (chat || responses || messages) clients.push('cURL')
  const selected = clients.includes(client) ? client : clients[0]
  const provider = JSON.stringify(v1)
  const name = JSON.stringify(model)
  const safeShell = (s: string) => `'${s.replaceAll("'", "'\\''")}'`
  let example = ''
  if (selected === 'Codex') {
    example = [
      `model = ${name}`,
      'model_provider = "river"',
      '[model_providers.river]',
      'name = "RIVER"',
      `base_url = ${provider}`,
      'wire_api = "responses"',
      'env_key = "RIVER_API_KEY"',
    ].join('\n')
  }
  if (selected === 'OpenAI SDK') {
    example = [
      'import os',
      'from openai import OpenAI',
      `client = OpenAI(base_url=${provider}, api_key=os.environ["RIVER_API_KEY"])`,
      responses
        ? `client.responses.create(model=${name}, input="Hello")`
        : `client.chat.completions.create(model=${name}, messages=[{"role":"user","content":"Hello"}])`,
    ].join('\n')
  }
  if (selected === 'Claude Code') {
    example = [
      `export ANTHROPIC_BASE_URL=${safeShell(origin)}`,
      'export ANTHROPIC_AUTH_TOKEN="$RIVER_API_KEY"',
      `export ANTHROPIC_MODEL=${safeShell(model)}`,
    ].join('\n')
  }
  if (selected === 'Cherry Studio' || selected === 'CC Switch') {
    example = [
      'OpenAI',
      v1,
      model,
      responses && selected === 'CC Switch' ? 'responses' : 'chat/completions',
    ].join('\n')
  }
  if (selected === 'cURL') {
    let path = '/v1/chat/completions'
    const body: Record<string, unknown> = { model }
    if (responses) {
      path = '/v1/responses'
      body.input = 'Hello'
    } else {
      body.messages = [{ role: 'user', content: 'Hello' }]
      if (messages && !chat) {
        path = '/v1/messages'
        body.max_tokens = 32
      }
    }
    example = [
      'curl',
      safeShell(origin + path),
      '-H "Authorization: Bearer $RIVER_API_KEY"',
      "-H 'Content-Type: application/json'",
      '-d',
      safeShell(JSON.stringify(body)),
    ].join(' ')
  }
  return (
    <section className='min-w-0 space-y-3 text-sm'>
      {!props.embedded && (
        <>
          <h3 className='font-medium'>{t('Connection guide')}</h3>
          <div className='flex items-center gap-2'>
            <code className='break-all'>{v1}</code>
            <CopyButton value={v1} aria-label={t('Copy base URL')} />
          </div>
        </>
      )}
      {!model ? (
        <p>{t('No available models')}</p>
      ) : (
        <>
          <div className='flex flex-wrap gap-2'>
            <NativeSelect
              className='max-w-full'
              aria-label={t('Available models')}
              value={model}
              onChange={(e) => {
                choose(e.target.value)
                select('')
              }}
            >
              {models.map((m) => (
                <NativeSelectOption key={m} value={m}>
                  {m}
                </NativeSelectOption>
              ))}
            </NativeSelect>
            <NativeSelect
              className='max-w-full'
              aria-label={t('Client')}
              value={selected}
              onChange={(e) => select(e.target.value)}
            >
              {clients.map((m) => (
                <NativeSelectOption key={m} value={m}>
                  {t(m)}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </div>
          <p className='break-words'>
            {t('Supported endpoints')} ·{' '}
            {paths.join(', ') || t('No supported endpoints')}
          </p>
          {example && (
            <>
              <p>
                {t(
                  'Use your key locally as RIVER_API_KEY. Examples omit the key.'
                )}
              </p>
              <pre className='bg-muted overflow-auto rounded-lg p-3'>
                {example}
              </pre>
              <CopyButton size='sm' variant='outline' value={example}>
                {t('Copy example')}
              </CopyButton>
            </>
          )}
        </>
      )}
    </section>
  )
}
