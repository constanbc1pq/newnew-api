export type Actor = {
  Login?: string
  Invitation?: string
  PendingLink?: boolean
  InviteAgency?: string
  InviteRole?: string
  InviteCustomer?: string
  Role: string
  UserID: number
  Customer: string
  Agency: number
  Permissions?: string[] | null
  Scope?: string[] | null
}
export type Limits = {
  MaxConcurrent: number
  RPM: number
  Daily: number
  Monthly: number
  Models: string[] | null
}
export type CustomerAccount = Limits & {
  InheritConcurrency?: boolean
  ID: string
  UserID: number
  Name: string
  Rate: number
  Enabled: boolean
  Contact: string
  Note: string
  SelfKeys: boolean
  TransferPending: boolean
  Transferred: boolean
}
export type Credential = Limits & {
  ID: string
  Customer: string
  Name: string
  Mask: string
  Limit: number
  Spent: number
  Enabled: boolean
  Revoked: boolean
  Expires: number
  IPs: string
  TokenID: number
}
export type PurchaseMethod = {
  Currency: string
  Instructions: string
  QR: string
  Minimum: number
  Exchange: number
  Threshold: number
  Discount: number
  Second: number
  Extra: number
}
export type Order = {
  HasProof?: boolean
  ProofID?: string
  Unspent?: number
  Review?: string
  Discount?: number
  AllocatedAt: number
  RecoveredAt: number
  FromBalance: boolean
  ID: string
  Customer: string
  Kind: string
  Status: string
  Original: string
  Currency: string
  OriginalAmount: number
  Exchange: number
  Rate: number
  Amount: number
  Refunded: number
  Fee: number
  Created: number
  PaidAt: number
  Cost: number
  Method: string
  Reference: string
  Note: string
  Mode: string
  Exception: string
}
export type Entry = {
  UserID: number
  TokenID: number
  PriceVersion: number
  Order: string
  Parts: { Order: string }[] | null
  ID: string
  Actor: string
  Kind: string
  Key: string
  Customer: string
  Time: number
  Model: string
  Cost: number
  Retail: number
  InputTokens: number
  OutputTokens: number
  Images: number
  Status: string
  Note: string
}
export type Brand = {
  Name: string
  Logo: string
  Slogan: string
  Home: string
  Help: string
  Terms: string
  Contact: string
  Domain: string
  Challenge: string
  Verified: boolean
}
export type Agency = Limits & {
  PurchaseMethods?: Record<string, PurchaseMethod> | null
  CustomerDefaults?: (Limits & { SelfKeys: boolean }) | null
  RetailRates?: Record<string, number>
  ID: number
  Name: string
  Available: number
  Enabled: boolean
  Group: string
  Contact: string
  Plan: string
  ProcurementInstructions: string
  CollectionCurrency?: string
  CollectionMethod?: string
  CollectionExchange?: number
  Offline: string
  State: string
  CustomerLimit: number
  SuggestedRate?: number
  DefaultRate: number
  Threshold: number
  Wholesale: number
  Rates: Record<string, number> | null
  AllowPayments: boolean
  AllowBrand: boolean
  V2: boolean
  Brand: Brand
  ActiveMode: string
  Customers: Record<string, CustomerAccount>
  Keys: Record<string, Credential>
  Orders: Record<string, Order>
  Lots: { Customer: string; Retail: number; Cost: number }[] | null
  Holds: Record<
    string,
    {
      ID: string
      Key: string
      Model: string
      Status: string
      Customer: string
      Created: number
      Actual: number
      Parts: { Retail: number; Cost: number }[]
    }
  >
}
export type Summary = {
  ID: number
  Name: string
  Owner: number
  State: string
  Count: number
  Available: number
}
export type PolicyTemplate = Pick<
  Agency,
  | 'Plan'
  | 'Group'
  | 'ProcurementInstructions'
  | 'AllowBrand'
  | 'AllowPayments'
  | 'Threshold'
  | 'CustomerLimit'
  | 'Rates'
> &
  Limits & {
    Rate: number
    TemplateID: string
    Revision: number
  }
export type Catalog = {
  routes: { Group: string; Models: string[] }[]
  stripe: boolean
  tiered: string[]
}
export type Candidate = {
  id: number
  name: string
  username: string
  email: string
}
export type View = {
  link?: { Customer: string; Name: string; Agency: string } | null
  accountStates?: Record<string, string>
  receiptExchange?: number
  onlineEnabled?: boolean
  personal?: {
    Personal: number
    Transferable: number
    Threshold: number
    Amount: number
    Daily: number
    Auto: boolean
    Recent?: {
      Created: number
      Kind: string
      Status: string
      Amount: number
      Actor: number
      Reason: string
      Operation: string
    }[]
  }
  movements?: {
    Time: number
    Actor: string
    Kind: string
    Order: string
    Note: string
    Before: number
    After: number
  }[]
  plans?: PolicyTemplate[]
  actor: Actor
  agency?: Agency
  agencies?: Summary[] | null
  endpoints?: Record<string, string[]>
  gateway: string
  site: string
  events: Entry[] | null
  next?: number
  members?: (Actor & { Enabled: boolean })[]
  requests?: {
    UserID: number
    Agency: number
    Customer: string
    Kind: string
    Target: number
  }[]
  daily?: {
    Day: string
    Model: string
    Customer: string
    Retail: number
    Cost: number
    Calls: number
    InputTokens?: number
    OutputTokens?: number
    CacheRead?: number
    CacheWrite?: number
    Images: number
  }[]
}
export type Action = Record<string, unknown> & { Op: string }
export type Edit = {
  title: string
  action: Action
  defaults?: Record<string, string>
}
export type Result = {
  image?: string
  customer?: string
  key?: string
  keys?: string[]
  invitation?: string
  url?: string
  agency?: number
  status?: string
  order?: string
  replayed?: boolean
}
export type PanelProps = {
  offset: number
  data: View
  a: Agency
  edit: (edit: Edit) => void
  section: string
  customer?: string
  select: (id: number) => void
}
