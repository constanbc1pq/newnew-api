import { useQuery } from '@tanstack/react-query'

import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import { useAuthStore } from '@/stores/auth-store'

import type { Actor, View } from './types'

export async function sendRiver<T>(
  payload: string,
  proof?: string,
  signal?: AbortSignal
) {
  const { data } = await api.post<{
    success: boolean
    data: T
    message: string
  }>('/api/river/console', payload, {
    headers: {
      'X-River-Console': '1',
      'Content-Type': 'application/json',
      'X-Security-Proof': proof,
    },
    signal,
    singleUseAuthorization: Boolean(proof),
  })
  return requireServerSuccess(data).data
}
export async function fingerprint(payload: string) {
  const bytes = await crypto.subtle.digest(
    'SHA-256',
    new TextEncoder().encode(payload)
  )
  return Array.from(new Uint8Array(bytes), (value) =>
    value.toString(16).padStart(2, '0')
  ).join('')
}
export function useRiverIdentity() {
  const uid = useAuthStore((s) => s.auth.user?.id)
  return useQuery({
    queryKey: ['river', uid, 'identity'],
    enabled: !!uid,
    staleTime: 0,
    refetchInterval: 30000,
    retry: false,
    queryFn: async () =>
      (
        await sendRiver<{ actor: Actor }>(
          JSON.stringify({ Action: { Op: 'identity' } })
        )
      ).actor,
  })
}
export function useRiverView(agency: number, offset: number) {
  const uid = useAuthStore((s) => s.auth.user?.id)
  return useQuery({
    queryKey: ['river', uid, 'view', agency, offset],
    enabled: !!uid,
    staleTime: 0,
    gcTime: 0,
    retry: false,
    queryFn: () =>
      sendRiver<View>(
        JSON.stringify({
          Agency: agency,
          Action: { Op: 'view', Offset: offset },
        })
      ),
  })
}
