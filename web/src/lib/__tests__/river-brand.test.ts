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
import { describe, expect, it } from 'vitest'

import { resolveRiverName, resolveRiverLogo, RIVER_BRAND } from '../river-brand'

describe('River presentation configuration', () => {
  it('uses the product brand for absent and historical upstream defaults', () => {
    expect(resolveRiverName()).toBe('RIVER')
    expect(resolveRiverName('New API')).toBe('RIVER')
    expect(resolveRiverLogo()).toBe(RIVER_BRAND.mark)
    expect(resolveRiverLogo('/logo.png')).toBe(RIVER_BRAND.mark)
  })

  it('preserves operator names and configured image URLs', () => {
    expect(resolveRiverName('Team Gateway')).toBe('Team Gateway')
    expect(resolveRiverLogo('https://assets.example.com/team.svg')).toBe(
      'https://assets.example.com/team.svg'
    )
  })
})
