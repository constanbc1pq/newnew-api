import { useState } from 'react'
/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/
import { useTranslation } from 'react-i18next'

import { SectionPageLayout } from '@/components/layout'

import { CustomerAccountDrawer } from './components/customer-account-drawer'
import { UsersDeleteDialog } from './components/users-delete-dialog'
import { UsersMutateDrawer } from './components/users-mutate-drawer'
import { UsersPrimaryButtons } from './components/users-primary-buttons'
import { UsersProvider, useUsers } from './components/users-provider'
import { UsersTable } from './components/users-table'

function UsersContent() {
  const [editing, setEditing] = useState<number>()
  function closeUser() {
    setEditing(undefined)
    setOpen(null)
  }
  const { t } = useTranslation()
  const { open, setOpen, currentRow } = useUsers()

  return (
    <>
      <SectionPageLayout fixedContent>
        <SectionPageLayout.Title>{t('Users')}</SectionPageLayout.Title>
        <SectionPageLayout.Actions>
          <UsersPrimaryButtons />
        </SectionPageLayout.Actions>
        <SectionPageLayout.Content>
          <UsersTable />
        </SectionPageLayout.Content>
      </SectionPageLayout>

      {open === 'update' &&
      currentRow?.river?.Role === 'customer' &&
      currentRow.river.CustomerID &&
      editing !== currentRow.id ? (
        <CustomerAccountDrawer
          key={currentRow.id}
          user={currentRow}
          close={closeUser}
          manage={() => setEditing(currentRow.id)}
        />
      ) : (
        <UsersMutateDrawer
          key={open ?? 'closed'}
          open={open === 'create' || open === 'update'}
          onOpenChange={(isOpen) => !isOpen && closeUser()}
          currentRow={open === 'update' ? currentRow || undefined : undefined}
        />
      )}
      <UsersDeleteDialog />
    </>
  )
}

export function Users() {
  return (
    <UsersProvider>
      <UsersContent />
    </UsersProvider>
  )
}
