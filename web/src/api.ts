// Typed client for the TaskCraft REST API.
import { locale } from './i18n'

export class ApiError extends Error {
  status: number
  code: string
  constructor(status: number, code: string, message: string) {
    super(message)
    this.status = status
    this.code = code
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const headers: Record<string, string> = { 'x-taskcraft': '1' }
  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body instanceof Blob) {
    headers['content-type'] = body.type || 'application/octet-stream'
    payload = body
  } else if (body !== undefined) {
    headers['content-type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  const res = await fetch(`/api${path}`, { method, headers, body: payload, credentials: 'same-origin' })
  if (res.status === 204) return undefined as T
  const text = await res.text()
  let data: any
  try {
    data = text ? JSON.parse(text) : undefined
  } catch {
    data = undefined
  }
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'error', data?.message ?? res.statusText)
  return data as T
}

export const api = {
  get: <T>(p: string) => request<T>('GET', p),
  post: <T>(p: string, b?: unknown) => request<T>('POST', p, b ?? {}),
  put: <T>(p: string, b?: unknown) => request<T>('PUT', p, b ?? {}),
  patch: <T>(p: string, b?: unknown) => request<T>('PATCH', p, b ?? {}),
  del: <T>(p: string, b?: unknown) => request<T>('DELETE', p, b),
  upload: <T>(p: string, form: FormData) => request<T>('POST', p, form),
  /** a file as the body (CSV imports and the like) */
  postFile: <T>(p: string, file: Blob) => request<T>('POST', p, file),
}

export const qs = (o: Record<string, string | number | boolean | null | undefined>) => {
  const p = new URLSearchParams()
  for (const [k, v] of Object.entries(o)) if (v !== undefined && v !== null && v !== '') p.set(k, String(v))
  const s = p.toString()
  return s ? `?${s}` : ''
}

// ---- types (mirror the server's camelCase JSON) ----

export type Category = 'todo' | 'in_progress' | 'done'
export type Priority = 'none' | 'low' | 'medium' | 'high' | 'urgent'
export type Role = 'none' | 'viewer' | 'member' | 'admin'
export const PRIORITIES: Priority[] = ['urgent', 'high', 'medium', 'low', 'none']

export interface User {
  id: string
  workspaceId: string
  email: string | null
  name: string
  role: 'owner' | 'admin' | 'member' | 'guest'
  status: string
  /** the profile photo's address, when they set one */
  photo?: string | null
}

export interface Me {
  canCreateProjects?: boolean
  adminOnlyProjectCreation?: boolean
  user: User | null
  profile?: { title: string | null; locale: string | null; timezone: string | null }
  preferences?: Record<string, any>
  workspace: { id: string; name: string; accentColor?: string | null; defaultLanguage?: string | null; weekStart?: string | null; retention?: Record<string, number> | null; uploads?: { blockedTypes?: string[]; maxMb?: number | null } | null; virusScanning?: boolean; maxUploadMb?: number; timer?: { rounding: number; reminderHours: number }; timeZone?: string | null; dateFormat?: DateFormat | null; announcement?: Announcement | null; features?: Partial<Record<Feature, boolean>>; logo?: string | null; favicon?: string; ai?: boolean; aiSetup?: { provider: 'anthropic' | 'openai-compatible'; model: string; local: boolean } | null } | null
  wikicraft?: { url: string | null; connected: boolean; personal: boolean }
  baseUrl?: string
  /** the workspace requires two-factor authentication and this person hasn't set it up */
  mustSetUpTwoFactor?: boolean
}

export interface Named {
  id: string
  name: string
}

export interface Person extends Named {
  email?: string | null
  role?: string
  title?: string | null
  /** the profile photo's address, when they set one */
  photo?: string | null
  /** away today: back after this day (why is theirs to know) */
  awayUntil?: string | null
  /** an AI agent's @handle: assigning or mentioning it starts it */
  agent?: string | null
}

/** Time someone is away; kind and note only for the person and admins. */
export interface Absence {
  id: string
  user: Named
  start: string
  end: string
  half: 'am' | 'pm' | null
  kind: 'vacation' | 'sick' | 'training' | 'other' | null
  note: string | null
  substitute: Named | null
  editable: boolean
}

export interface StatusRef {
  id: string
  name: string
  category: Category
  color: string | null
}

export interface TypeRef {
  id: string
  name: string
  icon: string
  color: string
  /** 1 epic, 0 standard, -1 sub-task */
  level: number
}

export interface Issue {
  id: string
  key: string
  number: number
  projectId: string
  projectKey: string
  projectName: string
  title: string
  type: TypeRef
  status: StatusRef
  priority: Priority
  assignee: Named | null
  reporter: Named | null
  parent: { id: string; key: string; title: string; color: string | null } | null
  sprint: { id: string; name: string; state: string } | null
  /** the releases it's fixed in */
  versions: Named[]
  /** the releases it was found in */
  affectedVersions: Named[]
  components: Named[]
  storyPoints: number | null
  /** the original estimate */
  estimateMinutes: number | null
  /** what's left: set by someone, else the original estimate minus the time logged */
  remainingMinutes?: number | null
  /** someone set the remaining estimate (else it follows the time logged) */
  remainingSet?: boolean
  spentMinutes: number
  startDate: string | null
  dueDate: string | null
  rank: number
  labels: string[]
  custom: Record<string, any>
  resolvedAt: string | null
  /** why a done issue is done (Done, Won't do, …) */
  resolution?: string | null
  statusChangedAt: string
  createdAt: string
  updatedAt: string
  /** a private issue's security level: who sees it besides its reporter, creator and assignee */
  security?: Named | null
  /** how many people voted for it */
  votes?: number
  childCount: number
  childDone: number
  commentCount: number
  /** its pull request's state (Git integration), when one is linked */
  pullRequest?: 'open' | 'merged' | 'closed'
  blocked: boolean
  url: string
}

/** What time is spent on (workspace-wide), and whether such time is billable by default. */
export interface TimeCategory {
  id: string
  name: string
  billable: boolean
  /** kept for time already logged, not offered any more */
  archived: boolean
  logCount: number
}

export interface Worklog {
  id: string
  user: Named | null
  minutes: number
  date: string
  note: string | null
  category: Named | null
  billable: boolean
  /** another customer than the project's */
  customer?: Named | null
}

export interface IssueLink {
  id: string
  /** the link type's key */
  kind: string
  /** how the link reads from this issue */
  label: string
  outward: boolean
  /** the other issue is blocked while the source is open (blocks, and types marked so) */
  dependency?: boolean
  /** a built-in type with its own name (its label is translated) */
  builtin?: boolean
  issue: Issue
}

/** A type of link between issues: the built-in ones and the workspace's own. */
export interface LinkType {
  key: string
  /** as read from the link's source ("causes") */
  outward: string
  /** as read from its target ("is caused by") */
  inward: string
  dependency: boolean
  builtin: boolean
  /** a built-in type the workspace renamed */
  renamed: boolean
  symmetric: boolean
  linkCount: number
}

export interface IssueDetail extends Issue {
  description: any
  watchers: Named[]
  watching: boolean
  voters?: Named[]
  voted?: boolean
  links: IssueLink[]
  webLinks: { id: string; url: string; title: string; kind: 'web' | 'wiki'; createdAt: string }[]
  attachments: { id: string; name: string; mime: string; size: number; uploadedBy: string | null; createdAt: string; url: string }[]
  children: Issue[]
  permissions: { edit: boolean; comment: boolean; admin: boolean }
  /** service-level goals (projects with service levels) */
  sla: import('./components/SlaBadges').SlaGoal[]
  /** the assets it is about (the ones the viewer may see) */
  assets?: { id: string; tag: string; name: string; status: string; type: { name: string } }[]
  /** the approval request it waits on, if any */
  approval?: { id: string; statusName: string } | null
  /** who it was opened for (no account): by e-mail, on the request form or in the portal;
   *  `mail`: comments for them are e-mailed and they can sign in to the portal */
  requester: { email: string; name: string | null; mail: boolean; source?: 'email' | 'form' | 'portal'; organization?: Named | null; shared?: boolean } | null
}

/** What it takes to move an issue into a status (crate::workflow). */
export interface StatusRules {
  who?: 'everyone' | 'admins' | 'teams'
  teams?: string[]
  require?: string[]
  comment?: 'off' | 'optional' | 'required'
  resolution?: string
}

/** Who a step of an approval asks (crate::approvals). */
export interface Approver {
  kind: 'user' | 'team' | 'role' | 'field' | 'assignee' | 'reporter' | 'requester'
  id?: string
  role?: 'admin' | 'member'
}

export interface ApprovalStepConfig {
  name: string
  approvers: Approver[]
  quorum?: 'any' | 'all' | 'count' | 'percent'
  value?: number
  rejection?: 'any' | 'quorum'
}

/** A status that waits for a decision. */
export interface ApprovalConfig {
  steps: ApprovalStepConfig[]
  parallel?: boolean
  approvedStatusId: string
  rejectedStatusId: string
  selfApproval?: boolean
  remindHours?: number
  timeout?: { hours: number; action: 'reassign' | 'skip' | 'reject'; userId?: string }
  pauseSla?: boolean
}

export interface Status extends StatusRef {
  position: number
  rules?: StatusRules
  approval?: ApprovalConfig | null
}

export interface IssueType extends TypeRef {
  template: any
  /** fields the type hides and requires (custom fields as `custom:<id>`) */
  fields?: { hidden?: string[]; required?: string[] }
}

/** Fields an issue type can hide; all but priority, sprint and security can be required. */
export const TYPE_FIELDS = ['assignee', 'priority', 'labels', 'sprint', 'version', 'affects', 'component', 'storyPoints', 'estimate', 'startDate', 'dueDate', 'security'] as const

export interface Version {
  id: string
  name: string
  description: string | null
  status: 'unreleased' | 'released' | 'archived'
  startDate: string | null
  releaseDate: string | null
  releasedAt: string | null
}

export interface FieldOption {
  id: string
  label: string
  color?: string | null
}

export interface CustomField {
  id: string
  name: string
  kind: 'text' | 'number' | 'select' | 'multiselect' | 'date' | 'user' | 'checkbox' | 'url'
  options: FieldOption[]
  description: string | null
  /** a field of all projects of the workspace (workspace admins manage it) */
  shared?: boolean
}

export interface Sprint {
  id: string
  name: string
  goal: string | null
  state: 'future' | 'active' | 'closed'
  startAt: string | null
  endAt: string | null
  completedAt?: string | null
  stats?: any
}

export interface ProjectSummary {
  id: string
  key: string
  name: string
  description: string | null
  icon: string | null
  color: string | null
  kind: 'scrum' | 'kanban' | 'tracker'
  leadId: string | null
  leadName?: string | null
  /** the project it sits under (subprojects) */
  parentId?: string | null
  defaultRole: Role
  settings: { estimation?: 'points' | 'hours'; workflow?: 'free' | 'restricted'; wikiSpace?: string; template?: string; defaultAssignee?: string; [k: string]: any }
  createdAt: string
  archivedAt: string | null
  role: Role
  starred: boolean
  openCount?: number
  doneCount?: number
  activeSprint?: string | null
}

export interface Project extends ProjectSummary {
  /** whose project it is (its own customer, or the one of the project above) */
  customer?: { id: string; name: string; inherited: boolean } | null
  statuses: Status[]
  types: IssueType[]
  versions: Version[]
  components: { id: string; name: string; description: string | null; leadId: string | null }[]
  fields: CustomField[]
  sprints: Sprint[]
  boards: { id: string; name: string; kind: 'kanban' | 'scrum' }[]
  transitions: { from: string; to: string }[]
  securityLevels: SecurityLevel[]
  /** the projects right below it (that the reader sees) */
  subprojects?: { id: string; key: string; name: string; icon: string | null; color: string | null }[]
  /** the project it sits under */
  parent?: { key: string; name: string } | null
}

/** Who sees the private issues that carry it — besides project admins and each issue's
 *  reporter, creator and assignee. */
export interface SecurityLevel {
  id: string
  name: string
  description: string
  /** everyone with at least this project role; null: only the teams and people listed */
  minRole: 'viewer' | 'member' | null
  teams: Named[]
  users: Named[]
  /** new issues get it */
  isDefault: boolean
  issueCount: number
  /** the signed-in person belongs to it (and may choose it) */
  mine: boolean
}

export interface BoardColumn {
  id: string
  name: string
  statusIds: string[]
  wipLimit: number | null
}

export interface BoardConfig {
  columns: BoardColumn[]
  swimlanes: 'none' | 'assignee' | 'epic' | 'priority' | 'type'
  quickFilters: { name: string; query: string }[]
  cardFields: string[]
  hideDoneAfterDays: number
  filter?: string
}

export interface BoardData {
  board: { id: string; name: string; kind: 'kanban' | 'scrum'; config: BoardConfig; projectId: string }
  canEdit: boolean
  canConfigure: boolean
  sprint: { id: string; name: string; goal: string | null; startAt: string | null; endAt: string | null } | null
  activeSprints: { id: string; name: string; endAt: string | null }[]
  issues: Issue[]
}

export interface Comment {
  id: string
  author: Named | null
  /** written by someone without an account (an issue's requester: by e-mail or in the portal) */
  external?: { email: string; name: string | null } | null
  body: any
  createdAt: string
  updatedAt: string
  edited: boolean
  /** it came in by e-mail */
  viaEmail?: boolean
  /** written in the service desk portal */
  viaPortal?: boolean
  /** the issue's requester sees it (marked for them, or their own) */
  forRequester?: boolean
  /** when it was e-mailed to the requester */
  emailedAt?: string | null
  /** restricted: only `members`, `admins` or `team:<id>` (and its author) read it */
  visibility?: string | null
  /** the team's name for a team comment */
  visibleTo?: string | null
  reactions: { reaction: string; people: Named[] }[]
}

export interface HistoryEvent {
  id: string
  actor: Named | null
  kind: string
  field: string | null
  old: any
  new: any
  at: string
  key?: string
  title?: string
}

export interface Notification {
  id: string
  actor: Named | null
  kind: 'assigned' | 'mentioned' | 'commented' | 'status' | string
  data: { key: string; title: string; from?: string; to?: string; excerpt?: string; commentId?: string; message?: string; goal?: string; by?: string; hours?: number; stopped?: boolean; for?: string; until?: string; step?: string; result?: string }
  createdAt: string
  read: boolean
}

export interface SavedView {
  id: string
  ownerId: string | null
  ownerName: string | null
  projectId: string | null
  projectKey: string | null
  name: string
  query: string
  layout: 'list' | 'board' | 'calendar' | 'timeline'
  config: Record<string, any>
  shared: boolean
  starred: boolean
  mine: boolean
  /** the reader gets its results by e-mail */
  subscribed?: boolean
}

export interface WikiPage {
  id: string
  title: string
  spaceKey: string
  spaceName: string
  url: string
  updatedAt: string | null
  excerpt: string | null
}

// ---- helpers ----

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/)
  return ((parts[0]?.[0] ?? '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
}

// all keep white initials at 4.5:1 or better
const AVATAR_COLORS = ['#3b4fd8', '#0b7a55', '#b45309', '#be185d', '#6d28d9', '#0e7490', '#b91c1c', '#4d7c0f', '#9a3412', '#4338ca']

export function userColor(seed: string): string {
  let h = 0
  for (let i = 0; i < seed.length; i++) h = (h * 31 + seed.charCodeAt(i)) >>> 0
  return AVATAR_COLORS[h % AVATAR_COLORS.length]
}

/** Parts of TaskCraft a workspace can turn off. */
export type Feature = 'timeTracking' | 'votes' | 'portal' | 'automation' | 'sharing' | 'ai' | 'calendarFeeds' | 'agents' | 'assets' | 'tests'
export type DateFormat = 'dmy' | 'mdy' | 'ymd'
export interface Announcement {
  id: string
  text: string
  tone: 'info' | 'warning'
  until: string | null
}

// how dates and times are shown: the workspace's date format, the person's (else the workspace's) time zone
let dateFormat: DateFormat | null = null
let timeZone: string | undefined

export function setDateSettings(format: string | null | undefined, tz: string | null | undefined) {
  dateFormat = format === 'dmy' || format === 'mdy' || format === 'ymd' ? format : null
  try {
    timeZone = tz ? new Intl.DateTimeFormat('en', { timeZone: tz }).resolvedOptions().timeZone : undefined
  } catch {
    timeZone = undefined
  }
}

/** The time zone times are shown in (undefined: the browser's). */
export function displayTimeZone(): string | undefined {
  return timeZone
}

const dateFmt = (tz?: string) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', timeZone: tz })
const dateYearFmt = (tz?: string) => new Intl.DateTimeFormat(locale(), { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz })

function parts(d: Date, opts: Intl.DateTimeFormatOptions, loc = locale()): Record<string, string> {
  const out: Record<string, string> = {}
  for (const p of new Intl.DateTimeFormat(loc, opts).formatToParts(d)) out[p.type] = p.value
  return out
}

/** A day in the chosen order: `13 Nov 2026`, `Nov 13, 2026`, `2026-11-13`. */
function orderedDay(d: Date, withYear: boolean, tz?: string): string {
  if (dateFormat === 'ymd') {
    const p = parts(d, { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: tz }, 'en-CA')
    return `${p.year}-${p.month}-${p.day}`
  }
  const p = parts(d, { day: 'numeric', month: 'short', year: 'numeric', timeZone: tz })
  if (dateFormat === 'mdy') return withYear ? `${p.month} ${p.day}, ${p.year}` : `${p.month} ${p.day}`
  return withYear ? `${p.day} ${p.month} ${p.year}` : `${p.day} ${p.month}`
}

/** `12 Nov` (this year) or `12 Nov 2025`. */
export function shortDate(iso: string | null | undefined): string {
  if (!iso) return ''
  const dayOnly = iso.length === 10
  const d = new Date(dayOnly ? iso + 'T00:00:00' : iso)
  if (Number.isNaN(d.getTime())) return ''
  // a day is a day everywhere; a moment is shown where the person is
  const tz = dayOnly ? undefined : timeZone
  const thisYear = d.getFullYear() === new Date().getFullYear()
  if (dateFormat) return orderedDay(d, !thisYear, tz)
  return thisYear ? dateFmt(tz).format(d) : dateYearFmt(tz).format(d)
}

export function dateTime(iso: string | null | undefined): string {
  if (!iso) return ''
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return ''
  if (dateFormat) {
    const time = new Intl.DateTimeFormat(dateFormat === 'mdy' ? 'en-US' : 'en-GB', { hour: 'numeric', minute: '2-digit', hour12: dateFormat === 'mdy', timeZone }).format(d)
    return `${orderedDay(d, true, timeZone)}${dateFormat === 'ymd' ? ' ' : ', '}${time}`
  }
  return new Intl.DateTimeFormat(locale(), { dateStyle: 'medium', timeStyle: 'short', timeZone }).format(d)
}

/** "3 minutes ago", "yesterday", … */
export function ago(iso: string | null | undefined): string {
  if (!iso) return ''
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  const rtf = new Intl.RelativeTimeFormat(locale(), { numeric: 'auto' })
  if (Math.abs(s) < 60) return rtf.format(-Math.round(s), 'second')
  if (Math.abs(s) < 3600) return rtf.format(-Math.round(s / 60), 'minute')
  if (Math.abs(s) < 86400) return rtf.format(-Math.round(s / 3600), 'hour')
  if (Math.abs(s) < 86400 * 30) return rtf.format(-Math.round(s / 86400), 'day')
  return shortDate(iso)
}

/** Whole days between now and a date (negative = past). */
export function daysUntil(date: string): number {
  const d = new Date(date + 'T00:00:00')
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  return Math.round((d.getTime() - today.getTime()) / 86400000)
}

/** 90 → "1h 30m" */
export function duration(minutes: number | null | undefined): string {
  if (!minutes) return '0m'
  const h = Math.floor(minutes / 60)
  const m = Math.round(minutes % 60)
  return [h ? `${h}h` : '', m ? `${m}m` : ''].filter(Boolean).join(' ') || '0m'
}

export function isoDate(d: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

/** Quotes a value for TQL when needed. */
export function tqlQuote(s: string): string {
  return /^[\p{L}\p{N}_\-.@+:/#]+$/u.test(s) && !/^(and|or|not|in|is|empty|null|order|by)$/i.test(s) ? s : `"${s.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`
}

/** Project actions whose minimum role each project chooses (crate::access::ACTIONS). */
export const PROJECT_ACTIONS = {
  deleteIssues: { default: 'member', nobody: false },
  moveIssues: { default: 'member', nobody: false },
  manageSprints: { default: 'member', nobody: false },
  manageReleases: { default: 'member', nobody: false },
  moderateComments: { default: 'admin', nobody: true },
  logTimeForOthers: { default: 'admin', nobody: true },
  setSecurity: { default: 'member', nobody: false },
  createBranches: { default: 'member', nobody: true },
  executeTests: { default: 'member', nobody: false },
  manageTests: { default: 'member', nobody: false },
} as const
export type ProjectAction = keyof typeof PROJECT_ACTIONS

/** Whether the signed-in person may do `action` in `project` (the server decides in the end). */
export function may(project: Project, action: ProjectAction): boolean {
  const set = (project.settings?.permissions as Record<string, string> | undefined)?.[action] ?? PROJECT_ACTIONS[action].default
  if (set === 'nobody') return false
  const rank = { none: 0, viewer: 1, member: 2, admin: 3 }
  return rank[project.role] >= rank[set === 'admin' ? 'admin' : 'member']
}
