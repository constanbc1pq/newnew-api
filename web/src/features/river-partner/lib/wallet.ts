import type { Action, Edit, PurchaseMethod, View } from '../types'
import { fixed, ceilRatio, type Fields } from './actions'

export const usesWallet = (op: string) =>
  op.startsWith('wallet') ||
  ['procure', 'procureOnline', 'approve', 'procurementReturn'].includes(op)
export function methodDefaults(method: string, m?: PurchaseMethod) {
  return {
    Method: method,
    Currency: m?.Currency || 'USD',
    Exchange: String((m?.Exchange || 1e6) / 1e6),
    Limit: String((m?.Minimum || 1e6) / 1e6),
    Note: m?.Instructions || '',
    Threshold: String((m?.Threshold || 0) / 1e6),
    Rate: String((m?.Discount || 0) / 100),
    Second: String((m?.Second || 0) / 1e6),
    Extra: String((m?.Extra || 0) / 100),
    Proof: '',
    RemoveQR: 'no',
  }
}
export function walletDefaults(edit: Edit, view: View): Fields {
  const methods = view.agency?.PurchaseMethods
  const method = Object.keys(methods || {})[0] || 'bank'
  const p = view.personal
  if (edit.action.Op === 'walletConfig') {
    return methodDefaults(method, methods?.[method])
  }
  if (edit.action.Op === 'walletAuto') {
    return {
      Enabled: p?.Auto ? 'yes' : 'no',
      Threshold: String((p?.Threshold || 0) / 1e6),
      Amount: String((p?.Amount || 0) / 1e6),
      Daily: String((p?.Daily || 0) / 1e6),
    }
  }
  return { Method: method, State: 'credit', Currency: 'USD' }
}
const cash = (v: string) => {
  const n = fixed(v || '0', 2) * 10000
  if (n > 1e15) {
    throw new Error('Invalid input')
  }
  return n
}
export function purchaseQuote(v: Fields, m: PurchaseMethod) {
  const face = cash(v.Amount)
  const Amount =
    v.Currency === 'CNY'
      ? Number((BigInt(face / 10000) * 1000000n) / BigInt(m.Exchange)) * 10000
      : face
  let discount = 0
  if (m.Threshold && Amount >= m.Threshold) {
    discount = m.Discount
  }
  if (m.Second && Amount >= m.Second) {
    discount = m.Extra
  }
  const net = ceilRatio(Amount / 10000, 10000 - discount, 10000)
  return {
    Amount,
    OriginalAmount: ceilRatio(net, m.Exchange, 1000000) * 10000,
    Exchange: m.Exchange,
    Currency: m.Currency,
    Discount: Amount - net * 10000,
  }
}
export function walletPayload(
  edit: Edit,
  v: Fields,
  view: View,
  id: string
): Action {
  const { Op, Original } = edit.action
  const method = view.agency?.PurchaseMethods?.[v.Method]
  const order = view.agency?.Orders[String(Original)]
  const action: Action = { Op, Original, ID: id }
  const Note = v.Note?.trim() || ''
  const Reference = v.Reference?.trim() || ''
  const Amount = cash(v.Amount)
  if (Op === 'walletProof') return { ...action, Reference: order?.ProofID }
  if (Op === 'walletCancel') return action
  if (Op === 'walletConfig') {
    if (v.State === 'remove') {
      return { ...action, Method: v.Method, State: v.State }
    }
    if (!Note || !cash(v.Limit) || !fixed(v.Exchange)) {
      throw new Error('Invalid input')
    }
    return {
      ...action,
      Method: v.Method,
      Note,
      Proof: v.Proof,
      Enabled: v.RemoveQR === 'yes',
      Currency: v.Currency,
      Exchange: v.Currency === 'USD' ? 1e6 : fixed(v.Exchange),
      Limit: cash(v.Limit),
      Threshold: cash(v.Threshold),
      Rate: fixed(v.Rate || '0', 2),
      Second: cash(v.Second),
      Extra: fixed(v.Extra || '0', 2),
    }
  }
  if (Op === 'procure' || Op === 'walletResubmit') {
    if (!Reference && !v.Proof) {
      throw new Error('Enter a payment reference or attach a receipt')
    }
    const evidence = { Reference, Proof: v.Proof, Note }
    if (Op === 'walletResubmit') return { ...action, ...evidence }
    if (!method) throw new Error('Select a payment method')
    const quote = purchaseQuote(v, method)
    if (quote.Amount < method.Minimum) throw new Error('Below minimum purchase')
    return { ...action, ...evidence, ...quote, Method: v.Method }
  }
  if (Op === 'approve') {
    if (!order?.Reference && !Reference) {
      throw new Error('Enter the verified payment reference')
    }
    return { ...action, Reference, Note }
  }
  if (Op === 'walletAuto' && v.Enabled !== 'yes') {
    return { ...action, Enabled: false }
  }
  if (
    [
      'walletReject',
      'walletEvidence',
      'walletAuthorize',
      'walletDeposit',
      'walletGrant',
      'walletAdjust',
      'procurementReturn',
    ].includes(Op) &&
    !Note
  ) {
    throw new Error('Enter a reason')
  }
  if (['walletReject', 'walletEvidence'].includes(Op)) {
    return { ...action, Note }
  }
  if (!Amount && !(Op === 'walletAuthorize' && v.Amount === '0')) {
    throw new Error('Invalid input')
  }
  if (
    ['walletAuthorize', 'walletDeposit', 'procurementReturn'].includes(Op) &&
    !Reference
  ) {
    throw new Error('Enter the verified payment reference')
  }
  if (
    ['walletTransfer', 'walletAuto'].includes(Op) &&
    Amount > (view.personal?.Transferable || 0)
  ) {
    throw new Error('Insufficient transferable funds')
  }
  if (Op === 'walletAuthorize' && Amount > (view.personal?.Personal || 0)) {
    throw new Error('Insufficient balance')
  }
  if (Op === 'walletAuto') {
    if (!cash(v.Threshold) || cash(v.Daily) < Amount) {
      throw new Error('Invalid input')
    }
    return {
      ...action,
      Enabled: true,
      Threshold: cash(v.Threshold),
      Amount,
      Daily: cash(v.Daily),
    }
  }
  if (
    Op === 'procurementReturn' &&
    (!order ||
      Amount > (order.Unspent || 0) ||
      (order.Discount && Amount !== order.Amount))
  ) {
    throw new Error('Check the refundable amount')
  }
  if (
    (Op === 'procurementReturn' ||
      (Op === 'walletAdjust' && v.State === 'debit')) &&
    Amount > (view.agency?.Available || 0)
  ) {
    throw new Error('Insufficient balance')
  }
  return {
    ...action,
    Amount,
    Reference,
    Note,
    Method: Op === 'walletDeposit' ? v.Method : undefined,
    State: Op === 'walletAdjust' ? v.State : undefined,
  }
}
