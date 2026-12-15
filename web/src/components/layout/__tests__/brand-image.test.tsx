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
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen } from '@testing-library/react'
import i18n from 'i18next'
import { afterEach, describe, expect, it } from 'vitest'

import { SidebarProvider } from '@/components/ui/sidebar'
import en from '@/i18n/locales/en.json'
import zh from '@/i18n/locales/zh.json'
import { useSystemConfigStore } from '@/stores/system-config-store'

import { Footer } from '../components/footer'
import { HeaderLogo } from '../components/header-logo'
import { SystemBrand } from '../components/system-brand'

afterEach(async () => {
  useSystemConfigStore.setState(useSystemConfigStore.getInitialState())
  await i18n.changeLanguage('en')
})

it.each(['en', 'zhCN'])(
  'shows the larger footer brand and fixed slogan without legacy product copy in %s',
  async (language) => {
    i18n.addResourceBundle('en', 'translation', en.translation, true, true)
    i18n.addResourceBundle('zhCN', 'translation', zh.translation, true, true)
    await i18n.changeLanguage(language)
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(['status'], { system_name: 'RIVER', logo: '' })
    const root = createRootRoute({ component: () => <Footer /> })
    const router = createRouter({
      routeTree: root,
      history: createMemoryHistory({ initialEntries: ['/'] }),
    })
    const view = render(
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    )
    expect(await screen.findByText('Where intelligence meets')).toBeVisible()
    expect(screen.getByText('RIVER', { selector: 'span' })).toHaveClass(
      'text-xl'
    )
    expect(screen.getByRole('img', { name: 'RIVER' })).toHaveClass('size-8')
    expect(screen.queryByText(/new[ -]?api/i)).not.toBeInTheDocument()
    expect(
      screen.queryByText(/QuantumNous|project contributors|项目贡献者/i)
    ).not.toBeInTheDocument()
    view.unmount()
    client.clear()
  }
)

describe('brand image recovery', () => {
  it('shows an accessible RIVER fallback when an image cannot load', () => {
    render(
      <HeaderLogo
        src='/missing.svg'
        alt='Gateway brand'
        loading={false}
        logoLoaded
      />
    )
    fireEvent.error(screen.getByRole('img', { name: 'Gateway brand' }))
    expect(
      screen.getByRole('img', { name: 'Gateway brand' })
    ).toHaveTextContent('RIVER')
  })

  it('retries a new configured image after a previous source failed', () => {
    const view = render(
      <HeaderLogo
        src='/missing.svg'
        alt='Gateway brand'
        loading={false}
        logoLoaded
      />
    )
    fireEvent.error(screen.getByRole('img', { name: 'Gateway brand' }))
    view.rerender(
      <HeaderLogo
        src='/configured.svg'
        alt='Configured brand'
        loading={false}
        logoLoaded
      />
    )
    expect(
      screen.getByRole('img', { name: 'Configured brand' })
    ).toHaveAttribute('src', '/configured.svg')
  })
})

it.each(['inline', 'sidebar'] as const)(
  'shows the global slogan and larger brand instead of a version in the %s brand',
  async (variant) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false } },
    })
    client.setQueryData(['status'], {
      system_name: 'RIVER',
      logo: '',
      version: 'v9.9.9',
    })
    const root = createRootRoute({
      component: () => (
        <SidebarProvider>
          <SystemBrand variant={variant} />
        </SidebarProvider>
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
    expect(await screen.findByText('Where intelligence meets')).toBeVisible()
    expect(screen.getByText('RIVER')).toHaveClass('text-xl')
    expect(screen.queryByText('v9.9.9')).not.toBeInTheDocument()
    expect(screen.queryByText('Unknown version')).not.toBeInTheDocument()
    view.unmount()
    client.clear()
  }
)
