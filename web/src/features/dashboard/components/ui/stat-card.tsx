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
import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'

import { IconBadge, type IconBadgeTone } from '@/components/ui/icon-badge'
import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

type StatCardTone = 'accent-1' | 'accent-2' | 'accent-3'
type StatCardSparklineVariant = 'bars' | 'line'
type StatCardDetailTone =
  | 'default'
  | 'muted'
  | 'success'
  | 'warning'
  | 'destructive'

export interface StatCardDetail {
  label: string
  value: string
  tone?: StatCardDetailTone
}

interface StatCardProps {
  title: string
  value: string | number
  description: string
  icon: LucideIcon
  sparkline?: number[]
  sparklineVariant?: StatCardSparklineVariant
  details?: StatCardDetail[]
  tone?: StatCardTone
  loading?: boolean
  error?: boolean
  action?: ReactNode
  iconTone?: IconBadgeTone
  compactMobile?: boolean
}

const ICON_TONE_BY_STAT_TONE: Record<StatCardTone, IconBadgeTone> = {
  'accent-1': 'chart-1',
  'accent-2': 'chart-2',
  'accent-3': 'chart-3',
}

const DETAIL_TONE_CLASSES: Record<StatCardDetailTone, string> = {
  default: 'text-foreground',
  muted: 'text-muted-foreground',
  success: 'text-success',
  warning: 'text-warning',
  destructive: 'text-destructive',
}

function StatCardDetails(props: { details: StatCardDetail[] }) {
  return (
    <div className='grid grid-cols-2 gap-2'>
      {props.details.map((detail) => (
        <div
          key={detail.label}
          className='bg-muted/40 rounded-lg border border-transparent px-2.5 py-2'
        >
          <div className='text-muted-foreground truncate text-[11px] leading-none font-medium'>
            {detail.label}
          </div>
          <div
            className={cn(
              'mt-1.5 truncate text-xs font-semibold tabular-nums',
              DETAIL_TONE_CLASSES[detail.tone ?? 'default']
            )}
            title={detail.value}
          >
            {detail.value}
          </div>
        </div>
      ))}
    </div>
  )
}

export function StatCard(props: StatCardProps) {
  const Icon = props.icon
  const tone = props.tone ?? 'accent-3'
  const iconTone = props.iconTone ?? ICON_TONE_BY_STAT_TONE[tone]
  let valueContent: ReactNode
  if (props.loading) {
    valueContent = (
      <div
        className={cn(
          'flex flex-col',
          props.compactMobile ? 'gap-1' : 'gap-1.5'
        )}
      >
        <Skeleton className='h-5 w-16 sm:h-7 sm:w-24' />
        <Skeleton
          className={cn(
            'h-3 w-24 sm:h-3.5 sm:w-32',
            props.compactMobile && 'hidden sm:block'
          )}
        />
      </div>
    )
  } else if (props.error) {
    valueContent = (
      <div className='flex flex-col gap-1'>
        <div className='text-muted-foreground mt-0.5 text-xl font-medium tracking-tight break-all tabular-nums sm:text-2xl'>
          --
        </div>
        <p
          className={cn(
            'text-muted-foreground line-clamp-1 text-[11px] sm:text-xs',
            props.compactMobile && 'hidden sm:block'
          )}
        >
          {props.description}
        </p>
      </div>
    )
  } else {
    valueContent = (
      <div className='flex flex-col gap-1'>
        <div className='text-foreground text-xl font-medium tracking-tight break-all tabular-nums sm:text-2xl'>
          {props.value}
        </div>
        <p
          className={cn(
            'text-muted-foreground line-clamp-1 text-[11px] leading-relaxed sm:text-xs',
            props.compactMobile && 'hidden sm:block'
          )}
        >
          {props.description}
        </p>
      </div>
    )
  }

  const visualization = props.details?.length ? (
    <StatCardDetails details={props.details} />
  ) : null

  return (
    <div
      className={cn(
        'group flex flex-col justify-between sm:min-h-24 sm:gap-3',
        props.compactMobile ? 'gap-1' : 'gap-1.5'
      )}
    >
      <div className='flex items-start justify-between gap-1'>
        <div className='text-muted-foreground flex items-center gap-1 text-[11px] font-medium sm:gap-2 sm:text-xs'>
          <IconBadge
            tone={iconTone}
            size='stat'
            className={cn(
              props.compactMobile &&
                'size-4 rounded-sm [&>svg]:size-2.5 sm:size-7 sm:rounded-md sm:[&>svg]:size-3.5'
            )}
          >
            <Icon />
          </IconBadge>
          <span className='line-clamp-1 leading-snug sm:line-clamp-2'>
            {props.title}
          </span>
        </div>
        {props.action && <div className='shrink-0'>{props.action}</div>}
      </div>

      {valueContent}

      {visualization && <div className='hidden sm:block'>{visualization}</div>}
    </div>
  )
}
