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
import { render, screen } from '@testing-library/react'
import { Activity } from 'lucide-react'
import { describe, expect, it } from 'vitest'

import { StatCard } from '../stat-card'

describe('dashboard metric presentation', () => {
  it('preserves the supplied amount precision and associated detail units', () => {
    render(
      <StatCard
        title='Usage'
        value='0.004200 USD'
        description='Current period'
        icon={Activity}
        details={[{ label: 'Requests', value: '1,024' }]}
      />
    )
    expect(screen.getByText('0.004200 USD')).toBeVisible()
    expect(screen.getByText('1,024')).toBeVisible()
    expect(screen.getByText('Requests')).toBeVisible()
  })
  it('does not expose a stale value when loading or when the query fails', () => {
    const view = render(
      <StatCard
        title='Usage'
        value='123.45'
        description='Current period'
        icon={Activity}
        loading
      />
    )
    expect(screen.queryByText('123.45')).not.toBeInTheDocument()
    view.rerender(
      <StatCard
        title='Usage'
        value='123.45'
        description='Current period'
        icon={Activity}
        error
      />
    )
    expect(screen.queryByText('123.45')).not.toBeInTheDocument()
    expect(screen.getByText('--')).toBeVisible()
  })
})
