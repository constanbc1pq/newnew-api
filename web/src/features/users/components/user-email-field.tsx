import { useId } from 'react'
import { useTranslation } from 'react-i18next'

import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function UserEmailField({ email }: { email?: string }) {
  const { t } = useTranslation()
  const id = useId()
  return (
    <div className='grid gap-2'>
      <Label htmlFor={id}>{t('Email')}</Label>
      <Input
        id={id}
        readOnly
        autoComplete='off'
        value={email?.trim() || t('Not bound')}
        className='bg-muted/40'
      />
    </div>
  )
}
