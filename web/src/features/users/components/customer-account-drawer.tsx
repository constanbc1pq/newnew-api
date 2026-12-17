import { useTranslation } from 'react-i18next'

import {
  sideDrawerContentClassName,
  sideDrawerHeaderClassName,
} from '@/components/drawer-layout'
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from '@/components/ui/sheet'
import { ActivationPanel } from '@/features/river-partner/ActivationPanel'

import type { User } from '../types'
import { UserEmailField } from './user-email-field'

export function CustomerAccountDrawer({
  user,
  close,
  manage,
}: {
  user: User
  close: () => void
  manage: () => void
}) {
  const { t } = useTranslation()
  const m = user.river
  if (!m?.CustomerID) return null
  return (
    <Sheet
      open
      onOpenChange={(value) => {
        if (!value) close()
      }}
    >
      <SheetContent className={sideDrawerContentClassName('sm:max-w-[600px]')}>
        <SheetHeader className={sideDrawerHeaderClassName()}>
          <SheetTitle>
            {t('End customer')} · {m.CustomerName}
          </SheetTitle>
          <SheetDescription>
            {m.Name} · {t('User ID')} {user.id}
          </SheetDescription>
        </SheetHeader>
        <div className='min-h-0 flex-1 space-y-4 overflow-y-auto p-5'>
          <UserEmailField email={user.email} />
          <ActivationPanel
            user={user.id}
            agency={m.Agency}
            customer={m.CustomerID}
            manage={manage}
          />
        </div>
      </SheetContent>
    </Sheet>
  )
}
