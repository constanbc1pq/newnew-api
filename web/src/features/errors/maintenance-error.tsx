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
import { useNavigate } from '@tanstack/react-router'
import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { StatusPage } from './status-page'

export function MaintenanceError() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  return (
    <StatusPage
      code={503}
      title={t('Website is under maintenance!')}
      description={`${t('The site is not available at the moment.')} ${t("We'll be back online shortly.")}`}
      action={
        <div className='flex flex-wrap justify-center gap-3'>
          <Button variant='outline' onClick={() => window.location.reload()}>
            {t('Retry')}
          </Button>
          <Button onClick={() => navigate({ to: '/' })}>
            {t('Back to Home')}
          </Button>
        </div>
      }
    />
  )
}
