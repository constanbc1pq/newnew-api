import { Navigate } from '@tanstack/react-router'
import { lazy, Suspense, type ReactNode } from 'react'

import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'

import { useRiverIdentity } from './api'

const CustomerWorkspace = lazy(() =>
  import('./index').then((m) => ({ default: m.RiverWorkspace }))
)
export function CustomerBoundary(props: {
  children: ReactNode
  section: string
}) {
  const identity = useRiverIdentity()
  if (identity.isLoading) return <LoadingState />
  if (identity.isError) {
    return <ErrorState onRetry={() => void identity.refetch()} />
  }
  if (
    (identity.data?.Invitation || identity.data?.PendingLink) &&
    props.section === 'overview'
  ) {
    return (
      <Navigate to='/dashboard/partner/$page' params={{ page: 'overview' }} />
    )
  }
  if (identity.data?.Role !== 'customer') return props.children
  return (
    <Suspense fallback={<LoadingState />}>
      <CustomerWorkspace customerView section={props.section} />
    </Suspense>
  )
}
