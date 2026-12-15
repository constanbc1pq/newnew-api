import { Navigate } from '@tanstack/react-router'
import { lazy, Suspense, type ReactNode } from 'react'
import { LoadingState } from '@/components/loading-state'
import { ErrorState } from '@/components/error-state'
import { useRiverIdentity } from './api'

const Factory = lazy(() =>
  import('./index').then((m) => ({ default: m.RiverWorkspace }))
)
export function FactoryBoundary(props: {
  children: ReactNode
  section: string
}) {
  const identity = useRiverIdentity()
  if (identity.isLoading) return <LoadingState />
  if (identity.isError)
    return <ErrorState onRetry={() => void identity.refetch()} />
  if (identity.data?.Invitation && props.section === 'overview')
    return (
      <Navigate to='/dashboard/partner/$page' params={{ page: 'overview' }} />
    )
  if (identity.data?.Role !== 'customer') return props.children
  return (
    <Suspense fallback={<LoadingState />}>
      <Factory factory section={props.section} />
    </Suspense>
  )
}
