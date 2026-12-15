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
import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'

import zh from '@/i18n/locales/zh.json'

import { HeroTerminalDemo } from '../components/hero-terminal-demo'
import { CTA } from '../components/sections/cta'
import { Hero } from '../components/sections/hero'
import { Stats } from '../components/sections/stats'

afterEach(async () => {
  await i18next.changeLanguage('en')
})

describe('River public content', () => {
  it('labels a static request as an example and copies placeholders rather than usable credentials', async () => {
    const user = userEvent.setup()
    render(<HeroTerminalDemo />)
    expect(screen.getByText('Example request')).toBeVisible()
    expect(screen.getByText(/YOUR_ENABLED_MODEL/)).toHaveTextContent(
      '$RIVER_API_KEY'
    )
    await user.click(
      screen.getByRole('button', { name: 'Copy example request' })
    )
    expect(await screen.findByRole('button', { name: 'Copied' })).toBeVisible()
  })

  it('uses capabilities instead of unverified service counts', () => {
    render(<Stats />)
    expect(
      screen.getByRole('region', { name: 'Gateway capabilities' })
    ).toBeVisible()
    expect(screen.getByText('Model access')).toBeVisible()
    expect(screen.queryByText(/50\+|100\+|10\+/)).not.toBeInTheDocument()
  })

  it('updates capability labels when the user switches to Simplified Chinese', async () => {
    i18next.addResourceBundle('zhCN', 'translation', zh.translation, true, true)
    render(<Stats />)
    await act(async () => {
      await i18next.changeLanguage('zhCN')
    })
    expect(
      await screen.findByRole('region', { name: '网关能力' })
    ).toBeVisible()
    expect(screen.getByText('模型接入')).toBeVisible()
  })
})

it('keeps the primary connection actions without model-square shortcuts on the homepage', async () => {
  const root = createRootRoute({
    component: () => (
      <>
        <Hero />
        <CTA />
      </>
    ),
  })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  render(<RouterProvider router={router} />)
  const actions = await screen.findAllByRole('button', {
    name: 'Start connecting',
  })
  expect(actions).toHaveLength(2)
  expect(
    screen.getByRole('region', { name: 'Connection safety tips' })
  ).toBeVisible()
  expect(
    screen.queryByRole('link', { name: /Cherry Studio|CC Switch/ })
  ).not.toBeInTheDocument()
  for (const action of actions) {
    expect(action).toHaveAttribute('href', '/sign-up')
  }
  expect(
    screen.queryByRole('button', { name: 'Explore models' })
  ).not.toBeInTheDocument()
})

it.each(['en', 'zhCN'])(
  'labels the authenticated homepage entry as Console and preserves its destination in %s',
  async (language) => {
    i18next.addResourceBundle('zhCN', 'translation', zh.translation, true, true)
    await i18next.changeLanguage(language)
    const root = createRootRoute({ component: () => <Hero isAuthenticated /> })
    const router = createRouter({
      routeTree: root,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
    render(<RouterProvider router={router} />)
    expect(
      await screen.findByRole('button', {
        name: language === 'zhCN' ? '控制台' : 'Console',
      })
    ).toHaveAttribute('href', '/dashboard')
    expect(
      screen.queryByRole('button', { name: /Dashboard|仪表/ })
    ).not.toBeInTheDocument()
  }
)
