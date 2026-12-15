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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import i18next from 'i18next'
import { afterEach, beforeEach, expect, it } from 'vitest'

import { ThemeProvider } from '@/context/theme-provider'
import zh from '@/i18n/locales/zh.json'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { PublicHeader } from '../components/public-header'
import { PublicLayout } from '../components/public-layout'

beforeEach(() => {
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
  useSystemConfigStore.getState().setLoading(false)
})

it('keeps closed mobile links out of the dialog tree and restores the opener after Escape', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], { system_name: 'RIVER', logo: '' })
  client.setQueryData(['notice'], { success: true, data: '' })
  const root = createRootRoute({ component: () => <PublicHeader /> })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const view = render(
    <QueryClientProvider client={client}>
      <ThemeProvider>
        <RouterProvider router={router} />
      </ThemeProvider>
    </QueryClientProvider>
  )
  const opener = await screen.findByRole('button', {
    name: 'Toggle navigation menu',
  })
  expect(opener).toHaveAttribute('aria-expanded', 'false')
  expect(
    screen.queryByRole('dialog', { name: 'RIVER' })
  ).not.toBeInTheDocument()
  await user.click(opener)
  const dialog = await screen.findByRole('dialog', { name: 'RIVER' })
  expect(
    within(dialog).getByRole('navigation', { name: 'Toggle navigation menu' })
  ).toBeVisible()
  await user.keyboard('{Escape}')
  await waitFor(() =>
    expect(
      screen.queryByRole('dialog', { name: 'RIVER' })
    ).not.toBeInTheDocument()
  )
  expect(opener).toHaveAttribute('aria-expanded', 'false')
  expect(opener).toHaveFocus()
  view.unmount()
  client.clear()
})

it('reserves the fixed header height above public page content', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], { system_name: 'RIVER', logo: '' })
  client.setQueryData(['notice'], { success: true, data: '' })
  const root = createRootRoute({
    component: () => (
      <PublicLayout>
        <p>Public document</p>
      </PublicLayout>
    ),
  })
  const router = createRouter({
    routeTree: root,
    history: createMemoryHistory({ initialEntries: ['/'] }),
  })
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  const main = await screen.findByRole('main')
  expect(main.parentElement).toHaveClass('pt-[var(--app-header-height)]')
  view.unmount()
  client.clear()
})

afterEach(async () => {
  await i18next.changeLanguage('en')
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState(), true)
})

it.each(['en', 'zhCN'])(
  'hides the four secondary homepage entries in desktop and mobile navigation for %s',
  async (language) => {
    i18next.addResourceBundle('zhCN', 'translation', zh.translation, true, true)
    await i18next.changeLanguage(language)
    const user = userEvent.setup()
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(['status'], {
      system_name: 'RIVER',
      logo: '',
      docs_link: 'https://docs.example.test',
    })
    client.setQueryData(['notice'], { success: true, data: '' })
    const root = createRootRoute({ component: () => <PublicHeader /> })
    const router = createRouter({
      routeTree: root,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
    const view = render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )
    await screen.findByRole('link', { name: i18next.t('Home') })
    expect(screen.getByText('Where intelligence meets')).toBeVisible()
    expect(screen.getByText('RIVER')).toHaveClass('text-xl')
    for (const key of ['Model Square', 'Rankings', 'Docs', 'About']) {
      expect(
        screen.queryByRole('link', { name: i18next.t(key) })
      ).not.toBeInTheDocument()
    }
    expect(
      screen.getByRole('link', { name: i18next.t('Console') })
    ).toHaveAttribute('href', '/dashboard')
    await user.click(
      screen.getByRole('button', { name: i18next.t('Toggle navigation menu') })
    )
    const menu = await screen.findByRole('dialog', { name: 'RIVER' })
    for (const key of ['Model Square', 'Rankings', 'Docs', 'About']) {
      expect(
        within(menu).queryByRole('link', { name: i18next.t(key) })
      ).not.toBeInTheDocument()
    }
    view.unmount()
    client.clear()
  }
)

it('preserves secondary navigation on other public routes', async () => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(['status'], {
    system_name: 'RIVER',
    logo: '',
    docs_link: 'https://docs.example.test',
  })
  client.setQueryData(['notice'], { success: true, data: '' })
  const root = createRootRoute({ component: () => <PublicHeader /> })
  const about = createRoute({
    getParentRoute: () => root,
    path: '/about',
    component: () => null,
  })
  const router = createRouter({
    routeTree: root.addChildren([about]),
    history: createMemoryHistory({ initialEntries: ['/about'] }),
  })
  const view = render(
    <QueryClientProvider client={client}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  expect(await screen.findByRole('link', { name: 'Docs' })).toHaveAttribute(
    'href',
    'https://docs.example.test'
  )
  for (const name of ['Model Square', 'Rankings', 'About']) {
    expect(screen.getByRole('link', { name })).toBeInTheDocument()
  }
  view.unmount()
  client.clear()
})
