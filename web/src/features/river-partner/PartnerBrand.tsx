import { useQuery } from '@tanstack/react-query'
import { useTranslation } from 'react-i18next'
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar'
import { api } from '@/lib/api'
import { requireServerSuccess } from '@/lib/server-error-message'
import type { Brand } from './types'

export function PartnerBrand() {
  const { t } = useTranslation()
  const { data } = useQuery({
    queryKey: ['river', 'public-brand', location.host],
    staleTime: 60000,
    retry: false,
    meta: { errorToast: false },
    queryFn: async () => {
      const res = await api.get<{ success: boolean; data?: { brand?: Brand } }>(
        '/api/river/brand'
      )
      return requireServerSuccess(res.data).data?.brand ?? null
    },
  })
  if (!data) return null
  return (
    <section className='mx-auto flex max-w-6xl items-start gap-4 px-6 pt-8'>
      <Avatar>
        <AvatarImage
          src={data.Logo || undefined}
          referrerPolicy='no-referrer'
          alt={data.Name}
        />
        <AvatarFallback>{data.Name.slice(0, 1)}</AvatarFallback>
      </Avatar>
      <div className='min-w-0 space-y-2 break-words'>
        <h1 className='text-2xl font-semibold'>{data.Name}</h1>
        <p>{data.Slogan}</p>
        <p>{data.Home}</p>
        <p className='text-muted-foreground text-sm'>
          {t('Contact')} · {data.Contact}
        </p>
      </div>
    </section>
  )
}
