// 米游社签到 · DSH Web 客户端（面板 + 扫码登录 + 签到）
// 说明：本文件由 build-client.py 与 vendor/qrcode-generator.js 拼接为最终 client.js。

const API = '/miyoushe-checkin'

const GAMES = [
  { key: 'genshin', label: '原神' },
  { key: 'starrail', label: '星穹铁道' },
  { key: 'zzz', label: '绝区零' },
  { key: 'honkai3rd', label: '崩坏3' },
  { key: 'tears', label: '未定事件簿' },
  { key: 'honkai2', label: '崩坏学园2' },
  { key: 'planet', label: '星布谷地' },
]
const DEFAULT_GAMES = ['genshin', 'starrail', 'zzz']

const DICT = {
  zh: {
    panel: '米游社签到',
    title: '米游社签到',
    subtitle: '用米游社 APP 扫码登录一次，之后点「立即签到」即可领取每日奖励。',
    checkin: '立即签到',
    running: '签到中…',
    add: '扫码添加账号',
    accounts: '已登录账号',
    empty: '还没有账号。先点「扫码添加账号」，用米游社 APP 扫描二维码。',
    uid: '米游社账号',
    added: '添加于',
    remove: '删除',
    confirmRemove: '确认删除？',
    lastResult: '上次签到',
    neverChecked: '还没签到过',
    scanTitle: '用米游社 APP 扫码',
    scanHint: '打开米游社 APP → 我的 → 左上角「扫一扫」',
    waiting: '等待扫码…',
    scanned: '已扫码，请在手机上确认',
    confirmed: '登录成功，现在可以点「立即签到」',
    expired: '二维码已过期，请重新生成',
    loginFailed: '登录失败',
    refresh: '刷新二维码',
    close: '关闭',
    results: '签到结果',
    games: '本次签到游戏',
    schedule: '每日自动签到',
    scheduleEnable: '启用',
    scheduleTime: '执行时间',
    scheduleJitter: '随机延迟',
    minutes: '分钟',
    nextRun: '下次执行',
    scheduleOff: '未启用',
    lastAuto: '上次自动',
    scheduleNeedsAccount: '先扫码添加账号，自动签到才有意义。',
    never: '还没有执行过',
    summary: '共 {roles} 个角色：成功 {ok}，已签 {signed}，跳过 {skipped}，失败 {failed}',
    ok: '成功',
    signed: '已签到',
    skipped: '跳过',
    failed: '失败',
    noResult: '暂无结果',
    loading: '正在读取账号…',
    selectAll: '全选',
  },
  en: {
    panel: 'miHoYo check-in',
    title: 'miHoYo check-in',
    subtitle: 'Sign in once with the miHoYo app, then use “Check in now” for your daily rewards.',
    checkin: 'Check in now',
    running: 'Checking in…',
    add: 'Add account (QR)',
    accounts: 'Signed-in accounts',
    empty: 'No accounts yet. Choose “Add account (QR)” and scan with the miHoYo app.',
    uid: 'miHoYo account',
    added: 'added',
    remove: 'Remove',
    confirmRemove: 'Remove for sure?',
    lastResult: 'Last check-in',
    neverChecked: 'never checked in',
    scanTitle: 'Scan with the miHoYo app',
    scanHint: 'miHoYo app → Me → Scan in the top-left corner',
    waiting: 'Waiting for scan…',
    scanned: 'Scanned, confirm on your phone',
    confirmed: 'Signed in — you can check in now',
    expired: 'QR code expired, generate a new one',
    loginFailed: 'Sign-in failed',
    refresh: 'Refresh QR',
    close: 'Close',
    results: 'Results',
    games: 'Games this run',
    schedule: 'Daily auto check-in',
    scheduleEnable: 'Enabled',
    scheduleTime: 'Run at',
    scheduleJitter: 'Random delay',
    minutes: 'min',
    nextRun: 'Next run',
    scheduleOff: 'Disabled',
    lastAuto: 'Last auto run',
    scheduleNeedsAccount: 'Add an account first so the schedule has something to check in.',
    never: 'never ran',
    summary: '{roles} characters: {ok} done, {signed} already signed, {skipped} skipped, {failed} failed',
    ok: 'done',
    signed: 'already signed',
    skipped: 'skipped',
    failed: 'failed',
    noResult: 'no results yet',
    loading: 'Loading accounts…',
    selectAll: 'All',
  },
}

let translate = (key) => DICT.zh[key] ?? key

function format(template, values) {
  return String(template).replace(/\{(\w+)\}/g, (_, key) => String(values[key] ?? ''))
}

const STATUS_COLOR = {
  ok: 'var(--dsw-alias-state-success-primary)',
  signed: 'var(--dsw-alias-state-idle-primary)',
  skipped: 'var(--dsw-alias-state-warn-primary)',
  failed: 'var(--dsw-alias-state-error-primary)',
}

const css = `
.myq-page { display:flex; flex-direction:column; gap:16px; padding:24px; height:100%; box-sizing:border-box; overflow:auto; color:var(--dsw-alias-label-primary); }
.myq-head { display:flex; flex-direction:column; gap:6px; }
.myq-title { margin:0; font-size:20px; font-weight:600; }
.myq-sub { margin:0; font-size:13px; line-height:1.6; color:var(--dsw-alias-label-secondary); }
.myq-bar { display:flex; gap:8px; align-items:center; flex-wrap:wrap; }
.myq-btn { appearance:none; border:1px solid var(--dsw-alias-border-l2); background:transparent; color:var(--dsw-alias-label-primary); font:inherit; font-size:13px; padding:6px 14px; border-radius:8px; cursor:pointer; transition:background .15s ease; }
.myq-btn:hover:not(:disabled) { background:var(--dsw-alias-bg-layer-2); }
.myq-btn:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.myq-btn:disabled { opacity:.45; cursor:default; }
.myq-btn[data-primary="true"] { background:var(--dsw-alias-brand-primary); border-color:transparent; color:var(--dsw-alias-bg-base); }
.myq-btn[data-primary="true"]:hover:not(:disabled) { filter:brightness(1.06); background:var(--dsw-alias-brand-primary); }
.myq-btn[data-danger="true"] { color:var(--dsw-alias-state-error-primary); }
.myq-note { font-size:13px; line-height:1.6; }
.myq-section { display:flex; flex-direction:column; gap:8px; }
.myq-section-title { font-size:13px; font-weight:500; }
.myq-chips { display:flex; gap:6px; flex-wrap:wrap; align-items:center; }
.myq-chip { appearance:none; border:1px solid var(--dsw-alias-border-l1); background:transparent; color:var(--dsw-alias-label-secondary); font:inherit; font-size:12px; padding:3px 10px; border-radius:999px; cursor:pointer; }
.myq-chip[aria-pressed="true"] { border-color:var(--dsw-alias-brand-primary); color:var(--dsw-alias-brand-primary); }
.myq-chip:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.myq-list { display:flex; flex-direction:column; gap:8px; }
.myq-card { border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); border-radius:10px; padding:12px 14px; display:flex; gap:12px; align-items:center; }
.myq-card-main { display:flex; flex-direction:column; gap:4px; min-width:0; flex:1; }
.myq-name { font-size:14px; font-weight:500; }
.myq-meta { font-size:12px; color:var(--dsw-alias-label-secondary); display:flex; gap:10px; flex-wrap:wrap; }
.myq-empty { border:1px dashed var(--dsw-alias-border-l1); border-radius:10px; padding:20px; font-size:13px; color:var(--dsw-alias-label-secondary); }
.myq-results { display:flex; flex-direction:column; gap:6px; }
.myq-result { display:flex; gap:10px; align-items:baseline; flex-wrap:wrap; font-size:13px; padding:8px 12px; border-radius:8px; background:var(--dsw-alias-bg-layer-2); }
.myq-result strong { font-weight:500; }
.myq-tag { font-size:11px; padding:1px 8px; border-radius:999px; border:1px solid currentColor; white-space:nowrap; }
.myq-progress { height:2px; width:100%; background:var(--dsw-alias-bg-layer-2); overflow:hidden; border-radius:2px; }
.myq-progress > div { height:100%; width:35%; background:var(--dsw-alias-brand-primary); animation:myq-slide 1.1s ease-in-out infinite; }
@keyframes myq-slide { 0%{transform:translateX(-100%)} 100%{transform:translateX(300%)} }
.myq-mask { position:fixed; inset:0; background:rgba(0,0,0,.42); display:flex; align-items:center; justify-content:center; z-index:60; padding:24px; }
.myq-modal { background:var(--dsw-alias-bg-overlay); border:1px solid var(--dsw-alias-border-l1); border-radius:14px; padding:24px; width:min(360px,100%); display:flex; flex-direction:column; gap:14px; align-items:center; box-shadow:0 16px 48px rgba(0,0,0,.28); }
.myq-qr { background:#fff; padding:10px; border-radius:10px; line-height:0; }
.myq-modal-title { font-size:15px; font-weight:600; text-align:center; }
.myq-modal-hint { font-size:12px; color:var(--dsw-alias-label-secondary); text-align:center; line-height:1.6; }
.myq-modal-error { font-size:12px; color:var(--dsw-alias-state-error-primary); text-align:center; line-height:1.6; word-break:break-word; }
.myq-modal-actions { display:flex; gap:8px; }
.myq-schedule { border:1px solid var(--dsw-alias-border-l1); background:var(--dsw-alias-bg-layer-1); border-radius:10px; padding:12px 14px; display:flex; flex-direction:column; gap:10px; }
.myq-schedule-row { display:flex; gap:12px; align-items:center; flex-wrap:wrap; }
.myq-switch { appearance:none; width:38px; height:22px; border-radius:999px; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-layer-2); position:relative; cursor:pointer; padding:0; flex:none; }
.myq-switch > span { position:absolute; top:2px; left:2px; width:16px; height:16px; border-radius:50%; background:var(--dsw-alias-label-secondary); transition:transform .15s ease, background .15s ease; }
.myq-switch[aria-checked="true"] { background:var(--dsw-alias-brand-primary); border-color:transparent; }
.myq-switch[aria-checked="true"] > span { transform:translateX(16px); background:var(--dsw-alias-bg-base); }
.myq-switch:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:2px; }
.myq-field { display:flex; gap:6px; align-items:center; font-size:12px; color:var(--dsw-alias-label-secondary); }
.myq-input { appearance:none; border:1px solid var(--dsw-alias-border-l2); background:var(--dsw-alias-bg-base); color:var(--dsw-alias-label-primary); font:inherit; font-size:12px; padding:4px 8px; border-radius:6px; width:88px; }
.myq-input:focus-visible { outline:2px solid var(--dsw-alias-brand-primary); outline-offset:1px; }
.myq-input[type="number"] { width:64px; }
.myq-hint { font-size:12px; color:var(--dsw-alias-label-secondary); }
`

function Button({ children, primary, danger, disabled, onClick }) {
  return React.createElement(
    'button',
    {
      type: 'button',
      className: 'myq-btn',
      'data-primary': primary ? 'true' : undefined,
      'data-danger': danger ? 'true' : undefined,
      disabled,
      onClick,
    },
    children,
  )
}

function QrSvg({ text, size = 220 }) {
  let qr
  try {
    qr = qrcode(0, 'M')
    qr.addData(text)
    qr.make()
  } catch {
    return null
  }
  const count = qr.getModuleCount()
  const rects = []
  for (let row = 0; row < count; row += 1) {
    for (let col = 0; col < count; col += 1) {
      if (qr.isDark(row, col)) {
        rects.push(React.createElement('rect', { key: `${row}-${col}`, x: col, y: row, width: 1, height: 1, fill: '#111' }))
      }
    }
  }
  return React.createElement(
    'svg',
    { width: size, height: size, viewBox: `0 0 ${count} ${count}`, shapeRendering: 'crispEdges', role: 'img', 'aria-label': 'login QR' },
    rects,
  )
}

function StatusTag({ status }) {
  const label = { ok: translate('ok'), signed: translate('signed'), skipped: translate('skipped'), failed: translate('failed') }[status] ?? status
  return React.createElement('span', { className: 'myq-tag', style: { color: STATUS_COLOR[status] || 'inherit' } }, label)
}

function lastSummary(account) {
  const last = account.lastCheckin
  if (!last?.results?.length) return translate('neverChecked')
  const when = new Date(last.at)
  const ok = last.results.filter((item) => item.status === 'ok' || item.status === 'signed').length
  const failed = last.results.filter((item) => item.status === 'failed').length
  const parts = [`${when.toLocaleDateString()} ${when.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`]
  parts.push(failed ? `${ok}/${last.results.length} · ${translate('failed')} ${failed}` : `${ok}/${last.results.length}`)
  return parts.join(' · ')
}

function AccountRow({ account, onRemove, disabled }) {
  const [confirming, setConfirming] = React.useState(false)
  React.useEffect(() => {
    if (!confirming) return undefined
    const timer = setTimeout(() => setConfirming(false), 4000)
    return () => clearTimeout(timer)
  }, [confirming])
  return React.createElement(
    'div',
    { className: 'myq-card' },
    React.createElement(
      'div',
      { className: 'myq-card-main' },
      React.createElement('div', { className: 'myq-name' }, account.name),
      React.createElement(
        'div',
        { className: 'myq-meta' },
        React.createElement('span', null, `${translate('uid')} ${account.uid}`),
        React.createElement('span', null, `${translate('added')} ${new Date(account.createdAt).toLocaleDateString()}`),
      ),
      React.createElement('div', { className: 'myq-meta' }, React.createElement('span', null, `${translate('lastResult')}: ${lastSummary(account)}`)),
    ),
    React.createElement(
      Button,
      {
        danger: true,
        disabled,
        onClick: () => {
          if (!confirming) {
            setConfirming(true)
            return
          }
          setConfirming(false)
          onRemove(account)
        },
      },
      confirming ? translate('confirmRemove') : translate('remove'),
    ),
  )
}

function formatWhen(iso) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return '—'
  return `${date.getMonth() + 1}/${date.getDate()} ${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

function ScheduleSection({ schedule, disabled, hasAccounts, onPatch }) {
  const [jitter, setJitter] = React.useState(String(schedule.jitterMinutes))
  React.useEffect(() => {
    setJitter(String(schedule.jitterMinutes))
  }, [schedule.jitterMinutes])

  const commitJitter = () => {
    const value = Math.min(Math.max(Number(jitter) || 0, 0), 180)
    setJitter(String(value))
    if (value !== schedule.jitterMinutes) onPatch({ jitterMinutes: value })
  }

  const last = schedule.last
  const nextText = schedule.enable
    ? schedule.nextRun
      ? `${translate('nextRun')} ${formatWhen(schedule.nextRun)}`
      : ''
    : translate('scheduleOff')
  const lastText = last
    ? `${translate('lastAuto')} ${formatWhen(last.at)} · ${last.error ? last.error : `${last.ok}/${last.total}`}`
    : `${translate('lastAuto')} ${translate('never')}`

  return React.createElement(
    'div',
    { className: 'myq-section' },
    React.createElement('div', { className: 'myq-section-title' }, translate('schedule')),
    React.createElement(
      'div',
      { className: 'myq-schedule' },
      React.createElement(
        'div',
        { className: 'myq-schedule-row' },
        React.createElement(
          'button',
          {
            type: 'button',
            className: 'myq-switch',
            role: 'switch',
            'aria-checked': schedule.enable ? 'true' : 'false',
            'aria-label': translate('scheduleEnable'),
            disabled,
            onClick: () => onPatch({ enable: !schedule.enable }),
          },
          React.createElement('span', null),
        ),
        React.createElement('span', { style: { fontSize: 13 } }, translate('scheduleEnable')),
        React.createElement('span', { className: 'myq-hint' }, nextText),
      ),
      React.createElement(
        'div',
        { className: 'myq-schedule-row' },
        React.createElement(
          'label',
          { className: 'myq-field' },
          translate('scheduleTime'),
          React.createElement('input', {
            type: 'time',
            className: 'myq-input',
            value: schedule.time,
            disabled: disabled || !schedule.enable,
            onChange: (event) => event.target.value && onPatch({ time: event.target.value }),
          }),
        ),
        React.createElement(
          'label',
          { className: 'myq-field' },
          translate('scheduleJitter'),
          React.createElement('input', {
            type: 'number',
            min: 0,
            max: 180,
            className: 'myq-input',
            value: jitter,
            disabled: disabled || !schedule.enable,
            onChange: (event) => setJitter(event.target.value),
            onBlur: commitJitter,
            onKeyDown: (event) => event.key === 'Enter' && commitJitter(),
          }),
          translate('minutes'),
        ),
      ),
      React.createElement(
        'div',
        { className: 'myq-hint' },
        hasAccounts ? lastText : translate('scheduleNeedsAccount'),
      ),
      schedule.enable
        ? React.createElement(
            'div',
            { className: 'myq-hint' },
            `${translate('scheduleJitter')} ${schedule.jitterMinutes} ${translate('minutes')}：${schedule.time} – ${(() => {
              const [h, m] = schedule.time.split(':').map(Number)
              const end = new Date()
              end.setHours(h, m + schedule.jitterMinutes, 0, 0)
              return `${String(end.getHours()).padStart(2, '0')}:${String(end.getMinutes()).padStart(2, '0')}`
            })()}`,
          )
        : null,
    ),
  )
}

function useApi() {
  return React.useMemo(
    () => ({
      async get(path) {
        const response = await fetch(`${API}${path}`, { headers: { accept: 'application/json' } })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || data.error) throw new Error(data.error || `HTTP ${response.status}`)
        return data
      },
      async post(path, body) {
        const response = await fetch(`${API}${path}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify(body ?? {}),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok || data.error) throw new Error(data.error || `HTTP ${response.status}`)
        return data
      },
    }),
    [],
  )
}

function CheckinPage() {
  const api = useApi()
  const [accounts, setAccounts] = React.useState([])
  const [loading, setLoading] = React.useState(true)
  const [busy, setBusy] = React.useState(false)
  const [error, setError] = React.useState('')
  const [notice, setNotice] = React.useState('')
  const [results, setResults] = React.useState(null)
  const [games, setGames] = React.useState(DEFAULT_GAMES)
  const [schedule, setSchedule] = React.useState(null)
  const [qr, setQr] = React.useState(null)
  const [qrStatus, setQrStatus] = React.useState('Created')
  const [qrError, setQrError] = React.useState('')
  const resultRef = React.useRef(null)

  const load = React.useCallback(async () => {
    try {
      const data = await api.get('/state')
      setAccounts(data.accounts || [])
      setBusy(Boolean(data.busy))
      if (Array.isArray(data.games) && data.games.length) setGames(data.games)
      if (data.schedule) setSchedule(data.schedule)
      setError('')
    } catch (err) {
      setError(err.message)
      setAccounts([])
    } finally {
      setLoading(false)
    }
  }, [api])

  React.useEffect(() => {
    load()
  }, [load])

  React.useEffect(() => {
    if (!qr || qrError) return undefined
    let stopped = false
    const timer = setInterval(async () => {
      try {
        const data = await api.get(`/login/poll?ticket=${encodeURIComponent(qr.ticket)}`)
        if (stopped) return
        setQrStatus(data.status || 'Created')
        if (data.status === 'Confirmed') {
          setNotice(translate('confirmed'))
          setQr(null)
          await load()
        }
      } catch (err) {
        if (!stopped) {
          setQrStatus('Failed')
          setQrError(err.message)
        }
      }
    }, 2000)
    return () => {
      stopped = true
      clearInterval(timer)
    }
  }, [api, qr, qrError, load])

  const startLogin = React.useCallback(async () => {
    try {
      setError('')
      setQrError('')
      const data = await api.post('/login/start')
      setQr({ url: data.url, ticket: data.ticket })
      setQrStatus('Created')
    } catch (err) {
      setError(err.message)
    }
  }, [api])

  const checkin = React.useCallback(async () => {
    setBusy(true)
    setError('')
    setNotice('')
    try {
      const data = await api.post('/checkin', { games })
      const groups = data.results || []
      setResults(groups)
      const flat = groups.flatMap((group) => group.results || [])
      const ok = flat.filter((item) => item.status === 'ok').length
      const signed = flat.filter((item) => item.status === 'signed').length
      const skipped = flat.filter((item) => item.status === 'skipped').length
      const failed = flat.filter((item) => item.status === 'failed').length
      setNotice(
        format(translate('summary'), {
          roles: flat.length,
          ok,
          signed,
          skipped,
          failed,
        }),
      )
      await load()
      setTimeout(() => resultRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'nearest' }), 50)
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }, [api, games, load])

  const remove = React.useCallback(
    async (account) => {
      try {
        await api.post('/accounts/remove', { id: account.id })
        await load()
      } catch (err) {
        setError(err.message)
      }
    },
    [api, load],
  )

  const toggleGame = (key) => {
    const next = games.includes(key) ? games.filter((item) => item !== key) : [...games, key]
    if (!next.length) return
    setGames(next)
    api.post('/games', { games: next }).catch((err) => {
      setError(err.message)
      load()
    })
  }

  const patchSchedule = React.useCallback(
    async (patch) => {
      try {
        setError('')
        const data = await api.post('/schedule', patch)
        if (data.schedule) setSchedule(data.schedule)
      } catch (err) {
        setError(err.message)
      }
    },
    [api],
  )

  const flatResults = []
  for (const group of results || []) {
    for (const item of group.results || []) flatResults.push({ ...item, account: group.account?.name })
  }

  const empty = accounts.length === 0

  return React.createElement(
    'div',
    { className: 'myq-page' },
    React.createElement('style', null, css),
    React.createElement(
      'div',
      { className: 'myq-head' },
      React.createElement('h1', { className: 'myq-title' }, translate('title')),
      React.createElement('p', { className: 'myq-sub' }, translate('subtitle')),
    ),
    React.createElement(
      'div',
      { className: 'myq-bar' },
      React.createElement(
        Button,
        { primary: !empty, disabled: busy || empty || !games.length, onClick: checkin },
        busy ? translate('running') : translate('checkin'),
      ),
      React.createElement(Button, { primary: empty, disabled: busy, onClick: startLogin }, translate('add')),
    ),
    React.createElement(
      'div',
      { className: 'myq-section' },
      React.createElement('div', { className: 'myq-section-title', id: 'myq-games' }, translate('games')),
      React.createElement(
        'div',
        { className: 'myq-chips', role: 'group', 'aria-labelledby': 'myq-games' },
        GAMES.map((game) =>
          React.createElement(
            'button',
            {
              key: game.key,
              type: 'button',
              className: 'myq-chip',
              'aria-pressed': games.includes(game.key) ? 'true' : 'false',
              onClick: () => toggleGame(game.key),
            },
            game.label,
          ),
        ),
      ),
    ),
    schedule
      ? React.createElement(ScheduleSection, {
          schedule,
          disabled: busy,
          hasAccounts: accounts.length > 0,
          onPatch: patchSchedule,
        })
      : null,
    busy ? React.createElement('div', { className: 'myq-progress', role: 'progressbar', 'aria-label': translate('running') }, React.createElement('div', null)) : null,
    React.createElement(
      'div',
      { 'aria-live': 'polite' },
      error ? React.createElement('div', { className: 'myq-note', style: { color: 'var(--dsw-alias-state-error-primary)' } }, error) : null,
      notice ? React.createElement('div', { className: 'myq-note', style: { color: 'var(--dsw-alias-state-success-primary)' } }, notice) : null,
    ),
    React.createElement('div', { className: 'myq-section' }, React.createElement('div', { className: 'myq-section-title' }, translate('accounts'))),
    loading
      ? React.createElement('div', { className: 'myq-empty' }, translate('loading'))
      : accounts.length
        ? React.createElement(
            'div',
            { className: 'myq-list' },
            accounts.map((account) => React.createElement(AccountRow, { key: account.id, account, onRemove: remove, disabled: busy })),
          )
        : React.createElement('div', { className: 'myq-empty' }, translate('empty')),
    flatResults.length
      ? React.createElement(
          'div',
          { className: 'myq-section', ref: resultRef },
          React.createElement('div', { className: 'myq-section-title' }, translate('results')),
          React.createElement(
            'div',
            { className: 'myq-results' },
            flatResults.map((item, index) =>
              React.createElement(
                'div',
                { className: 'myq-result', key: index },
                React.createElement(StatusTag, { status: item.status }),
                React.createElement('strong', null, item.account || ''),
                React.createElement('span', null, item.game),
                React.createElement('span', null, `${item.role ?? ''} ${item.uid ?? ''}`),
                React.createElement(
                  'span',
                  { style: { color: 'var(--dsw-alias-label-secondary)' } },
                  [item.reward, item.message].filter(Boolean).join(' · '),
                ),
              ),
            ),
          ),
        )
      : null,
    qr
      ? React.createElement(
          'div',
          {
            className: 'myq-mask',
            role: 'dialog',
            'aria-modal': 'true',
            'aria-label': translate('scanTitle'),
            onClick: (event) => event.target === event.currentTarget && setQr(null),
          },
          React.createElement(
            'div',
            { className: 'myq-modal' },
            React.createElement('div', { className: 'myq-modal-title' }, translate('scanTitle')),
            React.createElement('div', { className: 'myq-qr' }, React.createElement(QrSvg, { text: qr.url })),
            React.createElement(
              'div',
              { className: 'myq-modal-hint', 'aria-live': 'polite' },
              qrStatus === 'Scanned'
                ? translate('scanned')
                : qrStatus === 'Failed'
                  ? translate('loginFailed')
                  : translate('waiting'),
            ),
            qrError ? React.createElement('div', { className: 'myq-modal-error' }, qrError) : null,
            React.createElement('div', { className: 'myq-modal-hint' }, translate('scanHint')),
            React.createElement(
              'div',
              { className: 'myq-modal-actions' },
              React.createElement(Button, { onClick: startLogin }, translate('refresh')),
              React.createElement(Button, { onClick: () => setQr(null) }, translate('close')),
            ),
          ),
        )
      : null,
  )
}

function PanelIcon({ size }) {
  return React.createElement(
    'svg',
    { width: size, height: size, viewBox: '0 0 24 24', 'aria-hidden': true, fill: 'none' },
    React.createElement('circle', { cx: 12, cy: 12, r: 8.4, stroke: 'currentColor', strokeWidth: 1.5, opacity: 0.55 }),
    React.createElement('path', {
      d: 'M8.4 12.3l2.5 2.5 4.9-5.6',
      stroke: 'currentColor',
      strokeWidth: 1.7,
      strokeLinecap: 'round',
      strokeLinejoin: 'round',
    }),
  )
}

function apply(ctx) {
  try {
    ctx.locale.register('miyoushe-checkin', 'zh', DICT.zh)
    ctx.locale.register('miyoushe-checkin', 'en', DICT.en)
    const bound = ctx.locale.bind('miyoushe-checkin')
    translate = (key) => bound(key)
  } catch {
    translate = (key) => DICT.zh[key] ?? key
  }
  ctx.slots.inject('sidebar.panellist', () =>
    ctx.slots.register({ name: 'sidebar.panellist', id: 'miyoushe-checkin', order: 20, label: () => translate('panel') }, PanelIcon),
  )
  ctx.slots.register({ name: 'main', key: 'miyoushe-checkin' }, CheckinPage)
}