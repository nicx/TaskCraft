import { t, AVAILABLE, LANGUAGES, locale } from '../i18n'
import { useMemo, useState, type FormEvent, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { BackupImportTab } from './BackupImport'
import {
  Archive, ArchiveRestore, CalendarOff, Check, Link2, RotateCcw, ChevronDown, CircleDot, Clock, Download, Ellipsis, FolderKanban, HardDrive, LayoutDashboard, Link, Mail, MessageSquare, Paperclip, Pencil, Plus, ScrollText, Search, Send, Shield, ShieldOff, Trash,
  UserCheck, UserPlus, UserX, Users, Webhook, Upload, ImageOff,
} from 'lucide-react'
import { Bot, KeyRound, Puzzle } from 'lucide-react'
import AgentsTab from './Agents'
import BillingSettings from './Billing'
import ExtensionsTab from './Extensions'
import ProvisioningTab from './Provisioning'
import { api, ago, dateTime, shortDate, type Feature, type LinkType, type Me, type TimeCategory } from '../api'
import { linkTypeLabel, useLinkTypes } from '../components/IssueView'
import { AdminTimeOff } from '../components/TimeOff'
import { Avatar, Confirm, Empty, ErrorBox, Loading, Logo, Modal, PopButton, Tabs, useMe, usePeople, useProjects, useSetup, useToast } from '../ui'
import { PROJECT_COLORS } from '../icons'
import { CopyField, Switch, nowIn, timeZones } from './Settings'
import { DeleteTeam, TeamDialog, TeamMembers, useTeams, type Team } from './People'
import { SignInBadges, useSignInOptions, type SignInMethods } from '../components/Sso'
import { ResetTwoFactor, TwoFactorPolicy, canResetTwoFactor, useTwoFactorPolicy } from '../components/Security'
import './Admin.css'

type Tab = 'overview' | 'users' | 'teams' | 'provisioning' | 'timeoff' | 'links' | 'time' | 'webhooks' | 'extensions' | 'agents' | 'import' | 'audit'
const TABS: Tab[] = ['overview', 'users', 'teams', 'provisioning', 'timeoff', 'links', 'time', 'webhooks', 'extensions', 'agents', 'import', 'audit']

export default function Admin() {
  const me = useMe().data
  const loc = useLocation()
  const nav = useNavigate()
  const seg = loc.pathname.replace(/^\/admin\/?/, '').split('/')[0] as Tab
  const tab: Tab = TABS.includes(seg) ? seg : 'overview'
  const role = me?.user?.role
  const timeTracking = me?.workspace?.features?.timeTracking !== false
  if (!me?.user) return <Loading />
  if (role !== 'owner' && role !== 'admin') {
    return (
      <div className="page">
        <Empty icon={<Shield size={34} />} title={t('Administration is for workspace owners and admins')}>
          {t('Ask an admin of {workspace} if something needs to change here.', { workspace: me.workspace?.name ?? 'TaskCraft' })}
        </Empty>
      </div>
    )
  }
  return (
    <div className="page adm-page">
      <div className="page-head">
        <h1><Shield size={20} /> {t('Administration')}</h1>
        <span className="faint">{me.workspace?.name}</span>
      </div>
      <Tabs
        value={tab}
        onChange={(v) => nav(v === 'overview' ? '/admin' : `/admin/${v}`)}
        tabs={[
          { id: 'overview', label: <><LayoutDashboard size={14} /> {t('Overview')}</> },
          { id: 'users', label: <><Users size={14} /> {t('Users')}</> },
          { id: 'teams', label: <><CircleDot size={14} /> {t('Teams')}</> },
          { id: 'provisioning', label: <><KeyRound size={14} /> {t('Provisioning')}</> },
          { id: 'timeoff', label: <><CalendarOff size={14} /> {t('Time off')}</> },
          { id: 'links', label: <><Link2 size={14} /> {t('Link types')}</> },
          ...(timeTracking ? [{ id: 'time' as const, label: <><Clock size={14} /> {t('Time tracking')}</> }] : []),
          { id: 'webhooks', label: <><Webhook size={14} /> {t('Webhooks')}</> },
          { id: 'extensions', label: <><Puzzle size={14} /> {t('Extensions')}</> },
          { id: 'agents', label: <><Bot size={14} /> {t('Agents')}</> },
          { id: 'import', label: <><ArchiveRestore size={14} /> {t('Import')}</> },
          { id: 'audit', label: <><ScrollText size={14} /> {t('Audit log')}</> },
        ]}
      />
      {tab === 'overview' && <Overview me={me} />}
      {tab === 'users' && <UsersTab me={me} />}
      {tab === 'teams' && <TeamsTab />}
      {tab === 'provisioning' && <ProvisioningTab />}
      {tab === 'timeoff' && <AdminTimeOff />}
      {tab === 'links' && <LinkTypesTab />}
      {tab === 'time' && <TimeTab />}
      {tab === 'webhooks' && <WebhooksTab />}
      {tab === 'extensions' && <ExtensionsTab />}
      {tab === 'agents' && <AgentsTab />}
      {tab === 'import' && <BackupImportTab />}
      {tab === 'audit' && <AuditTab />}
    </div>
  )
}

// ---- overview ----

interface Stats {
  users: number
  projects: number
  issues: number
  comments: number
  attachments: number
  attachmentBytes: number
}

function formatBytes(n: number): string {
  const units = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte']
  let v = n
  let i = 0
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024
    i++
  }
  // the short form of a plain byte count reads "0 byte" in English; spell it out instead
  return new Intl.NumberFormat(locale(), { style: 'unit', unit: units[i], unitDisplay: i === 0 ? 'long' : 'short', maximumFractionDigits: i > 0 && v < 10 ? 1 : 0 }).format(v)
}

function Overview({ me }: { me: Me }) {
  const stats = useQuery({ queryKey: ['admin', 'stats'], queryFn: () => api.get<Stats>('/admin/stats') })
  const s = stats.data
  const nf = new Intl.NumberFormat(locale())
  const num = (v: number | undefined) => (v === undefined ? undefined : nf.format(v))
  return (
    <>
      {stats.error && <ErrorBox error={stats.error} />}
      <div className="adm-stats">
        <Stat icon={<Users size={16} />} value={num(s?.users)} label={t('Active people')} />
        <Stat icon={<FolderKanban size={16} />} value={num(s?.projects)} label={t('Projects')} />
        <Stat icon={<CircleDot size={16} />} value={num(s?.issues)} label={t('Issues')} />
        <Stat icon={<MessageSquare size={16} />} value={num(s?.comments)} label={t('Comments')} />
        <Stat icon={<Paperclip size={16} />} value={num(s?.attachments)} label={t('Attachments')} />
        <Stat icon={<HardDrive size={16} />} value={s ? formatBytes(s.attachmentBytes) : undefined} label={t('Attachment storage')} />
      </div>
      <WorkspaceForm key={JSON.stringify(me.workspace)} me={me} />
      <RetentionForm key={`r-${JSON.stringify(me.workspace?.retention ?? {})}`} me={me} />
      <UploadsForm key={`u-${JSON.stringify(me.workspace?.uploads ?? {})}`} me={me} />
      <LogoCard me={me} />
      <AnnouncementForm key={`a-${me.workspace?.announcement?.id ?? ''}`} me={me} />
      <FeaturesForm key={`f-${JSON.stringify(me.workspace?.features ?? {})}`} me={me} />
      <MailCard me={me} />
      <TwoFactorPolicy />
    </>
  )
}

interface MailStatus {
  enabled: boolean
  from: string
  server: string | null
  pending: number
  failed: number
  sentLastDay: number
  lastError: string | null
  lastErrorAt: string | null
}

function MailCard({ me }: { me: Me }) {
  const qc = useQueryClient()
  const toast = useToast()
  const mail = useQuery({ queryKey: ['admin', 'mail'], queryFn: () => api.get<MailStatus>('/admin/mail') })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const m = mail.data
  const nf = new Intl.NumberFormat(locale())
  const sendTest = async () => {
    setBusy(true)
    setErr('')
    try {
      const r = await api.post<{ to: string }>('/admin/mail/test')
      toast(t('Test e-mail sent to {email}', { email: r.to }))
      qc.invalidateQueries({ queryKey: ['admin', 'mail'] })
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <section className="adm-card adm-mail" aria-labelledby="adm-mail-title">
      <div className="adm-card-head">
        <h2 id="adm-mail-title"><Mail size={15} /> {t('E-mail')}</h2>
        <p className="small muted">{t('Invitations, password-reset links and notification e-mails.')}</p>
      </div>
      <div className="adm-card-body">
        {mail.isLoading && <Loading />}
        {mail.error && <ErrorBox error={mail.error} />}
        {m && (m.enabled ? (
          <>
            <span className="badge badge-success"><Check size={12} /> {t('Configured')}</span>
            <dl className="adm-mail-facts">
              <dt>{t('Sender')}</dt>
              <dd>{m.from}</dd>
              <dt>{t('Mail server')}</dt>
              <dd>{m.server}</dd>
              <dt>{t('Sent in the last 24 hours')}</dt>
              <dd>{nf.format(m.sentLastDay)}</dd>
              <dt>{t('Waiting to be sent')}</dt>
              <dd>{nf.format(m.pending)}</dd>
              {m.failed > 0 && (
                <>
                  <dt>{t('Gave up (last 7 days)')}</dt>
                  <dd>{nf.format(m.failed)}</dd>
                </>
              )}
            </dl>
            {m.lastError && (
              <p className="error-text small adm-mail-error">
                {t('Last error: {error}', { error: m.lastError })}{m.lastErrorAt && <span className="faint"> · {ago(m.lastErrorAt)}</span>}
              </p>
            )}
          </>
        ) : (
          <>
            <span className="badge badge-warning">{t('Not configured')}</span>
            <p className="small muted">
              {t('Set TASKCRAFT_SMTP_URL (and TASKCRAFT_MAIL_FROM for the sender) to e-mail invitations, password-reset links and notifications. Until then, you pass invitation and reset links on yourself.')}
            </p>
          </>
        ))}
      </div>
      <div className="adm-card-foot">
        {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
        {m?.enabled && me.user?.email && <span className="faint small">{t('Goes to {email}', { email: me.user.email })}</span>}
        <button type="button" className="btn" disabled={busy || !m?.enabled} onClick={sendTest}><Send size={14} /> {busy ? t('Sending…') : t('Send test e-mail')}</button>
      </div>
    </section>
  )
}

function Stat({ icon, value, label }: { icon: ReactNode; value: string | undefined; label: string }) {
  return (
    <div className="adm-stat">
      <span className="adm-stat-icon">{icon}</span>
      <div>
        <div className="adm-stat-value">{value ?? '–'}</div>
        <div className="adm-stat-label">{label}</div>
      </div>
    </div>
  )
}

const HEX = /^#[0-9a-fA-F]{6}$/

function WorkspaceForm({ me }: { me: Me }) {
  const ws = me.workspace!
  const qc = useQueryClient()
  const toast = useToast()
  const [name, setName] = useState(ws.name)
  const [accent, setAccent] = useState(ws.accentColor ?? '')
  const [lang, setLang] = useState(ws.defaultLanguage ?? '')
  const [weekStart, setWeekStart] = useState<'monday' | 'sunday'>(ws.weekStart === 'sunday' ? 'sunday' : 'monday')
  const [tz, setTz] = useState(ws.timeZone ?? '')
  const [dateFormat, setDateFormat] = useState<string>(ws.dateFormat ?? '')
  const [projectCreationOverride, setProjectCreationOverride] = useState<boolean | null>(null)
  const zones = useMemo(() => timeZones(ws.timeZone ?? ''), [ws.timeZone])
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const accentOk = !accent || HEX.test(accent)
  const projectCreationRestricted = me.adminOnlyProjectCreation ?? false
  const adminOnlyProjectCreation = projectCreationOverride ?? projectCreationRestricted
  const projectCreationChanged = adminOnlyProjectCreation !== projectCreationRestricted
  const dirty =
    name.trim() !== ws.name || accent !== (ws.accentColor ?? '') || lang !== (ws.defaultLanguage ?? '') || weekStart !== (ws.weekStart === 'sunday' ? 'sunday' : 'monday') ||
    tz !== (ws.timeZone ?? '') || dateFormat !== (ws.dateFormat ?? '') || projectCreationChanged
  const save = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return setErr(t('The workspace needs a name.'))
    if (!accentOk) return setErr(t('The accent colour looks like #4f6bed.'))
    setBusy(true)
    setErr('')
    try {
      await api.put('/admin/workspace', {
        name: name.trim(), accentColor: accent ? accent.toLowerCase() : null, defaultLanguage: lang || null, weekStart, timeZone: tz || null, dateFormat: dateFormat || null,
        ...(projectCreationChanged ? { adminOnlyProjectCreation } : {}),
      })
      await Promise.all([qc.invalidateQueries({ queryKey: ['me'] }), qc.invalidateQueries({ queryKey: ['setup'] })])
      setProjectCreationOverride(null)
      toast(t('Workspace settings saved'))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="adm-card" onSubmit={save}>
      <div className="adm-card-head">
        <h2>{t('Workspace')}</h2>
        <p className="small muted">{t('Name, colour and defaults for everyone in the workspace.')}</p>
      </div>
      <div className="adm-card-body adm-ws-grid">
        <div className="field">
          <label htmlFor="adm-ws-name">{t('Workspace name')}</label>
          <input id="adm-ws-name" className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} />
        </div>
        <div className="field">
          <label htmlFor="adm-ws-accent">{t('Accent colour')}</label>
          <div className="adm-accent">
            <input type="color" className="adm-color" value={HEX.test(accent) ? accent : PROJECT_COLORS[0]} onChange={(e) => setAccent(e.target.value)} aria-label={t('Pick a colour')} />
            <input id="adm-ws-accent" className={`input adm-hex ${accentOk ? '' : 'adm-invalid'}`} value={accent} onChange={(e) => setAccent(e.target.value.trim())} placeholder={t('Default')} maxLength={7} spellCheck={false} aria-invalid={!accentOk} />
            {accent && <button type="button" className="btn btn-sm btn-ghost" onClick={() => setAccent('')}>{t('Use default')}</button>}
          </div>
          <div className="swatches adm-swatches">
            {PROJECT_COLORS.map((c) => (
              <button key={c} type="button" className={`swatch ${c === accent.toLowerCase() ? 'on' : ''}`} style={{ background: c }} aria-label={c} aria-pressed={c === accent.toLowerCase()} onClick={() => setAccent(c)} />
            ))}
          </div>
          <span className="field-hint">{t('Leave empty for the built-in colour.')}</span>
        </div>
        <div className="field">
          <label htmlFor="adm-ws-lang">{t('Default language')}</label>
          <select id="adm-ws-lang" className="select" value={lang} onChange={(e) => setLang(e.target.value)}>
            <option value="">{t('Each person’s browser language')}</option>
            {AVAILABLE.map((l) => <option key={l.code} value={l.code} lang={l.code}>{l.name}</option>)}
            {lang && !AVAILABLE.some((l) => l.code === lang) && <option value={lang}>{LANGUAGES.find((l) => l.code === lang)?.name ?? lang}</option>}
          </select>
          <span className="field-hint">{t('People can still pick their own language in their profile. Search understands word forms in this language (English when none is set).')}</span>
        </div>
        <div className="field">
          <span className="field-label" id="adm-ws-week">{t('Weeks start on')}</span>
          <div className="seg adm-seg" role="radiogroup" aria-labelledby="adm-ws-week">
            <button type="button" role="radio" aria-checked={weekStart === 'monday'} className={weekStart === 'monday' ? 'active' : ''} onClick={() => setWeekStart('monday')}>{t('Monday')}</button>
            <button type="button" role="radio" aria-checked={weekStart === 'sunday'} className={weekStart === 'sunday' ? 'active' : ''} onClick={() => setWeekStart('sunday')}>{t('Sunday')}</button>
          </div>
          <span className="field-hint">{t('Used by calendars and timesheets.')}</span>
        </div>
        <div className="field">
          <label htmlFor="adm-ws-tz">{t('Default time zone')}</label>
          <select id="adm-ws-tz" className="select" value={tz} onChange={(e) => setTz(e.target.value)}>
            <option value="">{t('Each person’s browser time zone')}</option>
            {zones.map((z) => <option key={z} value={z}>{z.replace(/_/g, ' ')}</option>)}
          </select>
          <span className="field-hint">{tz ? t('Local time there: {time}', { time: nowIn(tz) }) : t('For people who haven’t picked one in their profile: times on screen, digests at 8:00.')}</span>
        </div>
        <div className="field">
          <label htmlFor="adm-ws-date">{t('Date format')}</label>
          <select id="adm-ws-date" className="select" value={dateFormat} onChange={(e) => setDateFormat(e.target.value)}>
            <option value="">{t('As the language writes them')}</option>
            <option value="dmy">{t('Day month year (13 Nov 2026, 14:30)')}</option>
            <option value="mdy">{t('Month day year (Nov 13, 2026, 2:30 PM)')}</option>
            <option value="ymd">{t('Year-month-day (2026-11-13 14:30)')}</option>
          </select>
        </div>
        <div className="field">
          <label className="row small">
            <input type="checkbox" checked={adminOnlyProjectCreation} onChange={(e) => setProjectCreationOverride(e.target.checked === projectCreationRestricted ? null : e.target.checked)} />
            {t('Only workspace admins can create or clone projects')}
          </label>
        </div>
      </div>
      <div className="adm-card-foot">
        {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>{t('Save changes')}</button>
      </div>
    </form>
  )
}

/** The logo in the top bar instead of TaskCraft's mark. */
function LogoCard({ me }: { me: Me }) {
  const qc = useQueryClient()
  const toast = useToast()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const logo = me.workspace?.logo
  const upload = async (f: File | undefined) => {
    if (!f) return
    setErr('')
    if (!/^image\/(png|jpeg|gif|webp)$/.test(f.type)) return setErr(t('Choose a PNG, JPEG, GIF or WebP image.'))
    if (f.size > 512 * 1024) return setErr(t('The logo is 512 KB at most.'))
    setBusy(true)
    try {
      const r = await fetch('/api/admin/workspace/logo', { method: 'PUT', headers: { 'x-taskcraft': '1', 'content-type': f.type }, body: f })
      if (!r.ok) throw new Error((await r.json().catch(() => null))?.message ?? r.statusText)
      await Promise.all([qc.invalidateQueries({ queryKey: ['me'] }), qc.invalidateQueries({ queryKey: ['setup'] })])
      toast(t('Logo saved'))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const remove = async () => {
    setBusy(true)
    try {
      await api.del('/admin/workspace/logo')
      await Promise.all([qc.invalidateQueries({ queryKey: ['me'] }), qc.invalidateQueries({ queryKey: ['setup'] })])
      toast(t('Logo removed'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="adm-card">
      <div className="adm-card-head">
        <h2>{t('Logo')}</h2>
        <p className="small muted">{t('Shown in the top bar next to the workspace’s name. A PNG, JPEG, GIF or WebP image up to 512 KB, best square.')}</p>
      </div>
      <div className="adm-card-body adm-logo">
        {logo ? <img src={logo} alt={t('The workspace’s logo')} className="adm-logo-img" /> : <Logo name={me.workspace?.name} />}
        <label className="btn">
          <Upload size={14} /> {logo ? t('Choose another image') : t('Choose an image')}
          <input type="file" accept="image/png,image/jpeg,image/gif,image/webp" className="sr-only" disabled={busy} onChange={(e) => { void upload(e.target.files?.[0]); e.target.value = '' }} />
        </label>
        {logo && <button className="btn btn-ghost" disabled={busy} onClick={remove}><Trash size={14} /> {t('Use TaskCraft’s mark')}</button>}
        {err && <span className="error-text" role="alert">{err}</span>}
      </div>
    </div>
  )
}

/** A message at the top of every page, until a moment or until it's taken down. */
function AnnouncementForm({ me }: { me: Me }) {
  const qc = useQueryClient()
  const toast = useToast()
  const a = me.workspace?.announcement
  const [text, setText] = useState(a?.text ?? '')
  const [tone, setTone] = useState<'info' | 'warning'>(a?.tone ?? 'info')
  const [until, setUntil] = useState(a?.until ? toLocalInput(a.until) : '')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await api.put('/admin/workspace', { announcement: text.trim() ? { text: text.trim(), tone, until: until ? new Date(until).toISOString() : null } : null })
      await qc.invalidateQueries({ queryKey: ['me'] })
      toast(text.trim() ? t('Announcement published') : t('Announcement taken down'))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  const takeDown = async () => {
    setText('')
    setBusy(true)
    try {
      await api.put('/admin/workspace', { announcement: null })
      await qc.invalidateQueries({ queryKey: ['me'] })
      toast(t('Announcement taken down'))
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="adm-card" onSubmit={save}>
      <div className="adm-card-head">
        <h2>{t('Announcement')}</h2>
        <p className="small muted">{t('A message at the top of every page for everyone, e.g. planned maintenance. People can close it; a new one shows again.')}</p>
      </div>
      <div className="adm-card-body">
        <div className="field">
          <label htmlFor="adm-ann-text">{t('Message')}</label>
          <textarea id="adm-ann-text" className="input" rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
        </div>
        <div className="adm-ws-grid">
          <div className="field">
            <span className="field-label" id="adm-ann-tone">{t('Kind')}</span>
            <div className="seg adm-seg" role="radiogroup" aria-labelledby="adm-ann-tone">
              <button type="button" role="radio" aria-checked={tone === 'info'} className={tone === 'info' ? 'active' : ''} onClick={() => setTone('info')}>{t('Information')}</button>
              <button type="button" role="radio" aria-checked={tone === 'warning'} className={tone === 'warning' ? 'active' : ''} onClick={() => setTone('warning')}>{t('Warning')}</button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="adm-ann-until">{t('Shown until')}</label>
            <input id="adm-ann-until" type="datetime-local" className="input" value={until} onChange={(e) => setUntil(e.target.value)} />
            <span className="field-hint">{t('Empty: until you take it down.')}</span>
          </div>
        </div>
      </div>
      <div className="adm-card-foot">
        {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
        {a && <button type="button" className="btn" disabled={busy} onClick={takeDown}>{t('Take down')}</button>}
        <button type="submit" className="btn btn-primary" disabled={busy || !text.trim()}>{a ? t('Publish again') : t('Publish')}</button>
      </div>
    </form>
  )
}

function toLocalInput(iso: string): string {
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}

/** How the server reaches its AI model, in a sentence for administrators. */
function aiSetupText(me: Me): string {
  const s = me.workspace?.aiSetup
  if (!s) return t('Not set up on this server: see TASKCRAFT_AI_PROVIDER in the documentation.')
  if (s.local) return t('Set up with {model}, running in your own network: nothing leaves it.', { model: s.model })
  return s.provider === 'anthropic'
    ? t('Set up with {model} through the Anthropic API.', { model: s.model })
    : t('Set up with {model} on an OpenAI-compatible service outside your network.', { model: s.model })
}

/** Parts of TaskCraft the workspace doesn't use. */
function FeaturesForm({ me }: { me: Me }) {
  const qc = useQueryClient()
  const toast = useToast()
  const FEATURES: { id: Feature; label: () => string; hint: () => string }[] = [
    { id: 'timeTracking', label: () => t('Time tracking'), hint: () => t('Time logs, the timesheet and the time report. Estimates stay.') },
    { id: 'votes', label: () => t('Votes'), hint: () => t('People vote for issues they want.') },
    { id: 'portal', label: () => t('Service desk portal'), hint: () => t('Request forms and the portal where requesters follow their requests. E-mail in keeps working.') },
    { id: 'automation', label: () => t('Automation'), hint: () => t('Rules that act on changes and on schedules. Existing rules are kept, but don’t run.') },
    { id: 'sharing', label: () => t('Sharing with links'), hint: () => t('Read-only pages projects share by link (status pages, roadmaps). Turned off, every link stops working.') },
    { id: 'calendarFeeds', label: () => t('Calendar feeds'), hint: () => t('Secret addresses calendar apps subscribe to (due dates, sprints, releases). Turned off, every feed stops.') },
    { id: 'tests', label: () => t('Test management'), hint: () => t('Test cases, test plans and test runs in projects, with coverage of issues and release readiness.') },
    { id: 'assets', label: () => t('Asset inventory'), hint: () => t('Devices, services and other things issues are about, in sets with their own permissions.') },
    { id: 'agents', label: () => t('AI coding agents'), hint: () => t('Agents that prepare pull requests for issues assigned to them. Turned off, no agent starts and runners get no work.') },
    { id: 'ai', label: () => t('AI assistance'), hint: () => `${t('Summaries of long threads and searching in plain words. Only what the person asking may read is sent, and only when they ask.')} ${aiSetupText(me)}` },
  ]
  const saved = me.workspace?.features ?? {}
  const [on, setOn] = useState<Record<string, boolean>>(() => Object.fromEntries(FEATURES.map((f) => [f.id, saved[f.id] !== false])))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const dirty = FEATURES.some((f) => on[f.id] !== (saved[f.id] !== false))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await api.put('/admin/workspace', { features: Object.fromEntries(FEATURES.filter((f) => !on[f.id]).map((f) => [f.id, false])) })
      await qc.invalidateQueries({ queryKey: ['me'] })
      toast(t('Features saved'))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="adm-card" onSubmit={save}>
      <div className="adm-card-head">
        <h2>{t('Features')}</h2>
        <p className="small muted">{t('Turn off what the workspace doesn’t use: it disappears for everyone, and the API refuses it.')}</p>
      </div>
      <div className="adm-card-body adm-features">
        {FEATURES.map((f) => (
          <label key={f.id} className="adm-feature">
            <input type="checkbox" checked={on[f.id]} onChange={(e) => setOn((o) => ({ ...o, [f.id]: e.target.checked }))} aria-describedby={`adm-feat-${f.id}`} />
            <span>
              <span className="ps-strong">{f.label()}</span>
              <span className="faint small" id={`adm-feat-${f.id}`}>{f.hint()}</span>
            </span>
          </label>
        ))}
      </div>
      <div className="adm-card-foot">
        {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>{t('Save changes')}</button>
      </div>
    </form>
  )
}

/** How long the trash, the audit log, e-mail logs and read notifications are kept. */
function RetentionForm({ me }: { me: Me }) {
  const qc = useQueryClient()
  const toast = useToast()
  const r = (me.workspace?.retention ?? {}) as Record<string, number | undefined>
  const KEYS = [
    { id: 'trashDays', label: () => t('Deleted issues (the trash)'), hint: () => t('Then they’re gone for good, with their files.') },
    { id: 'auditDays', label: () => t('Audit log'), hint: () => t('Kept for good when empty.') },
    { id: 'mailDays', label: () => t('E-mail logs'), hint: () => t('Sent and received e-mails; without a rule 30 and 90 days.') },
    { id: 'notificationDays', label: () => t('Read notifications'), hint: () => t('Unread ones stay.') },
  ]
  const [v, setV] = useState<Record<string, string>>(() => Object.fromEntries(KEYS.map((k) => [k.id, r[k.id] != null ? String(r[k.id]) : ''])))
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const dirty = KEYS.some((k) => (v[k.id] || '') !== (r[k.id] != null ? String(r[k.id]) : ''))
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const out: Record<string, number | null> = {}
    for (const k of KEYS) {
      const s = v[k.id].trim()
      if (!s) {
        out[k.id] = null
        continue
      }
      const n = Number(s)
      if (!Number.isInteger(n) || n < 1 || n > 3650) return setErr(t('{what}: a number of days from 1 to 3650, or empty to keep everything', { what: k.label() }))
      out[k.id] = n
    }
    setBusy(true)
    setErr('')
    try {
      await api.put('/admin/workspace', { retention: out })
      await qc.invalidateQueries({ queryKey: ['me'] })
      toast(t('Retention rules saved'))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="adm-card" onSubmit={save}>
      <div className="adm-card-head">
        <h2>{t('Retention')}</h2>
        <p className="small muted">{t('How many days things are kept; empty keeps them. Checked once an hour.')}</p>
      </div>
      <div className="adm-card-body adm-ws-grid">
        {KEYS.map((k) => (
          <div className="field" key={k.id}>
            <label htmlFor={`adm-ret-${k.id}`}>{k.label()}</label>
            <input id={`adm-ret-${k.id}`} className="input" inputMode="numeric" value={v[k.id]} placeholder={t('Keep')} aria-describedby={`adm-ret-${k.id}-hint`} onChange={(e) => setV((o) => ({ ...o, [k.id]: e.target.value }))} />
            <span className="field-hint" id={`adm-ret-${k.id}-hint`}>{t('Days.')} {k.hint()}</span>
          </div>
        ))}
      </div>
      <div className="adm-card-foot">
        {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>{t('Save changes')}</button>
      </div>
    </form>
  )
}

/** Which files may be uploaded: blocked endings, a size limit, and whether a virus scanner checks them. */
function UploadsForm({ me }: { me: Me }) {
  const qc = useQueryClient()
  const toast = useToast()
  const u = me.workspace?.uploads ?? {}
  const serverMax = me.workspace?.maxUploadMb ?? 256
  const initialTypes = (u.blockedTypes ?? []).join(', ')
  const initialMax = u.maxMb != null ? String(u.maxMb) : ''
  const [types, setTypes] = useState(initialTypes)
  const [max, setMax] = useState(initialMax)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const dirty = types !== initialTypes || max !== initialMax
  const save = async (e: FormEvent) => {
    e.preventDefault()
    const blockedTypes = types
      .split(/[\s,;]+/)
      .map((x) => x.trim().replace(/^\./, '').toLowerCase())
      .filter(Boolean)
    const bad = blockedTypes.find((x) => !/^[a-z0-9]{1,20}$/.test(x))
    if (bad) return setErr(t('“{ending}” isn’t a file ending; write them like exe, bat, docm', { ending: bad }))
    let maxMb: number | null = null
    if (max.trim()) {
      const n = Number(max.trim())
      if (!Number.isInteger(n) || n < 1 || n > serverMax) return setErr(t('The size limit is a number of megabytes from 1 to {max}, or empty', { max: serverMax }))
      maxMb = n
    }
    setBusy(true)
    setErr('')
    try {
      await api.put('/admin/workspace', { uploads: { blockedTypes, maxMb } })
      await qc.invalidateQueries({ queryKey: ['me'] })
      toast(t('Upload rules saved'))
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <form className="adm-card" onSubmit={save}>
      <div className="adm-card-head">
        <h2>{t('Uploads')}</h2>
        <p className="small muted">{t('For files on issues from the app, the portal and e-mail.')}</p>
      </div>
      <div className="adm-card-body adm-ws-grid">
        <div className="field">
          <label htmlFor="adm-up-types">{t('Blocked file types')}</label>
          <input id="adm-up-types" className="input" value={types} placeholder="exe, bat, cmd, scr, js, vbs" aria-describedby="adm-up-types-hint" onChange={(e) => setTypes(e.target.value)} />
          <span className="field-hint" id="adm-up-types-hint">{t('File endings, separated by commas.')}</span>
        </div>
        <div className="field">
          <label htmlFor="adm-up-max">{t('Largest file')}</label>
          <input id="adm-up-max" className="input" inputMode="numeric" value={max} placeholder={String(serverMax)} aria-describedby="adm-up-max-hint" onChange={(e) => setMax(e.target.value)} />
          <span className="field-hint" id="adm-up-max-hint">{t('Megabytes; at most {max}, the server’s limit.', { max: serverMax })}</span>
        </div>
      </div>
      <div className="adm-card-body adm-card-note">
        <p className="small" role="status">
          {me.workspace?.virusScanning ? t('Every file is checked by a virus scanner before it’s stored.') : t('No virus scanner is set up. The server’s administrator can connect ClamAV with TASKCRAFT_CLAMAV_ADDRESS.')}
        </p>
      </div>
      <div className="adm-card-foot">
        {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
        <button type="submit" className="btn btn-primary" disabled={busy || !dirty}>{t('Save changes')}</button>
      </div>
    </form>
  )
}

// ---- users ----

interface AdminUser {
  id: string
  name: string
  email: string | null
  role: 'owner' | 'admin' | 'member' | 'guest'
  status: 'active' | 'invited' | 'deactivated'
  title: string | null
  createdAt: string
  lastLoginAt: string | null
  /** password and / or single sign-on providers */
  signIn?: SignInMethods | null
  /** removed for good (anonymized; the history stays) */
  removed?: boolean
  photo?: string | null
}

const ROLES: { id: 'admin' | 'member' | 'guest'; label: () => string; desc: () => string }[] = [
  { id: 'admin', label: () => t('Admin'), desc: () => t('Admin of every project; manages people, teams and workspace settings.') },
  { id: 'member', label: () => t('Member'), desc: () => t('Works in projects open to the workspace and the ones they’re added to.') },
  { id: 'guest', label: () => t('Guest'), desc: () => t('Sees only projects they’re added to, and no e-mail addresses.') },
]

const roleName = (r: string) => (r === 'owner' ? t('Owner') : ROLES.find((x) => x.id === r)?.label() ?? r)

function StatusBadge({ status, removed }: { status: AdminUser['status']; removed?: boolean }) {
  if (removed) return <span className="badge">{t('Removed')}</span>
  if (status === 'active') return <span className="badge badge-success">{t('Active')}</span>
  if (status === 'invited') return <span className="badge badge-accent">{t('Invited')}</span>
  return <span className="badge">{t('Deactivated')}</span>
}

function UsersTab({ me }: { me: Me }) {
  const qc = useQueryClient()
  // with sign-in through single sign-on only, passwords (and links to reset them) don't work
  const passwords = useSignInOptions().data?.passwordLogin !== false
  const toast = useToast()
  const users = useQuery({ queryKey: ['admin', 'users'], queryFn: () => api.get<AdminUser[]>('/users') })
  const [q, setQ] = useState('')
  const [status, setStatus] = useState<'all' | AdminUser['status']>('all')
  const [adding, setAdding] = useState(false)
  const [link, setLink] = useState<{ user: AdminUser; url: string; emailed: boolean } | null>(null)
  const [deactivating, setDeactivating] = useState<AdminUser | null>(null)
  const [removing, setRemoving] = useState<AdminUser | null>(null)
  // two-factor authentication: who has it, resetting it
  const enrolled = useTwoFactorPolicy().data?.enrolled
  const [resetting, setResetting] = useState<AdminUser | null>(null)
  const myId = me.user!.id
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['admin', 'users'] })
    qc.invalidateQueries({ queryKey: ['admin', 'stats'] })
    qc.invalidateQueries({ queryKey: ['people'] })
  }
  const patch = async (u: AdminUser, body: Record<string, string>, done: string) => {
    try {
      await api.patch(`/users/${u.id}`, body)
      refresh()
      toast(done)
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const makeLink = async (u: AdminUser) => {
    try {
      const r = await api.post<{ url: string; emailed?: boolean }>(`/users/${u.id}/link`)
      setLink({ user: u, url: r.url, emailed: !!r.emailed })
    } catch (e) {
      toast((e as Error).message)
    }
  }
  const all = users.data ?? []
  const counts = { all: all.length, active: 0, invited: 0, deactivated: 0 }
  for (const u of all) counts[u.status]++
  const needle = q.trim().toLowerCase()
  const list = all.filter((u) => (status === 'all' || u.status === status) && (!needle || `${u.name} ${u.email ?? ''} ${u.title ?? ''}`.toLowerCase().includes(needle)))
  const STATUSES: { id: 'all' | AdminUser['status']; label: string }[] = [
    { id: 'all', label: t('All') },
    { id: 'active', label: t('Active') },
    { id: 'invited', label: t('Invited') },
    { id: 'deactivated', label: t('Deactivated') },
  ]

  return (
    <>
      <div className="adm-toolbar">
        <div className="adm-search">
          <Search size={15} aria-hidden />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Find people…')} aria-label={t('Find people')} />
        </div>
        <div className="adm-chips" role="group" aria-label={t('Filter by status')}>
          {STATUSES.map((s) => (
            <button key={s.id} type="button" className={`chip ${status === s.id ? 'on' : ''}`} aria-pressed={status === s.id} onClick={() => setStatus(s.id)}>
              {s.label} <span className="adm-chip-count">{counts[s.id]}</span>
            </button>
          ))}
        </div>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => setAdding(true)}><UserPlus size={15} /> {t('Add person')}</button>
      </div>
      {users.isLoading && <Loading />}
      {users.error && <ErrorBox error={users.error} />}
      {users.data && list.length === 0 && <Empty icon={<Users size={32} />} title={t('Nobody matches')} />}
      {list.length > 0 && (
        <div className="adm-table-wrap">
          <table className="list adm-table adm-users">
            <thead>
              <tr>
                <th>{t('Person')}</th>
                <th>{t('Role')}</th>
                <th>{t('Status')}</th>
                <th className="adm-hide-sm">{t('Signs in with')}</th>
                <th className="adm-hide-sm">{t('Last signed in')}</th>
                <th><span className="sr-only">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {list.map((u) => {
                const self = u.id === myId
                const locked = u.role === 'owner' || !!u.removed
                return (
                  <tr key={u.id} className={u.status === 'deactivated' ? 'adm-off' : ''}>
                    <td>
                      <div className="adm-person">
                        <Avatar name={u.name} id={u.id} size={30} />
                        <div className="adm-person-text">
                          <div className="adm-person-name">{u.name} {self && <span className="badge">{t('You')}</span>} {enrolled?.includes(u.id) && <span className="badge badge-success" title={t('Two-factor authentication is on')}>{t('2FA')}</span>}</div>
                          <div className="faint small adm-ellipsis">{[u.email, u.title].filter(Boolean).join(' · ')}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      {locked || self ? (
                        <span className="adm-role-fixed" title={u.removed ? t('This person was removed') : locked ? t('The owner can’t be changed') : t('You can’t change your own role')}>{roleName(u.role)}</span>
                      ) : (
                        <PopButton className="btn btn-sm adm-role-btn" label={<>{roleName(u.role)} <ChevronDown size={13} /></>} width={320} title={t('Change role of {name}', { name: u.name })}>
                          {(close) => (
                            <div className="choices-list" role="listbox">
                              {ROLES.map((r) => (
                                <button
                                  key={r.id}
                                  type="button"
                                  role="option"
                                  aria-selected={u.role === r.id}
                                  className={`menu-item ${u.role === r.id ? 'selected' : ''}`}
                                  onClick={() => {
                                    close()
                                    if (r.id !== u.role) patch(u, { role: r.id }, t('{name} is now {role}', { name: u.name, role: r.label() }))
                                  }}
                                >
                                  <span>
                                    <div>{r.label()}</div>
                                    <div className="mi-desc">{r.desc()}</div>
                                  </span>
                                </button>
                              ))}
                            </div>
                          )}
                        </PopButton>
                      )}
                    </td>
                    <td><StatusBadge status={u.status} removed={u.removed} /></td>
                    <td className="small adm-hide-sm"><SignInBadges methods={u.signIn} /></td>
                    <td className="small adm-hide-sm" title={u.lastLoginAt ? dateTime(u.lastLoginAt) : undefined}>
                      {u.lastLoginAt ? ago(u.lastLoginAt) : <span className="faint">{u.status === 'invited' ? t('Not yet') : t('Never')}</span>}
                    </td>
                    <td className="adm-actions">
                      {!u.removed && <PopButton className="icon-btn" label={<Ellipsis size={16} />} title={t('Actions for {name}', { name: u.name })} align="end" width={240}>
                        {(close) => (
                          <div className="choices-list">
                            {(passwords || u.status === 'invited') && (
                              <button type="button" className="menu-item" onClick={() => { close(); makeLink(u) }}>
                                <Link size={15} /> {u.status === 'invited' ? t('New invitation link') : t('Password-reset link')}
                              </button>
                            )}
                            {canResetTwoFactor(me, u, enrolled) && (
                              <button type="button" className="menu-item" onClick={() => { close(); setResetting(u) }}>
                                <ShieldOff size={15} /> {t('Reset two-factor authentication')}
                              </button>
                            )}
                            {!locked && !self && u.status !== 'deactivated' && (
                              <button type="button" className="menu-item danger" onClick={() => { close(); setDeactivating(u) }}>
                                <UserX size={15} /> {t('Deactivate')}
                              </button>
                            )}
                            {!locked && !self && u.status === 'deactivated' && (
                              <button type="button" className="menu-item" onClick={() => { close(); patch(u, { status: 'active' }, t('{name} was reactivated', { name: u.name })) }}>
                                <UserCheck size={15} /> {t('Reactivate')}
                              </button>
                            )}
                            {!self && u.role !== 'owner' && (u.role !== 'admin' || me.user?.role === 'owner') && (
                              <button type="button" className="menu-item danger" onClick={() => { close(); setRemoving(u) }}>
                                <Trash size={15} /> {t('Remove…')}
                              </button>
                            )}
                            {u.photo && (
                              <button
                                className="menu-item"
                                onClick={async () => {
                                  close()
                                  await api.del(`/users/${u.id}/photo`)
                                  await Promise.all([qc.invalidateQueries({ queryKey: ['admin', 'users'] }), qc.invalidateQueries({ queryKey: ['people'] })])
                                  toast(t('Photo removed'))
                                }}
                              >
                                <ImageOff size={15} /> {t('Remove their photo')}
                              </button>
                            )}
                            <a className="menu-item" href={`/api/users/${u.id}/export`} download onClick={() => close()}>
                              <Download size={15} /> {t('Download their data')}
                            </a>
                            <div className="menu-empty adm-menu-note">{t('Joined {date}', { date: shortDate(u.createdAt) })}</div>
                          </div>
                        )}
                      </PopButton>}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      {adding && <AddPerson onClose={() => setAdding(false)} onCreated={refresh} />}
      {link && (
        <Modal title={link.user.status === 'invited' ? t('Invitation link') : t('Password-reset link')} onClose={() => setLink(null)} width={540} footer={<button className="btn btn-primary" onClick={() => setLink(null)}>{t('Done [[close]]')}</button>}>
          <LinkResult name={link.user.name} url={link.url} invite={link.user.status === 'invited'} emailedTo={link.emailed ? link.user.email : null} />
        </Modal>
      )}
      {deactivating && (
        <Confirm
          title={t('Deactivate {name}?', { name: deactivating.name })}
          body={<p>{t('{name} is signed out everywhere and their API tokens are deleted. Their issues and comments stay, and you can reactivate them later.', { name: deactivating.name })}</p>}
          confirmLabel={t('Deactivate')}
          danger
          onClose={() => setDeactivating(null)}
          onConfirm={() => patch(deactivating, { status: 'deactivated' }, t('{name} was deactivated', { name: deactivating.name }))}
        />
      )}
      {removing && (
        <Confirm
          title={t('Remove {name}?', { name: removing.name })}
          body={
            <>
              <p>{t('Their comments, time logs and history stay, shown as “Former user”. Everything personal is deleted: name, e-mail address, password, sign-in methods, notifications, private filters and dashboards. Their open issues become unassigned.')}</p>
              <p><strong>{t('This can’t be undone.')}</strong> {t('To keep the account for later, deactivate it instead.')}</p>
            </>
          }
          confirmLabel={t('Remove')}
          danger
          onClose={() => setRemoving(null)}
          onConfirm={async () => {
            try {
              await api.del(`/users/${removing.id}`)
              refresh()
              toast(t('{name} was removed', { name: removing.name }))
            } catch (e) {
              toast((e as Error).message)
            }
          }}
        />
      )}
      {resetting && <ResetTwoFactor user={resetting} onClose={() => setResetting(null)} />}
    </>
  )
}

function LinkResult({ name, url, invite, emailedTo }: { name: string; url: string; invite: boolean; emailedTo?: string | null }) {
  return (
    <div className="adm-link">
      <p>
        {emailedTo
          ? invite
            ? t('We e-mailed this invitation to {email}. You can also send {name} the link yourself: they choose a password and are signed in.', { name, email: emailedTo })
            : t('We e-mailed this link to {email}. You can also pass it on yourself: it lets {name} choose a new password and signs them out elsewhere.', { name, email: emailedTo })
          : invite
            ? t('TaskCraft doesn’t send e-mail. Send this link to {name} yourself: they choose a password and are signed in.', { name })
            : t('TaskCraft doesn’t send e-mail. Send this link to {name} yourself: it lets them choose a new password and signs them out elsewhere.', { name })}
      </p>
      <CopyField value={url} label={invite ? t('Invitation link') : t('Password-reset link')} />
      <p className="faint small">{t('The link works once and expires in 7 days. Creating a new one replaces it.')}</p>
    </div>
  )
}

function AddPerson({ onClose, onCreated }: { onClose: () => void; onCreated: () => void }) {
  const toast = useToast()
  const passwords = useSignInOptions().data?.passwordLogin !== false
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<'admin' | 'member' | 'guest'>('member')
  const [mode, setMode] = useState<'invite' | 'password'>('invite')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [result, setResult] = useState<{ name: string; url: string; emailedTo: string | null } | null>(null)
  const mail = !!useSetup().data?.mail
  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    if (!name.trim() || !email.trim()) return setErr(t('Name and e-mail address are required.'))
    if (mode === 'password' && password.length < 8) return setErr(t('The password must be at least 8 characters.'))
    setBusy(true)
    setErr('')
    try {
      const r = await api.post<{ id: string; inviteUrl?: string | null; emailed?: boolean }>('/users', { name: name.trim(), email: email.trim(), role, password: mode === 'password' ? password : undefined })
      onCreated()
      if (r.inviteUrl) setResult({ name: name.trim(), url: r.inviteUrl, emailedTo: r.emailed ? email.trim() : null })
      else {
        toast(t('{name} can sign in now', { name: name.trim() }))
        onClose()
      }
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (result) {
    return (
      <Modal title={t('{name} is invited', { name: result.name })} onClose={onClose} width={540} footer={<button className="btn btn-primary" onClick={onClose}>{t('Done [[close]]')}</button>}>
        <LinkResult name={result.name} url={result.url} invite emailedTo={result.emailedTo} />
      </Modal>
    )
  }
  return (
    <Modal
      title={t('Add person')}
      onClose={onClose}
      width={560}
      footer={
        <>
          {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
          <button className="btn" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn-primary" disabled={busy || !name.trim() || !email.trim()} onClick={() => submit()}>{mode === 'invite' ? t('Create invitation') : t('Create account')}</button>
        </>
      }
    >
      <form onSubmit={submit}>
        <div className="adm-grid2">
          <div className="field">
            <label htmlFor="adm-new-name">{t('Name')}</label>
            <input id="adm-new-name" className="input" autoFocus value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" />
          </div>
          <div className="field">
            <label htmlFor="adm-new-email">{t('E-mail address')}</label>
            <input id="adm-new-email" type="email" className="input" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </div>
        </div>
        <div className="field">
          <span className="field-label" id="adm-new-role">{t('Role')}</span>
          <div className="adm-roles" role="radiogroup" aria-labelledby="adm-new-role">
            {ROLES.map((r) => (
              <button key={r.id} type="button" role="radio" aria-checked={role === r.id} className={`template ${role === r.id ? 'on' : ''}`} onClick={() => setRole(r.id)}>
                <strong>{r.label()}</strong>
                <span className="faint small">{r.desc()}</span>
              </button>
            ))}
          </div>
        </div>
        <div className="field">
          <span className="field-label" id="adm-new-mode">{t('Signing in')}</span>
          <div className="seg adm-seg" role="radiogroup" aria-labelledby="adm-new-mode">
            <button type="button" role="radio" aria-checked={mode === 'invite'} className={mode === 'invite' ? 'active' : ''} onClick={() => setMode('invite')}>{t('Invitation link')}</button>
            {passwords && <button type="button" role="radio" aria-checked={mode === 'password'} className={mode === 'password' ? 'active' : ''} onClick={() => setMode('password')}>{t('Set a password now')}</button>}
          </div>
          <span className="field-hint">
            {!passwords
              ? t('They sign in through single sign-on; the invitation link takes them there.')
              : mode === 'invite'
              ? mail
                ? t('They get an e-mail with a link to choose their own password; you see the link too.')
                : t('You get a link to send them; they choose their own password. No e-mail is sent.')
              : t('Tell them the password; they can change it in their profile.')}
          </span>
        </div>
        {mode === 'password' && (
          <div className="field">
            <label htmlFor="adm-new-pw">{t('Password')}</label>
            <input id="adm-new-pw" type="password" className="input" value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="new-password" minLength={8} />
            <span className="field-hint">{t('At least 8 characters.')}</span>
          </div>
        )}
        <button type="submit" hidden />
      </form>
    </Modal>
  )
}

// ---- teams ----

function TeamsTab() {
  const teams = useTeams()
  const people = usePeople()
  const [editing, setEditing] = useState<Team | 'new' | null>(null)
  const [deleting, setDeleting] = useState<Team | null>(null)
  return (
    <>
      <div className="adm-toolbar">
        <p className="small muted adm-intro">{t('Teams group people; projects can give a whole team access at once. Members can create and edit teams, only admins delete them.')}</p>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => setEditing('new')}><Plus size={15} /> {t('New team')}</button>
      </div>
      {teams.isLoading && <Loading />}
      {teams.error && <ErrorBox error={teams.error} />}
      {teams.data && teams.data.length === 0 && <Empty icon={<Users size={32} />} title={t('No teams yet')} />}
      {(teams.data?.length ?? 0) > 0 && (
        <div className="adm-table-wrap">
          <table className="list adm-table">
            <thead>
              <tr>
                <th>{t('Team')}</th>
                <th>{t('Members')}</th>
                <th><span className="sr-only">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {teams.data!.map((tm) => (
                <tr key={tm.id}>
                  <td>
                    <div className="adm-person">
                      <span className="adm-team-swatch" style={{ background: tm.color ?? 'var(--text-faint)' }} aria-hidden />
                      <div className="adm-person-text">
                        <div className="adm-person-name">{tm.name}</div>
                        {tm.description && <div className="faint small adm-ellipsis">{tm.description}</div>}
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="adm-team-members">
                      <TeamMembers team={tm} people={people.data ?? []} max={6} />
                      <span className="faint small">{t('{count} members', { count: tm.memberIds.length })}</span>
                    </div>
                  </td>
                  <td className="adm-actions">
                    <button className="icon-btn" title={t('Edit team')} aria-label={t('Edit team')} onClick={() => setEditing(tm)}><Pencil size={15} /></button>
                    <button className="icon-btn" title={t('Delete team')} aria-label={t('Delete team')} onClick={() => setDeleting(tm)}><Trash size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {editing && <TeamDialog team={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
      {deleting && <DeleteTeam team={deleting} onClose={() => setDeleting(null)} />}
    </>
  )
}

// ---- timers ----

function TimerSettings() {
  const me = useMe()
  const qc = useQueryClient()
  const toast = useToast()
  const cur = me.data?.workspace?.timer ?? { rounding: 1, reminderHours: 8 }
  const save = async (patch: Partial<typeof cur>) => {
    try {
      await api.put('/admin/workspace', { timer: { ...cur, ...patch } })
    } catch (e) {
      toast((e as Error).message)
    } finally {
      qc.invalidateQueries({ queryKey: ['me'] })
    }
  }
  return (
    <div className="row-wrap adm-timer" style={{ gap: 16, margin: '4px 0 14px' }}>
      <label className="row small" style={{ gap: 6 }}>
        {t('Timers round up to')}
        <select className="select input-sm" style={{ width: 'auto' }} value={cur.rounding} onChange={(e) => save({ rounding: Number(e.target.value) })}>
          {[1, 5, 6, 10, 15, 30].map((m) => <option key={m} value={m}>{t('{n} min', { n: m })}</option>)}
        </select>
      </label>
      <label className="row small" style={{ gap: 6 }}>
        {t('Remind people of a timer after')}
        <select className="select input-sm" style={{ width: 'auto' }} value={cur.reminderHours} onChange={(e) => save({ reminderHours: Number(e.target.value) })}>
          <option value={0}>{t('never')}</option>
          {[2, 4, 6, 8, 10, 12].map((h) => <option key={h} value={h}>{t('{n} hours', { n: h })}</option>)}
        </select>
      </label>
      <span className="faint small">{t('A timer stops by itself after 24 hours; its time waits as a draft.')}</span>
    </div>
  )
}

// ---- link types ----

function LinkTypesTab() {
  const qc = useQueryClient()
  const toast = useToast()
  const list = useLinkTypes()
  const [outward, setOutward] = useState('')
  const [inward, setInward] = useState('')
  const [dependency, setDependency] = useState(false)
  const [deleting, setDeleting] = useState<LinkType | null>(null)
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      qc.invalidateQueries({ queryKey: ['link-types'] })
    }
  }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!outward.trim()) return
    await run(() => api.post('/link-types', { outward: outward.trim(), inward: inward.trim() || undefined, dependency }))
    setOutward('')
    setInward('')
    setDependency(false)
  }
  const rename = (lt: LinkType, field: 'outward' | 'inward', value: string) => {
    const v = value.trim()
    if (!v || v === linkTypeLabel(lt, field === 'outward')) return
    run(() => api.patch(`/link-types/${encodeURIComponent(lt.key)}`, { [field]: v }))
  }
  return (
    <>
      <div className="adm-toolbar">
        <p className="small muted adm-intro">
          {t('Link types say how two issues belong together. Each reads one way from the first issue and the other way from the second one — “causes” and “is caused by”. Types marked as a dependency work like “blocks”: the second issue counts as blocked while the first one is open, and the timeline draws an arrow.')}
        </p>
      </div>
      {list.isLoading && <Loading />}
      {list.error && <ErrorBox error={list.error} />}
      {list.data && (
        <div className="adm-table-wrap">
          <table className="list adm-table">
            <thead>
              <tr>
                <th>{t('From the first issue')}</th>
                <th>{t('From the second issue')}</th>
                <th>{t('Dependency')}</th>
                <th>{t('Links')}</th>
                <th><span className="sr-only">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((lt) => (
                <tr key={`${lt.key}:${lt.outward}:${lt.inward}`}>
                  <td>
                    <input
                      className="input input-sm adm-cat-name"
                      defaultValue={linkTypeLabel(lt, true)}
                      aria-label={t('Name of {name}', { name: linkTypeLabel(lt, true) })}
                      onBlur={(e) => rename(lt, 'outward', e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    />
                    {lt.builtin && <span className="badge" style={{ marginInlineStart: 8 }}>{t('Built in')}</span>}
                  </td>
                  <td>
                    <input
                      className="input input-sm adm-cat-name"
                      defaultValue={linkTypeLabel(lt, false)}
                      aria-label={t('Reverse name of {name}', { name: linkTypeLabel(lt, true) })}
                      onBlur={(e) => rename(lt, 'inward', e.target.value)}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    />
                  </td>
                  <td>
                    <Switch
                      checked={lt.dependency}
                      disabled={lt.builtin}
                      label={lt.builtin ? t('Built-in types stay as they are') : t('{name} is a dependency', { name: lt.outward })}
                      onChange={(on) => run(() => api.patch(`/link-types/${encodeURIComponent(lt.key)}`, { dependency: on }))}
                    />
                  </td>
                  <td className="faint small">{lt.linkCount}</td>
                  <td className="adm-actions">
                    {lt.builtin && lt.renamed && (
                      <button className="icon-btn" title={t('Use the original names again')} aria-label={t('Reset the names of {name}', { name: lt.outward })} onClick={() => run(() => api.del(`/link-types/${encodeURIComponent(lt.key)}`))}>
                        <RotateCcw size={15} />
                      </button>
                    )}
                    {!lt.builtin && (
                      <button className="icon-btn" title={t('Delete')} aria-label={t('Delete {name}', { name: lt.outward })} onClick={() => setDeleting(lt)}><Trash size={15} /></button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form className="row-wrap adm-cat-add" onSubmit={add}>
        <input className="input input-sm" placeholder={t('Name, like causes')} aria-label={t('How the new type reads from the first issue')} value={outward} onChange={(e) => setOutward(e.target.value)} />
        <input className="input input-sm" placeholder={t('Reverse, like is caused by')} aria-label={t('How it reads from the second issue (empty: the same)')} value={inward} onChange={(e) => setInward(e.target.value)} />
        <label className="row small" style={{ gap: 6 }}>
          <input type="checkbox" checked={dependency} onChange={(e) => setDependency(e.target.checked)} /> {t('Dependency')}
        </label>
        <button className="btn btn-sm btn-primary" type="submit" disabled={!outward.trim()}><Plus size={14} /> {t('Add link type')}</button>
      </form>
      {deleting && <DeleteLinkType type={deleting} types={list.data ?? []} onDone={() => qc.invalidateQueries({ queryKey: ['link-types'] })} onClose={() => setDeleting(null)} />}
    </>
  )
}

function DeleteLinkType({ type, types, onDone, onClose }: { type: LinkType; types: LinkType[]; onDone: () => void; onClose: () => void }) {
  const toast = useToast()
  const others = types.filter((x) => x.key !== type.key)
  const [to, setTo] = useState('relates')
  return (
    <Confirm
      title={t('Delete link type {name}?', { name: type.outward })}
      body={
        type.linkCount ? (
          <>
            <p>{t('{count} links have this type. They get another one:', { count: type.linkCount })}</p>
            <select className="select" value={to} onChange={(e) => setTo(e.target.value)} aria-label={t('Type the links get')}>
              {others.map((x) => <option key={x.key} value={x.key}>{linkTypeLabel(x, true)}</option>)}
            </select>
          </>
        ) : (
          <p>{t('No issues are linked with it.')}</p>
        )
      }
      confirmLabel={t('Delete link type')}
      danger
      onConfirm={async () => {
        try {
          await api.del(`/link-types/${encodeURIComponent(type.key)}${type.linkCount ? `?replaceWith=${encodeURIComponent(to)}` : ''}`)
          onDone()
        } catch (e) {
          toast((e as Error).message)
        }
      }}
      onClose={onClose}
    />
  )
}

// ---- time tracking ----

function TimeTab() {
  const qc = useQueryClient()
  const toast = useToast()
  const list = useQuery({ queryKey: ['time-categories'], queryFn: () => api.get<TimeCategory[]>('/time-categories') })
  const [name, setName] = useState('')
  const [billable, setBillable] = useState(false)
  const [deleting, setDeleting] = useState<TimeCategory | null>(null)
  const run = async (fn: () => Promise<unknown>) => {
    try {
      await fn()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      qc.invalidateQueries({ queryKey: ['time-categories'] })
    }
  }
  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (!name.trim()) return
    await run(() => api.post('/time-categories', { name: name.trim(), billable }))
    setName('')
    setBillable(false)
  }
  return (
    <>
      <div className="adm-toolbar">
        <p className="small muted adm-intro">{t('Time categories say what time is spent on — like Development, Meetings or Support — and whether such time is billable unless the person logging it says otherwise. They show up when logging time and in the time report.')}</p>
      </div>
      <TimerSettings />
      <BillingSettings />
      {list.isLoading && <Loading />}
      {list.error && <ErrorBox error={list.error} />}
      {list.data && list.data.length === 0 && <Empty icon={<Clock size={32} />} title={t('No time categories yet')} />}
      {(list.data?.length ?? 0) > 0 && (
        <div className="adm-table-wrap">
          <table className="list adm-table">
            <thead>
              <tr>
                <th>{t('Category')}</th>
                <th>{t('Billable by default')}</th>
                <th>{t('Time logs')}</th>
                <th><span className="sr-only">{t('Actions')}</span></th>
              </tr>
            </thead>
            <tbody>
              {list.data!.map((c) => (
                <tr key={c.id} className={c.archived ? 'adm-archived' : undefined}>
                  <td>
                    <input
                      className="input input-sm adm-cat-name"
                      defaultValue={c.name}
                      aria-label={t('Name of {name}', { name: c.name })}
                      onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== c.name && run(() => api.patch(`/time-categories/${c.id}`, { name: e.target.value.trim() }))}
                      onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
                    />
                    {c.archived && <span className="badge" style={{ marginInlineStart: 8 }}>{t('Archived')}</span>}
                  </td>
                  <td><Switch checked={c.billable} label={t('{name} is billable by default', { name: c.name })} onChange={(on) => run(() => api.patch(`/time-categories/${c.id}`, { billable: on }))} /></td>
                  <td className="faint small">{c.logCount}</td>
                  <td className="adm-actions">
                    <button
                      className="icon-btn"
                      title={c.archived ? t('Offer it again') : t('Archive: keep it for time already logged, don’t offer it any more')}
                      aria-label={c.archived ? t('Restore {name}', { name: c.name }) : t('Archive {name}', { name: c.name })}
                      onClick={() => run(() => api.patch(`/time-categories/${c.id}`, { archived: !c.archived }))}
                    >
                      {c.archived ? <ArchiveRestore size={15} /> : <Archive size={15} />}
                    </button>
                    <button className="icon-btn" title={t('Delete')} aria-label={t('Delete {name}', { name: c.name })} onClick={() => setDeleting(c)}><Trash size={15} /></button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <form className="row-wrap adm-cat-add" onSubmit={add}>
        <input className="input input-sm" placeholder={t('New category, like Development')} aria-label={t('New category name')} value={name} onChange={(e) => setName(e.target.value)} />
        <label className="row small" style={{ gap: 6 }}>
          <input type="checkbox" checked={billable} onChange={(e) => setBillable(e.target.checked)} /> {t('Billable by default')}
        </label>
        <button className="btn btn-sm btn-primary" type="submit" disabled={!name.trim()}><Plus size={14} /> {t('Add category')}</button>
      </form>
      {deleting && (
        <Confirm
          title={t('Delete time category {name}?', { name: deleting.name })}
          body={<p>{deleting.logCount ? t('{count} time logs lose the category (they stay billable or not as they are). Archiving keeps it for them instead.', { count: deleting.logCount }) : t('No time is logged with it.')}</p>}
          confirmLabel={t('Delete category')}
          danger
          onConfirm={() => run(() => api.del(`/time-categories/${deleting.id}`))}
          onClose={() => setDeleting(null)}
        />
      )}
    </>
  )
}

// ---- webhooks ----

interface Hook {
  id: string
  projectId: string | null
  projectKey: string | null
  url: string
  events: string[]
  active: boolean
  lastStatus: number | null
  lastError: string | null
  lastSentAt: string | null
  /** json: the signed event; else a readable message for a chat channel */
  format?: string
}

/** What a webhook sends: the signed event, or a chat channel's message. */
const FORMATS: { id: string; label: () => string }[] = [
  { id: 'json', label: () => t('JSON event (signed)') },
  { id: 'slack', label: () => t('Chat message: Slack and compatible (Mattermost, …)') },
  { id: 'teams', label: () => t('Chat message: Microsoft Teams') },
  { id: 'google-chat', label: () => t('Chat message: Google Chat') },
]
const formatLabel = (f?: string) => FORMATS.find((x) => x.id === (f ?? 'json'))?.label() ?? f ?? ''

function FormatSelect({ value, onChange }: { value: string; onChange: (f: string) => void }) {
  return (
    <div className="field">
      <label htmlFor="adm-hook-format">{t('Sends')}</label>
      <select id="adm-hook-format" className="select" value={value} onChange={(e) => onChange(e.target.value)} aria-describedby="adm-hook-format-hint">
        {FORMATS.map((f) => <option key={f.id} value={f.id}>{f.label()}</option>)}
      </select>
      <span className="field-hint" id="adm-hook-format-hint">
        {value === 'json'
          ? t('The event as JSON, for your own services.')
          : t('A readable message in the workspace’s language, for a channel’s incoming-webhook address. Nothing is posted about private issues or restricted comments.')}
      </span>
    </div>
  )
}

const EVENT_LABELS: Record<string, () => string> = {
  'issue.created': () => t('Issue created'),
  'issue.updated': () => t('Issue updated'),
  'issue.deleted': () => t('Issue deleted'),
  'comment.created': () => t('Comment added'),
  'sprint.started': () => t('Sprint started'),
  'sprint.completed': () => t('Sprint completed'),
  'version.released': () => t('Version released'),
}
const eventLabel = (e: string) => EVENT_LABELS[e]?.() ?? e
const allEvents = (ev: string[]) => ev.length === 0 || ev.includes('*')

function EventPicker({ events, value, onChange }: { events: string[]; value: string[]; onChange: (v: string[]) => void }) {
  const all = allEvents(value)
  return (
    <div className="adm-events">
      <label className="adm-event adm-event-all">
        <input type="checkbox" checked={all} onChange={(e) => onChange(e.target.checked ? ['*'] : [])} />
        <span><strong>{t('All events')}</strong> <span className="faint small">{t('including ones added in later versions')}</span></span>
      </label>
      {events.map((ev) => (
        <label key={ev} className={`adm-event ${all ? 'adm-dim' : ''}`}>
          <input
            type="checkbox"
            disabled={all}
            checked={all || value.includes(ev)}
            onChange={(e) => onChange(e.target.checked ? [...value.filter((x) => x !== '*'), ev] : value.filter((x) => x !== ev))}
          />
          <span>{eventLabel(ev)}</span>
          <code className="adm-event-code">{ev}</code>
        </label>
      ))}
    </div>
  )
}

function SignatureHelp() {
  return (
    <div className="adm-sig small">
      <p>
        {t('Each delivery is a JSON POST with an X-TaskCraft-Event header and a signature: the HMAC-SHA256 of the raw request body, keyed with the secret.')}
      </p>
      <pre className="st-code">{`X-TaskCraft-Signature: sha256=<hex HMAC-SHA256(secret, body)>\n\n// Node.js\nconst expected = 'sha256=' + crypto.createHmac('sha256', secret).update(rawBody).digest('hex')\ncrypto.timingSafeEqual(Buffer.from(expected), Buffer.from(header))`}</pre>
    </div>
  )
}

function WebhooksTab() {
  const qc = useQueryClient()
  const toast = useToast()
  const hooks = useQuery({ queryKey: ['admin', 'webhooks'], queryFn: () => api.get<{ events: string[]; webhooks: Hook[] }>('/admin/webhooks') })
  const [adding, setAdding] = useState(false)
  const [editing, setEditing] = useState<Hook | null>(null)
  const [deleting, setDeleting] = useState<Hook | null>(null)
  const [testing, setTesting] = useState<string | null>(null)
  const [tests, setTests] = useState<Record<string, { ok: boolean; status?: number; error?: string }>>({})
  const refresh = () => qc.invalidateQueries({ queryKey: ['admin', 'webhooks'] })
  const events = hooks.data?.events ?? []
  const list = hooks.data?.webhooks ?? []
  const test = async (h: Hook) => {
    setTesting(h.id)
    try {
      const r = await api.post<{ ok: boolean; status?: number; error?: string }>(`/admin/webhooks/${h.id}/test`)
      setTests((m) => ({ ...m, [h.id]: r }))
      toast(r.ok ? t('Test delivered (HTTP {status})', { status: r.status ?? '' }) : t('Test failed: {error}', { error: r.error ?? '' }))
      refresh()
    } catch (e) {
      toast((e as Error).message)
    } finally {
      setTesting(null)
    }
  }
  const setActive = async (h: Hook, active: boolean) => {
    qc.setQueryData<{ events: string[]; webhooks: Hook[] }>(['admin', 'webhooks'], (d) => d && { ...d, webhooks: d.webhooks.map((x) => (x.id === h.id ? { ...x, active } : x)) })
    try {
      await api.patch(`/admin/webhooks/${h.id}`, { active })
    } catch (e) {
      toast((e as Error).message)
    }
    refresh()
  }
  return (
    <>
      <div className="adm-toolbar">
        <p className="small muted adm-intro">
          {t('Webhooks send a signed JSON POST to another service when issues, comments, sprints or versions change. Failed deliveries are retried.')}
        </p>
        <span className="spacer" />
        <button className="btn btn-primary" onClick={() => setAdding(true)}><Plus size={15} /> {t('Add webhook')}</button>
      </div>
      {hooks.isLoading && <Loading />}
      {hooks.error && <ErrorBox error={hooks.error} />}
      {hooks.data && list.length === 0 && (
        <Empty icon={<Webhook size={32} />} title={t('No webhooks yet')}>{t('Connect chat tools, CI or your own services to what happens in TaskCraft.')}</Empty>
      )}
      <div className="adm-hooks">
        {list.map((h) => {
          const res = tests[h.id]
          const failed = !!h.lastError || (h.lastStatus != null && (h.lastStatus < 200 || h.lastStatus >= 300))
          return (
            <div key={h.id} className={`adm-hook ${h.active ? '' : 'adm-off'}`}>
              <div className="adm-hook-head">
                <Switch checked={h.active} onChange={(on) => setActive(h, on)} label={h.active ? t('Active: switch off') : t('Paused: switch on')} />
                <span className="adm-hook-url" title={h.url}>{h.url}</span>
                <span className={`badge ${h.projectKey ? 'badge-accent' : ''}`}>{h.projectKey ? h.projectKey : t('All projects')}</span>
                {h.format && h.format !== 'json' && <span className="badge" title={formatLabel(h.format)}>{t('Chat')}</span>}
                {!h.active && <span className="badge badge-warning">{t('Paused')}</span>}
              </div>
              <div className="adm-hook-events">
                {allEvents(h.events) ? <span className="label-chip">{t('All events')}</span> : h.events.map((ev) => <span key={ev} className="label-chip" title={ev}>{eventLabel(ev)}</span>)}
              </div>
              <div className="adm-hook-foot">
                <span className={`small ${failed ? 'adm-bad' : h.lastSentAt ? 'adm-good' : 'faint'}`}>
                  {h.lastSentAt
                    ? failed
                      ? t('Last delivery failed {when}: {error}', { when: ago(h.lastSentAt), error: h.lastError ?? `HTTP ${h.lastStatus}` })
                      : t('Last delivered {when} (HTTP {status})', { when: ago(h.lastSentAt), status: h.lastStatus ?? '' })
                    : t('Nothing delivered yet')}
                </span>
                {res && (
                  <span className={`small ${res.ok ? 'adm-good' : 'adm-bad'}`} role="status">
                    {res.ok ? t('Test: HTTP {status}', { status: res.status ?? '' }) : t('Test failed: {error}', { error: res.error ?? '' })}
                  </span>
                )}
                <span className="spacer" />
                <button className="btn btn-sm" disabled={testing === h.id} onClick={() => test(h)}><Send size={13} /> {testing === h.id ? t('Sending…') : t('Send test')}</button>
                <button className="btn btn-sm" onClick={() => setEditing(h)}><Pencil size={13} /> {t('Events')}</button>
                <button className="icon-btn icon-btn-sm" title={t('Delete webhook')} aria-label={t('Delete webhook')} onClick={() => setDeleting(h)}><Trash size={14} /></button>
              </div>
            </div>
          )
        })}
      </div>
      {list.length > 0 && (
        <details className="adm-details">
          <summary>{t('Verifying deliveries')}</summary>
          <SignatureHelp />
        </details>
      )}
      {adding && <AddWebhook events={events} onClose={() => setAdding(false)} onCreated={refresh} />}
      {editing && <EditWebhook hook={editing} events={events} onClose={() => setEditing(null)} onSaved={refresh} />}
      {deleting && (
        <Confirm
          title={t('Delete this webhook?')}
          body={<p>{t('{url} stops receiving events.', { url: deleting.url })}</p>}
          confirmLabel={t('Delete webhook')}
          danger
          onClose={() => setDeleting(null)}
          onConfirm={async () => {
            try {
              await api.del(`/admin/webhooks/${deleting.id}`)
              refresh()
            } catch (e) {
              toast((e as Error).message)
            }
          }}
        />
      )}
    </>
  )
}

function AddWebhook({ events, onClose, onCreated }: { events: string[]; onClose: () => void; onCreated: () => void }) {
  const projects = useProjects()
  const [url, setUrl] = useState('')
  const [project, setProject] = useState('')
  const [chosen, setChosen] = useState<string[]>(['*'])
  const [secret, setSecret] = useState('')
  const [format, setFormat] = useState('json')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const [created, setCreated] = useState<string | null>(null)
  const adminProjects = (projects.data ?? []).filter((p) => p.role === 'admin' && !p.archivedAt)
  const submit = async () => {
    if (!/^https?:\/\/\S+$/i.test(url.trim())) return setErr(t('Enter an http:// or https:// address.'))
    if (!allEvents(chosen) && chosen.length === 0) return setErr(t('Pick at least one event.'))
    if (secret && secret.length < 8) return setErr(t('The secret needs at least 8 characters, or leave it empty.'))
    setBusy(true)
    setErr('')
    try {
      const r = await api.post<{ id: string; secret: string }>('/admin/webhooks', { url: url.trim(), events: chosen, projectKey: project || undefined, secret: secret || undefined, format })
      onCreated()
      if (format === 'json') setCreated(r.secret)
      else onClose()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  if (created) {
    return (
      <Modal title={t('Webhook added')} onClose={onClose} width={600} footer={<button className="btn btn-primary" onClick={onClose}>{t('Done [[close]]')}</button>}>
        <p>{t('Copy the signing secret now: it isn’t shown again. Your service uses it to check that deliveries really come from TaskCraft.')}</p>
        <CopyField value={created} label={t('Signing secret')} />
        <SignatureHelp />
      </Modal>
    )
  }
  return (
    <Modal
      title={t('Add webhook')}
      onClose={onClose}
      width={600}
      footer={
        <>
          {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
          <button className="btn" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn-primary" disabled={busy || !url.trim()} onClick={submit}>{t('Add webhook')}</button>
        </>
      }
    >
      <div className="field">
        <label htmlFor="adm-hook-url">{t('Payload URL')}</label>
        <input id="adm-hook-url" className="input" autoFocus type="url" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://example.com/hooks/taskcraft" spellCheck={false} />
      </div>
      <div className="field">
        <label htmlFor="adm-hook-project">{t('Project')}</label>
        <select id="adm-hook-project" className="select" value={project} onChange={(e) => setProject(e.target.value)}>
          <option value="">{t('All projects')}</option>
          {adminProjects.map((p) => <option key={p.id} value={p.key}>{p.name} ({p.key})</option>)}
        </select>
      </div>
      <div className="field">
        <span className="field-label">{t('Events')}</span>
        <EventPicker events={events} value={chosen} onChange={setChosen} />
      </div>
      <FormatSelect value={format} onChange={setFormat} />
      {format === 'json' && (
        <div className="field">
          <label htmlFor="adm-hook-secret">{t('Secret (optional)')}</label>
          <input id="adm-hook-secret" className="input" value={secret} onChange={(e) => setSecret(e.target.value)} placeholder={t('Leave empty to generate one')} autoComplete="off" spellCheck={false} />
          <span className="field-hint">{t('Used to sign each delivery (X-TaskCraft-Signature: sha256=…).')}</span>
        </div>
      )}
    </Modal>
  )
}

function EditWebhook({ hook, events, onClose, onSaved }: { hook: Hook; events: string[]; onClose: () => void; onSaved: () => void }) {
  const [chosen, setChosen] = useState<string[]>(allEvents(hook.events) ? ['*'] : hook.events)
  const [format, setFormat] = useState(hook.format ?? 'json')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async () => {
    if (!allEvents(chosen) && chosen.length === 0) return setErr(t('Pick at least one event.'))
    setBusy(true)
    try {
      await api.patch(`/admin/webhooks/${hook.id}`, { events: chosen, format })
      onSaved()
      onClose()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }
  return (
    <Modal
      title={t('Edit webhook')}
      onClose={onClose}
      width={540}
      footer={
        <>
          {err && <span className="error-text adm-foot-msg" role="alert">{err}</span>}
          <button className="btn" onClick={onClose}>{t('Cancel')}</button>
          <button className="btn btn-primary" disabled={busy} onClick={save}>{t('Save')}</button>
        </>
      }
    >
      <p className="small muted adm-ellipsis" title={hook.url}>{hook.url}</p>
      <EventPicker events={events} value={chosen} onChange={setChosen} />
      <FormatSelect value={format} onChange={setFormat} />
    </Modal>
  )
}

// ---- audit log ----

interface AuditEntry {
  id: string
  actor: string | null
  action: string
  target: string | null
  data: unknown
  at: string
}

function details(data: unknown): string {
  if (data == null) return ''
  if (typeof data === 'object' && Object.keys(data as object).length === 0) return ''
  const s = JSON.stringify(data)
  return s.length > 240 ? s.slice(0, 240) + '…' : s
}

function AuditTab() {
  const audit = useQuery({ queryKey: ['admin', 'audit'], queryFn: () => api.get<AuditEntry[]>('/admin/audit') })
  const [q, setQ] = useState('')
  const needle = q.trim().toLowerCase()
  const all = audit.data ?? []
  const list = needle ? all.filter((a) => `${a.actor ?? ''} ${a.action} ${a.target ?? ''} ${JSON.stringify(a.data ?? '')}`.toLowerCase().includes(needle)) : all
  return (
    <>
      <div className="adm-toolbar">
        <div className="adm-search adm-search-wide">
          <Search size={15} aria-hidden />
          <input className="input" value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Filter by person, action or target…')} aria-label={t('Filter the audit log')} />
        </div>
        <span className="spacer" />
        <span className="faint small">
          {needle ? t('{shown} of {total} entries', { shown: list.length, total: all.length }) : t('The latest {count} entries', { count: all.length })}
        </span>
      </div>
      {audit.isLoading && <Loading />}
      {audit.error && <ErrorBox error={audit.error} />}
      {audit.data && list.length === 0 && <Empty icon={<ScrollText size={32} />} title={needle ? t('Nothing matches “{q}”', { q }) : t('Nothing logged yet')} />}
      {list.length > 0 && (
        <div className="adm-table-wrap">
          <table className="list adm-table adm-audit">
            <thead>
              <tr>
                <th>{t('When [[time]]')}</th>
                <th>{t('Who')}</th>
                <th>{t('Action')}</th>
                <th>{t('Target')}</th>
                <th>{t('Details')}</th>
              </tr>
            </thead>
            <tbody>
              {list.map((a) => (
                <tr key={a.id}>
                  <td className="small adm-nowrap" title={dateTime(a.at)}>{dateTime(a.at)}</td>
                  <td className="adm-nowrap">{a.actor ?? <span className="faint">{t('System')}</span>}</td>
                  <td><code className="adm-action">{a.action}</code></td>
                  <td className="small adm-target">{a.target}</td>
                  <td className="small adm-data"><code>{details(a.data)}</code></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </>
  )
}
