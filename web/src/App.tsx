import { t } from './i18n'
import { lazy, Suspense, useEffect } from 'react'
import { Navigate, Route, Routes, useLocation, useParams } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { api, setDateSettings } from './api'
import { chooseLanguage, locale, rememberLanguage } from './i18n'
import { Loading, ToastProvider, useMe, useProject } from './ui'
import { useLiveUpdates } from './live'
import { applyAccent } from './look'
import Layout from './components/Layout'
import { ForgotPassword, Login, Setup, Welcome } from './pages/Auth'
import { TwoFactorGate, useTwoFactorGate } from './components/Security'
import { ApprovePage } from './components/Approvals'
import Home from './pages/Home'
import Projects from './pages/Projects'
import Board from './pages/Board'
import Backlog from './pages/Backlog'
import IssueList from './pages/IssueList'
import IssuePage from './pages/IssuePage'

const Timeline = lazy(() => import('./pages/Timeline'))
const Calendar = lazy(() => import('./pages/Calendar'))
const Reports = lazy(() => import('./pages/Reports'))
const Releases = lazy(() => import('./pages/Releases'))
const ProjectDocs = lazy(() => import('./pages/ProjectDocs'))
const ProjectSettings = lazy(() => import('./pages/ProjectSettings'))
const Admin = lazy(() => import('./pages/Admin'))
const Settings = lazy(() => import('./pages/Settings'))
const Timesheet = lazy(() => import('./pages/Timesheet'))
const TimeReport = lazy(() => import('./pages/TimeReport'))
const People = lazy(() => import('./pages/People'))
const Organizations = lazy(() => import('./pages/Organizations'))
const Queue = lazy(() => import('./pages/Queue'))
const Dashboards = lazy(() => import('./pages/Dashboards'))
const Portfolio = lazy(() => import('./pages/Portfolio'))
const ApiReference = lazy(() => import('./pages/ApiReference'))
const CliAuthorize = lazy(() => import('./pages/CliAuthorize'))
const Assets = lazy(() => import('./pages/Assets'))
const Tests = lazy(() => import('./pages/Tests'))
const TestRun = lazy(() => import('./pages/TestRun'))

interface SetupStatus {
  needsSetup: boolean
  branding?: { name: string; favicon: string } | null
}

export default function App() {
  const setup = useQuery({ queryKey: ['setup'], queryFn: () => api.get<SetupStatus>('/setup') })
  const me = useMe()
  const loc = useLocation()
  const user = me.data?.user
  const workspace = me.data?.workspace
  const workspaceName = workspace?.name ?? setup.data?.branding?.name
  const favicon = workspace?.favicon ?? setup.data?.branding?.favicon
  useEffect(() => {
    document.title = workspaceName || 'TaskCraft'
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (icon) icon.href = favicon ?? '/api/workspace/favicon'
  }, [workspaceName, favicon])
  // the workspace requires two-factor authentication and this person hasn't set it up yet
  const gate = useTwoFactorGate(!!user && !!me.data?.mustSetUpTwoFactor)
  useLiveUpdates(!!user && !gate.show)
  if (setup.isLoading || me.isLoading) return <Loading />
  if (setup.data?.needsSetup) return <Setup />
  const lang = chooseLanguage(me.data?.profile?.locale, me.data?.workspace?.defaultLanguage)
  if (user && lang !== locale()) {
    rememberLanguage(lang)
    window.location.reload()
    return null
  }
  applyAccent(me.data?.workspace?.accentColor)
  setDateSettings(me.data?.workspace?.dateFormat, me.data?.profile?.timezone || me.data?.workspace?.timeZone)
  if (loc.pathname === '/welcome') return <Welcome />
  // the link in an approver's e-mail: a page that asks before anything is decided, signed in or not
  if (loc.pathname.startsWith('/approve/')) return <ApprovePage />
  if (!user) {
    if (loc.pathname === '/login') return <Login />
    if (loc.pathname === '/forgot-password') return <ForgotPassword />
    return <Navigate to={`/login?next=${encodeURIComponent(loc.pathname + loc.search)}`} replace />
  }
  if (gate.show) return <ToastProvider><TwoFactorGate me={me.data!} onDone={gate.done} /></ToastProvider>
  // `tc login` sends the person here to approve the command-line client
  if (loc.pathname === '/cli/authorize') return <Suspense fallback={<Loading />}><CliAuthorize /></Suspense>
  return (
    <ToastProvider>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/login" element={<Navigate to="/" replace />} />
          <Route element={<Layout />}>
            <Route path="/" element={<Home />} />
            <Route path="/projects" element={<Projects />} />
            <Route path="/projects/:key" element={<ProjectStart />} />
            <Route path="/projects/:key/board" element={<Board />} />
            <Route path="/projects/:key/backlog" element={<Backlog />} />
            <Route path="/projects/:key/list" element={<IssueList />} />
            <Route path="/projects/:key/timeline" element={<Timeline />} />
            <Route path="/projects/:key/calendar" element={<Calendar />} />
            <Route path="/projects/:key/reports" element={<Reports />} />
            <Route path="/projects/:key/releases" element={<Releases />} />
            <Route path="/projects/:key/tests" element={<Tests />} />
            <Route path="/projects/:key/tests/runs/:id" element={<TestRun />} />
            <Route path="/projects/:key/docs" element={<ProjectDocs />} />
            <Route path="/projects/:key/queue" element={<Queue />} />
            <Route path="/projects/:key/settings/*" element={<ProjectSettings />} />
            <Route path="/issues/:key" element={<IssuePage />} />
            <Route path="/search" element={<IssueList />} />
            <Route path="/timesheet" element={<Timesheet />} />
            <Route path="/time-report" element={<TimeReport />} />
            <Route path="/dashboards" element={<Dashboards />} />
            <Route path="/dashboards/:id" element={<Dashboards />} />
            <Route path="/portfolio" element={<Portfolio />} />
            <Route path="/api-reference" element={<ApiReference />} />
            <Route path="/people" element={<People />} />
            <Route path="/assets" element={<Assets />} />
            <Route path="/assets/:tag" element={<Assets />} />
            <Route path="/organizations" element={<Organizations />} />
            <Route path="/organizations/:id" element={<Organizations />} />
            <Route path="/settings" element={<Settings />} />
            <Route path="/admin/*" element={<Admin />} />
            <Route path="*" element={<div className="empty">{t('Not found')}</div>} />
          </Route>
        </Routes>
      </Suspense>
    </ToastProvider>
  )
}

/** A project's start page: the board for scrum and kanban projects, the list for trackers. */
function ProjectStart() {
  const { key } = useParams()
  const p = useProject(key)
  if (p.isLoading) return <Loading />
  if (!p.data) return <div className="empty">{t('Not found')}</div>
  return <Navigate to={`/projects/${p.data.key}/${p.data.kind === 'tracker' ? 'list' : p.data.kind === 'scrum' ? 'backlog' : 'board'}`} replace />
}
