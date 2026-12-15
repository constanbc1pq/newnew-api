import { createFileRoute } from '@tanstack/react-router'
import { RiverWorkspace } from '@/features/river-partner'

export const Route = createFileRoute(
  '/_authenticated/dashboard/partner/customers/$customerId'
)({
  component: CustomerWorkspace,
})
function CustomerWorkspace() {
  const { customerId } = Route.useParams()
  return <RiverWorkspace section='customers' customer={customerId} />
}
