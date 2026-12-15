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
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'

import { ForbiddenError } from '../forbidden'
import { InternalServerError } from '../general-error'
import { MaintenanceError } from '../maintenance-error'
import { NotFoundError } from '../not-found-error'
import { UnauthorisedError } from '../unauthorized-error'

describe('branded HTTP status pages', () => {
  it.each([
    [401, UnauthorisedError],
    [403, ForbiddenError],
    [404, NotFoundError],
    [500, InternalServerError],
    [503, MaintenanceError],
  ] as const)(
    'shows status %i with a brand, language control and home recovery',
    async (code, component) => {
      const root = createRootRoute({ component })
      const router = createRouter({
        routeTree: root,
        history: createMemoryHistory({ initialEntries: ['/'] }),
      })
      render(<RouterProvider router={router} />)
      expect(
        await screen.findByRole('heading', { level: 1 })
      ).toHaveTextContent(String(code))
      expect(screen.getByRole('link', { name: /RIVER/ })).toHaveAttribute(
        'href',
        '/'
      )
      expect(
        screen.getByRole('button', { name: 'Change language' })
      ).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Back to Home' })).toBeEnabled()
    }
  )
})
