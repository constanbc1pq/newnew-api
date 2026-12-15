import { useTranslation } from 'react-i18next'

import { MultiSelect } from '@/components/multi-select'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select'

import { modelList, overrides, type Fields } from './lib/actions'
import { money } from './lib/balances'
import type { Catalog } from './types'

export function RouteFields(props: {
  values: Fields
  set: (key: string, value: string) => void
  catalog: Catalog
}) {
  const { t } = useTranslation()
  const { values: v, catalog, set } = props
  const routes = catalog.routes
  const options = routes.find((r) => r.Group === v.Group)?.Models ?? []
  const models = modelList(v.Models)
  const rates = overrides(v.Rates)
  function updateRates(names: string[]) {
    set(
      'Rates',
      names
        .filter((name) => rates.has(name))
        .map((name) => `${name}=${rates.get(name)}`)
        .join(',')
    )
  }
  function select(names: string[]) {
    set('Models', names.join(','))
    updateRates(names)
  }
  const missing = models.filter((m) => !options.includes(m))
  const hasTiered = models.some((m) => catalog.tiered.includes(m))
  return (
    <>
      <div className='grid gap-4 sm:grid-cols-2'>
        <label className='grid gap-1.5'>
          {t('Channel group')}
          <NativeSelect
            className='w-full'
            value={v.Group}
            onChange={(e) => {
              set('Group', e.target.value)
              select([])
            }}
          >
            <NativeSelectOption value=''>
              {t('Select a group')}
            </NativeSelectOption>
            {routes.map((r) => (
              <NativeSelectOption value={r.Group} key={r.Group}>
                {r.Group} · {r.Models.length}
              </NativeSelectOption>
            ))}
          </NativeSelect>
        </label>
        <label className='grid gap-1.5'>
          {t('Price multiplier')}
          <Input
            type='number'
            min='0.0001'
            max='100'
            step='0.0001'
            required
            value={v.Rate}
            onChange={(e) => set('Rate', e.target.value)}
          />
        </label>
      </div>
      {!routes.length && (
        <p role='alert' className='text-destructive'>
          {t('No enabled channels with a configured channel group.')}
        </p>
      )}
      <div className='grid min-w-0 gap-1.5'>
        <div className='flex flex-wrap items-center justify-between gap-2'>
          <label htmlFor='agency-models'>{t('Available models')}</label>
          <div className='flex gap-2'>
            <Button
              type='button'
              variant='ghost'
              size='sm'
              disabled={!options.length || options.length > 256}
              onClick={() => select(options)}
            >
              {t('Select all')}
            </Button>
            <Button
              type='button'
              size='sm'
              variant='ghost'
              disabled={!models.length}
              onClick={() => select([])}
            >
              {t('Clear')}
            </Button>
          </div>
        </div>
        <MultiSelect
          id='agency-models'
          disabled={!options.length}
          allowCreate={false}
          options={options.map((name) => ({ label: name, value: name }))}
          selected={models}
          onChange={select}
          maxVisibleChips={4}
          placeholder={t('Select models')}
        />
        {missing.length > 0 && (
          <p role='alert' className='text-destructive break-all'>
            {t('Unavailable models')} · {missing.join(', ')}
          </p>
        )}
      </div>
      {!!models.length && (
        <div className='grid gap-2 rounded-lg border p-3'>
          <p className='font-medium'>{t('Model multipliers')}</p>
          <p className='text-muted-foreground text-xs'>
            {t(
              'Leave blank to inherit the plan rate. Estimates use a $1 gateway charge.'
            )}
          </p>
          {hasTiered && (
            <p className='text-muted-foreground text-xs'>
              {t('Tiered model charges vary with usage.')}
            </p>
          )}
          <div className='grid max-h-56 gap-2 overflow-y-auto p-1'>
            {models.map((name) => {
              const rate = Number(rates.get(name) ?? v.Rate)
              return (
                <div
                  key={name}
                  className='grid grid-cols-[minmax(0,1fr)_6rem] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_7rem_8rem]'
                >
                  <span className='min-w-0 break-all'>{name}</span>
                  <Input
                    aria-label={`${name} · ${t('Price multiplier')}`}
                    type='number'
                    min='0.0001'
                    max='100'
                    step='0.0001'
                    placeholder={v.Rate}
                    value={rates.get(name) ?? ''}
                    onChange={(e) => {
                      if (e.target.value) rates.set(name, e.target.value)
                      else rates.delete(name)
                      updateRates(models)
                    }}
                  />
                  <span className='text-muted-foreground col-span-2 text-xs tabular-nums sm:col-span-1 sm:text-right'>
                    {rate > 0 && rate <= 100
                      ? money(Math.round(rate * 1e6))
                      : '—'}
                  </span>
                </div>
              )
            })}
          </div>
        </div>
      )}
    </>
  )
}
