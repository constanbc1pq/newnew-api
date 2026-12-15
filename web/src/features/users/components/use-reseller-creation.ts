import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'

import {
  fingerprint,
  sendRiver,
  useRiverIdentity,
} from '@/features/river-partner/api'
import {
  buildAction,
  initialFields,
  modelList,
  policyError,
  inputSchema,
  type Fields,
} from '@/features/river-partner/lib/actions'
import type { Catalog, View, Result } from '@/features/river-partner/types'
import { handleServerError } from '@/lib/handle-server-error'
import { requireServerSuccess } from '@/lib/server-error-message'

import { createUser } from '../api'
import type { UserFormData } from '../types'
import { useUsers } from './users-provider'

const edit = { title: 'Enable reseller', action: { Op: 'agency' } }
function emptyPolicy() {
  const fields = initialFields(edit)
  delete fields.UserID
  return fields
}

export function useResellerCreation(open: boolean) {
  const { t } = useTranslation()
  const { requestVerification, triggerRefresh } = useUsers()
  const client = useQueryClient()
  const identity = useRiverIdentity()
  const allowed = identity.data?.Role === 'platform'
  const [enabled, enable] = useState(false)
  const [values, setValues] = useState<Fields>(emptyPolicy)
  const [account, setAccount] = useState<number>()
  const [operation, setOperation] = useState('')
  const [error, setError] = useState('')
  const active = open && enabled
  const query = useQuery({
    queryKey: ['river', identity.data?.UserID, 'onboarding'],
    enabled: active && allowed,
    gcTime: 0,
    retry: false,
    queryFn: async ({ signal }) => {
      const [view, catalog] = await Promise.all([
        sendRiver<View>(
          JSON.stringify({ Action: { Op: 'view' } }),
          undefined,
          signal
        ),
        sendRiver<Catalog>(
          JSON.stringify({ Action: { Op: 'catalog' } }),
          undefined,
          signal
        ),
      ])
      return { view, catalog }
    },
  })
  function reset() {
    enable(false)
    setValues(emptyPolicy())
    setError('')
    setAccount(undefined)
    setOperation('')
  }
  function set(key: string, value: string) {
    setValues((prev) => ({ ...prev, [key]: value }))
    setError('')
  }
  async function submit(payload: UserFormData) {
    if (!allowed || !query.data || query.isError) return false
    const issue = policyError(values)
    if (issue || !inputSchema.safeParse(values).success) {
      setError(issue?.message ?? 'Invalid input')
      return false
    }
    const route = query.data.catalog.routes.find(
      (r) => r.Group === values.Group
    )
    if (
      !route ||
      modelList(values.Models).some((m) => !route.Models.includes(m))
    ) {
      setError('Select available models in the channel group')
      return false
    }
    setError('')
    try {
      let id = account
      if (!id) {
        const created = requireServerSuccess(
          await createUser({
            username: payload.username,
            display_name: payload.display_name,
            password: payload.password,
            role: 1,
          })
        )
        id = created.data?.id
        triggerRefresh()
        if (!id) {
          setError('Check the user list before retrying.')
          return false
        }
        setAccount(id)
      }
      const action = buildAction(
        edit,
        { ...values, UserID: String(id) },
        operation
      )
      const body = JSON.stringify({ Agency: 0, Action: action })
      const proof = await requestVerification({
        scope: 'river.write',
        context: { digest: await fingerprint(body) },
        title: t('Confirm transaction'),
        description: `${t('Enable reseller')} · ${values.Name} · #${id}`,
      })
      if (!proof) return false
      const response = await sendRiver<Result>(body, proof.proof_token)
      if (!response.agency) {
        setError('Check the user list before retrying.')
        return false
      }
      await client.invalidateQueries({ queryKey: ['river'] })
      return true
    } catch (cause) {
      handleServerError(cause, t('Failed to save'))
      return false
    }
  }
  return {
    active,
    allowed,
    account,
    values,
    set,
    query,
    error,
    reset,
    submit,
    start: (name: string) => {
      setValues({ ...emptyPolicy(), Name: name })
      setOperation(crypto.randomUUID())
      enable(true)
    },
  }
}
