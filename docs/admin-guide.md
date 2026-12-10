# TaskCraft admin guide

For workspace owners and administrators, and for project admins. It walks through the settings in
the app; server configuration (environment variables, sign-in providers, e-mail, storage) is in
the [README](../README.md#configuration).

- [Roles at a glance](#roles-at-a-glance)
- [Setting up the workspace](#setting-up-the-workspace)
- [People and teams](#people-and-teams)
- [Signing in and security](#signing-in-and-security)
- [Projects](#projects)
- [Integrations](#integrations)
- [Privacy and retention](#privacy-and-retention)
- [Running TaskCraft](#running-taskcraft)

## Roles at a glance

| Role | Can |
|---|---|
| **Owner** | everything; the only one who can change or remove administrators |
| **Admin** | *Administration*: workspace settings, people, teams, time categories, webhooks, imports, the audit log; every project |
| **Member** | work in the projects they're part of; create projects |
| **Guest** | only the projects they're added to; don't see e-mail addresses |

Inside a project, people and teams have a **project role**: *viewer* (reads), *member* (works on
issues) or *admin* (project settings). Every project has a **default role** for workspace members
who aren't listed (none, viewer, member or admin), so a project can be open to everyone or kept to
its members.

## Setting up the workspace

The first visit to a new server asks for the workspace's name and the owner's account (with sample
projects if you like). Then *Administration → Overview*:

- **Workspace**: name, accent colour, **default language** (people can still choose their own; it is
  also the language search understands word forms in), the first day of the week, the **default
  time zone** (times on screen and the morning digest for people who haven't set one) and the
  **date format** (as the language writes dates, day-month-year, month-day-year or ISO).
- **Logo**: a PNG, JPEG, GIF or WebP up to 512 KB, shown in the top bar.
- **Announcement**: a message at the top of every page — planned maintenance, a new process —
  as information or a warning, until a date or until you take it down. People can close it; a new
  one shows again.
- **Features**: turn off what the workspace doesn't use — time tracking, votes, the service desk
  portal, automation, sharing with links, AI assistance, calendar feeds. They disappear for everyone and the API refuses them;
  turning one on again brings everything back as it was.
- **Uploads**: blocked file endings (`exe, bat, cmd, …`) and a size limit. With a virus scanner set
  up on the server every file is checked before it's stored; the card says whether one is.
- **Retention**: how long the trash, the audit log, e-mail logs and read notifications are kept.
- **E-mail**: whether outgoing mail is configured, the sender, and what waits in the outbox; send a
  test message.
- **Two-factor authentication**: required for nobody, for owners and admins, or for everyone.

## People and teams

*Administration → Users*: invite people by e-mail (they get an invitation link when e-mail is set
up; otherwise copy the link from their menu), choose their role, and later **deactivate** them
(they can't sign in; their work stays) or **remove them for good** — their name becomes "Former
user …", their e-mail address, sessions, tokens and photo are deleted, and their open issues are
unassigned, while their comments and history stay. From a person's menu you can also reset their
second factor (when they lost their phone), take down their profile photo and download their
personal data.

*Administration → Teams* (or *People & teams*): teams group people for project roles, security
levels, restricted comments and assignment. With single sign-on, teams can follow the groups of
the identity provider.

### Provisioning (SCIM)

Single sign-on creates accounts when people first sign in and updates their teams when they sign
in again. *Administration → Provisioning* closes the gap: with **SCIM 2.0** the identity provider
(Microsoft Entra ID, Okta, OneLogin, …) creates accounts ahead of time, keeps names, addresses
and groups in step, and **deactivates** people who leave — their sessions end and their API
tokens are revoked at once. Nobody is deleted by provisioning: comments, time logs and history
stay, and a person the directory re-enables is active again.

1. *Add a token*, name it after the identity provider, and — if that directory also signs people
   in — pick its single sign-on provider, so that its groups are the same teams the group sync
   at sign-in manages. Choose whether the people it creates are members or guests.
2. In the identity provider's provisioning settings enter the **SCIM address** shown on the page
   (`https://tasks.example.com/scim/v2`) as the tenant URL / base URL, and the token as the secret
   (bearer) token. The token is shown once; delete it and make a new one if it's lost.
3. Assign the people and groups to provision. An existing account with the same e-mail address is
   taken over rather than doubled; a group becomes a team (a team of your own with the same name
   is never taken over — the directory's gets a suffix).

The page shows per token how many people and teams it provisions, its last request and the last
error; every change is in the audit log (`scim.…`). The workspace owner can't be deactivated by
a directory. Supported: `/Users` and `/Groups` with `filter` (`userName`, `externalId`,
`displayName` … `eq`), paging, `PUT`, `PATCH` (add / replace / remove, with or without paths) and
`DELETE` (a person is deactivated; a group's team is removed), `/ServiceProviderConfig`,
`/ResourceTypes`, `/Schemas`. Passwords aren't provisioned.

## Time off

*Administration → Time off*: **public holidays** — in the workspace's calendar, or in region
calendars people choose in their settings — don't count as working days when sprints are planned;
and everyone's **absences**, which you can also enter for others (you see why someone is away;
others see only that they are).

## Link types

*Administration → Link types*: besides *blocks*, *relates to*, *duplicates* and *clones*, add the
workspace's own — each with a name as read from the first issue (*causes*, *implements*) and one
from the second (*is caused by*, *is implemented by*; leave it empty when it reads the same both
ways). A type marked as a **dependency** works like *blocks*: the second issue counts as blocked
while the first is open, and the timeline draws the arrow. Built-in types can be renamed (and set
back); a type of your own that's in use can only be deleted by choosing the type its links get
instead. Imports bring the source's link types along under their names.

## Time tracking

*Administration → Time tracking*: **time categories** (Development, Meetings, … — billable by
default or not; archive the ones you no longer offer), and **timers**: what timed time is rounded
up to (1 to 30 minutes) and after how many hours people are reminded of a running timer (a timer
stops by itself after 24 hours; its time waits as a draft).

**Customers and billing**: customers are the *Organizations* (one list with the service desk's
requester organizations): give one a customer number and a contact, and archive it when the
work is over — it stays in reports. Set a project's customer in its settings. Under *Billing*
choose the currency, set **hourly rates** — for a customer, a person, a category or a
combination; the most specific one counts — and the time report and its CSV show amounts for
billable time (workspace admins only). When a month is billed, set *Time is closed up to* to its
last day: from then on only admins add, change or delete time in it. Invoices themselves are
written elsewhere; the CSV has everything they need.

## Test management

Test management is a feature switch (*Workspace → Features*). Per project, *Project settings →
Permissions* says who may **start test runs and record results** and who may **change test
cases, test plans and test runs** — members by default; everyone who sees the project reads
them. Automation rules can react to tests: *a test that covers the issue fails* and *a test run
with a test of the issue is finished* run on the covered issues (label them, reopen them,
comment). Test cases, plans, runs and results are part of backups and of project exports (files
attached to results are in backups only). The REST API is under `/api/projects/{key}/tests`,
`/test-plans`, `/test-runs`; assistants use the MCP tools `test_cases` and `create_test_case`
to read coverage and draft test cases from an issue.

## Asset inventory

Under **Assets**, workspace admins create **sets** — Hardware, Services, Locations — and each
set has its own access: everyone in the workspace sees it, changes it, or sees nothing, and
people and teams get a role (viewer, editor, admin). Guests see only sets they have a role in. A
set's admins *set it up*:

- **Types** (Laptop, Server, Room) with a tag prefix (`LT` numbers assets `LT-0001`, …) and
  fields: text, number, date, choice, checkbox, web link, person, or another asset — a laptop's
  *Location* can be an asset of the type Room. Removing a field removes its values.
- **Categories**, a tree to sort assets by site or department.
- **Rules**: when an asset is added, when it changes (optionally into a status), or some days
  before one of its dates — *30 days before "Warranty ends"* — create an issue in a project
  (about that asset, optionally assigned to its owner), notify the owner, or set the status.
  Texts take `{tag}`, `{name}`, `{type}`, `{status}`, `{owner}`, `{date}` and `{field:Name}`. A
  date rule runs once per asset and date; what goes wrong shows on the rule.
- **Import**: a CSV file with one asset per row for one type. Map the columns (matching headers
  are mapped for you), check — nothing changes yet — then import. A row with an existing tag
  updates that asset; owners are people, teams or e-mail addresses.

An owner can be someone without an account: give the requester's e-mail address and they can
pick the asset on a portal form. The inventory is a feature switch (*Workspace → Features*), has
a REST API (`/api/asset-sets`, `/api/assets`) and the MCP tool `find_assets`.

## Signing in and security

Sign-in methods are configured on the server: passwords, OpenID Connect, GitHub, LDAP / Active
Directory and SAML, and whether password sign-in is allowed at all — see
[Sign-in](../README.md#sign-in-sso-ldap--active-directory-saml). People can add an authenticator
app and passkeys themselves; *Two-factor authentication* in the overview makes it required.
Sessions end after `TASKCRAFT_SESSION_DAYS`, and after `TASKCRAFT_SESSION_IDLE_MINUTES` without a
request when that's set.

The **audit log** (*Administration → Audit log*) records sign-ins, changes to people and roles,
workspace settings, imports, exports, share links, infected uploads and more.

## Projects

*Projects → New project* starts from a template: **Scrum** (backlog and sprints), **Kanban** (one
board), **Issue tracker** (a workflow for bugs and requests) or **Work plan** (tasks and milestones
with dates, for teams outside software). A project can be a **subproject** of another; filters and
reports can then include the whole tree.

*Project settings* (project admins):

- **Details**: name, key (old keys keep working in links and searches), icon, colour, lead,
  description, estimation in points or hours, the parent project, the WikiCraft space.
- **Members**: people and teams with their project role, and the default role for everyone else.
- **Permissions**: who may delete or move issues, plan sprints, manage releases, edit others'
  comments, log time for others and change who sees an issue; and **security levels** for private
  issues (by role, teams or people, with a default for new issues).
- **Workflow**: statuses with their category (to do, in progress, done), free or restricted
  transitions, and rules per status — who may move issues there, which fields must be filled, a
  required comment, the resolutions to choose from. A status can also carry an **approval**:
  issues entering it wait for a decision by the people, teams, project roles, person field,
  assignee, reporter or requester you name — in up to five steps (one after another or all at
  once), each needing one, all, a number or a share of approvals — and then move to the status
  you chose for approved or rejected. Reminders, a timeout (hand the step to someone, skip it or
  reject), whether whoever asks may approve too, and whether service-level clocks pause
  meanwhile are set there as well. With nobody left to ask (everyone excluded or gone), the
  project's lead is asked, else its admins. Deleting a status an approval leads to turns that
  approval off.
- **Issue types**: icons, levels (epic, standard, sub-task), a description template, and per type
  which fields are hidden or required.
- **Fields & components**: custom fields (text, number, select, multi-select, date, person,
  checkbox, link) and components with their leads. Workspace admins also add **fields of all
  projects** there — one definition every project of the workspace has, so searches, filters,
  dashboards and exports line up across projects — or share a project's field with all projects:
  fields of the same name in other projects merge into it, their values come along (choices
  matched by label).
- **Boards**: columns and the statuses in them, WIP limits, a base filter, quick filters, card
  fields and swimlanes.
- **Templates**: issue templates, and recurring issues created on a schedule.
- **Automation**: rules that act when something happens (created, status changed, commented, …)
  or on a schedule, if a TQL condition matches: set the status, priority or sprint, assign, add a
  label, comment, notify people or post to a chat channel.
- **Service levels**: goals for first response and resolution by priority (in calendar hours), a
  queue sorted by what's due, and alerts when a goal is missed.
- **E-mail**: an address that turns messages into issues and replies into comments; who may write.
- **Service desk**: the request form (public, with its fields and spam protection) and the portal
  where requesters follow their requests.
- **Sharing**: read-only links for people without an account — a status page (issues from a TQL
  query) or the roadmap — with an optional password and end date. Private issues and restricted
  comments never show; names only when you choose so. Revoking a link stops it at once.
- **Integrations**: Git hosting (commits, branches and pull requests on the issues they name, and
  rules that move issues when a branch is pushed or merged). Give a repository a token for its
  server's API (*Create branches…*; GitHub, GitLab, Gitea, Forgejo) and people create an issue's
  branch — and a draft pull request — from the issue; *Members & roles → permissions* says who
  may. Enable the review, check and pipeline events on the repository's webhook to see a pull
  request's checks and reviews on its issues.
- **Import**: issues from a CSV file into this project.
- **Trash**: deleted issues, restorable until the retention period ends.
- **Export, archive or delete**: workspace admins export the project as a `.zip` that another
  TaskCraft imports (*Administration → Import*); archived projects are read-only and hidden from
  the project list; deleting removes the project with everything in it.

## Integrations

- **Webhooks** (*Administration → Webhooks*): signed JSON events for your own services, or readable
  messages for chat channels (Slack and compatible ones such as Mattermost, Microsoft Teams, Google
  Chat). Private issues and restricted comments never go to chat channels. Failed deliveries are
  retried; each webhook shows how its last delivery went.
- **WikiCraft**: pages linked to issues with live titles, a project's wiki space, pages created
  from issues, sprints and releases — see [WikiCraft integration](../README.md#wikicraft-integration).
- **AI assistants** through the built-in MCP server, with each person's own permissions — see
  [AI assistants (MCP)](../README.md#ai-assistants-mcp).
- **AI assistance**: once the server has a model — Claude through the Anthropic API, or a model
  running in your own network (Ollama, llama.cpp, vLLM, LM Studio, LocalAI) or at another
  OpenAI-compatible service, see [AI assistance](../README.md#ai-assistance) — people can
  summarize long threads and search in plain words. Only what the person asking may read is
  sent, and only when they ask; each person gets `TASKCRAFT_AI_PER_HOUR` requests an hour.
  *Features* shows which model is set up and lets you turn it off for the workspace.
- **The REST API** with personal tokens, described in OpenAPI at `/api/openapi.yaml` and in the
  app's API reference.

## AI agents

*Administration → Agents*: define AI coding agents — colleagues of their own kind that take an
issue assigned to them (or a mention) and prepare a draft pull request, or answer a question in
a comment. An agent needs the server's model connection, a repository connected with a token,
and a **runner** you operate (`taskcraft-runner`, registered with a one-time token), which never
holds the Git token or the model key. New agents are *being tried out* — only workspace admins
start them — until you open them to everyone. Runs, their logs and their token use are listed
per agent; the workspace switch *AI coding agents* turns them off. Details:
[AI coding agents](agents.md).

## Extensions

*Administration → Extensions* is for what's special about your organization: small sandboxed
scripts that add custom actions to automation rules, react to issue events, run on a schedule or
answer routes of their own under `/api/ext/<name>/`. An extension does only what its manifest
asks for — read or change issues as the person it runs as, call the hosts it names, keep a
little state, use the secrets you set — and you see that list before installing. Each has a log,
its last error and a switch that turns it off at once. Project admins can also put a short
script straight into an automation rule to compute fields of the issue. How to write both is in
[Extensions and scripts](extensions.md).

## Privacy and retention

- Everyone downloads what TaskCraft keeps about them (*Profile & settings → My data*);
  administrators can download it for anyone.
- **Retention** rules delete old trash, audit entries, e-mail logs and read notifications.
- Removing a person anonymizes them, as described above.
- Imports, backups and project exports contain personal data: keep the files safe and delete them
  when you're done.

## Running TaskCraft

- **Upgrades**: start the new version; database migrations run on start. Take a backup first.
- **Backups**: `taskcraft backup FILE` writes the whole workspace with its files in one consistent
  file while the server runs; `taskcraft restore FILE` loads it into an empty database — see
  [Backup and restore](../README.md#backup-and-restore). A single project moves with *Export
  project*.
- **Monitoring**: `/api/health` (the process), `/api/ready` (with the database), Prometheus metrics
  at `/api/metrics` with `TASKCRAFT_METRICS_TOKEN`, JSON logs with `TASKCRAFT_LOG_FORMAT=json` —
  see [Monitoring](../README.md#monitoring).
- **Several replicas** share the database and the file storage (S3-compatible); background work
  (e-mails, schedules, imports) is coordinated through the database.
- **Size**: the scale check in CI keeps the main pages of a workspace with 100 000 issues under a
  quarter of a second on ordinary hardware. Give PostgreSQL enough shared memory in containers
  (the Compose file sets 256 MB).
- **Migrating in**: from other trackers or another TaskCraft, see the [migration guide](migrating.md).
