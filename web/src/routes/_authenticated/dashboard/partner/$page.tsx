import { createFileRoute } from '@tanstack/react-router'
import { z } from 'zod'
import { RiverWorkspace } from '@/features/river-partner'

export const Route = createFileRoute('/_authenticated/dashboard/partner/$page')(
  {
    validateSearch: z.object({
      user: z.number().int().positive().optional(),
      agency: z.number().int().positive().optional(),
    }),
    component: Workspace,
  }
)

function Workspace() {
  const { page } = Route.useParams()
  const { user, agency } = Route.useSearch()
  return (
    <RiverWorkspace
      platform={false}
      section={page}
      user={user}
      initialAgency={agency}
    />
  )
}
