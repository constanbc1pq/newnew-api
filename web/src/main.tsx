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
import { QueryClientProvider } from '@tanstack/react-query'
import { RouterProvider, createRouter } from '@tanstack/react-router'
import { StrictMode } from 'react'
import ReactDOM from 'react-dom/client'

import { installBuildMetadata } from '@/lib/build-metadata'
import { applyFaviconToDom } from '@/lib/dom-utils'
import '@/lib/dayjs'
import { initializeFrontendCache } from '@/lib/frontend-cache'
import { createAppQueryClient } from '@/lib/query-client'
import {
  resolveRiverName,
  getRiverPageTitleKey,
  RIVER_BRAND,
} from '@/lib/river-brand'
import { readCachedStatus, statusQueryOptions } from '@/lib/status-query'

import { DirectionProvider } from './context/direction-provider'
import { FontProvider } from './context/font-provider'
import { ThemeProvider } from './context/theme-provider'
import i18n from './i18n/config'
// Generated Routes
import { routeTree } from './routeTree.gen'

// Styles
import './styles/index.css'

// Ensure VChart theme is initialized before any chart mounts (prevents white default theme flash)
// VChart theme is driven by our ThemeProvider (html.light/html.dark) via per-chart `theme` prop.
initializeFrontendCache()
installBuildMetadata()

const queryClient = createAppQueryClient(() => {
  void router.navigate({ to: '/500' })
})

// Create a new router instance
const router = createRouter({
  routeTree,
  context: { queryClient },
  defaultPreload: 'intent',
  defaultPreloadStaleTime: 0,
})

// Register the router instance for type safety
declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router
  }
}

// Render the app
const rootElement = document.querySelector<HTMLElement>('#root')
if (!rootElement) {
  throw new Error('Root element not found')
}
// Set document.title and favicon from cached status, then refresh from network
;(function initSystemBranding() {
  try {
    if (typeof window === 'undefined' || typeof document === 'undefined') return
    let activeName: string = RIVER_BRAND.name
    const apply = (name: string) => {
      activeName = resolveRiverName(name)
      const displayName =
        activeName === RIVER_BRAND.name && i18n.resolvedLanguage === 'zhCN'
          ? RIVER_BRAND.nameZh
          : activeName
      const pageKey = getRiverPageTitleKey(router.state.location.pathname)
      const title = pageKey
        ? `${i18n.t(pageKey)} · ${displayName}`
        : displayName
      document.title = title
      const metaTitle = document.querySelector(
        'meta[name="title"]'
      ) as HTMLMetaElement | null
      if (metaTitle) metaTitle.setAttribute('content', title)
      document
        .querySelector('meta[property="og:title"]')
        ?.setAttribute('content', title)
      document
        .querySelector('meta[name="description"]')
        ?.setAttribute(
          'content',
          i18n.t(
            'Manage API keys, explore model pricing and inspect usage through one clear interface.'
          )
        )
      document
        .querySelector('meta[property="og:description"]')
        ?.setAttribute('content', i18n.t('Where intelligence meets.'))
      const shareImage =
        i18n.resolvedLanguage === 'zhCN'
          ? RIVER_BRAND.shareZh
          : RIVER_BRAND.share
      document
        .querySelector('meta[property="og:image"]')
        ?.setAttribute(
          'content',
          new URL(shareImage, window.location.origin).href
        )
    }
    // Cache-first
    const cached = readCachedStatus()
    apply(activeName)
    if (cached?.system_name) apply(cached.system_name as string)
    applyFaviconToDom(RIVER_BRAND.favicon)
    i18n.on('languageChanged', () => apply(activeName))
    router.subscribe('onResolved', () => apply(activeName))

    // Background refresh through the shared cache. This primes ['status']
    // before React mounts, so the root guard and every status consumer reuse
    // this one request instead of firing their own. `fetchStatus` owns the
    // localStorage write and the system-config store sync.
    queryClient
      .ensureQueryData(statusQueryOptions)
      .then((s) => {
        if (s?.system_name) apply(s.system_name as string)
        applyFaviconToDom(RIVER_BRAND.favicon)
      })
      .catch(() => {
        /* empty */
      })
  } catch {
    /* empty */
  }
})()
if (!rootElement.innerHTML) {
  const root = ReactDOM.createRoot(rootElement)
  root.render(
    <StrictMode>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <FontProvider>
            <DirectionProvider>
              <RouterProvider router={router} />
            </DirectionProvider>
          </FontProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </StrictMode>
  )
}
