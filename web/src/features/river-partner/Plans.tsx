import { useTranslation } from 'react-i18next'

import { Button } from '@/components/ui/button'

import { Grid } from './Grid'
import { templateDefaults } from './lib/actions'
import type { Edit, PolicyTemplate } from './types'

export function Plans(props: {
  plans: PolicyTemplate[]
  edit: (edit: Edit) => void
}) {
  const { t } = useTranslation()
  return (
    <>
      <div className='flex flex-wrap items-center justify-between gap-3'>
        <p className='text-muted-foreground text-sm'>
          {t('Changes to plans do not affect existing resellers.')}
        </p>
        <Button
          onClick={() =>
            props.edit({ title: 'Create plan', action: { Op: 'saveTemplate' } })
          }
        >
          {t('Create plan')}
        </Button>
      </div>
      <Grid
        title='Reseller plans'
        columns={[
          'Wholesale plan',
          'Channel group',
          'Available models',
          'Price multiplier',
          'Concurrency',
        ]}
        rows={props.plans.map((plan) => {
          const ref = { TemplateID: plan.TemplateID, Revision: plan.Revision }
          return {
            id: plan.TemplateID,
            cells: [
              plan.Plan,
              plan.Group,
              plan.Models?.join(', ') ?? '',
              `${plan.Rate / 10000}×`,
              plan.MaxConcurrent,
            ],
            actions: (
              <>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() =>
                    props.edit({
                      title: 'Edit plan',
                      action: { Op: 'saveTemplate', ...ref },
                      defaults: templateDefaults(plan),
                    })
                  }
                >
                  {t('Edit')}
                </Button>
                <Button
                  variant='outline'
                  size='sm'
                  onClick={() =>
                    props.edit({
                      title: 'Archive plan',
                      action: {
                        Op: 'archiveTemplate',
                        ...ref,
                        Plan: plan.Plan,
                      },
                    })
                  }
                >
                  {t('Archive plan')}
                </Button>
              </>
            ),
          }
        })}
      />
    </>
  )
}
