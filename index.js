/**
 * 米游社签到 · DSH Host 插件
 *
 * 提供三件事：
 *   1. 米游社 APP 扫码登录，把 stoken / cookie 保存在 DSH 数据目录；
 *   2. 对已登录账号执行国服游戏社区签到（原神 / 星铁 / 绝区零 / 崩坏3 / 未定 / 崩坏2 等）；
 *   3. 给 Agent 三个工具（账号列表、扫码登录、立即签到），并给 Web 控制台提供同源 HTTP 接口。
 *
 * 凭证只落在本机，不会离开这台机器。
 */

import { createHash, randomUUID } from 'node:crypto'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

// ---------------------------------------------------------------------------
// 常量：米游社接口版本与签名盐
// ---------------------------------------------------------------------------

const BBS_VERSION = '2.106.2'
const PASSPORT_APP_VERSION = '2.90.1'
const PASSPORT_SDK_VERSION = '2.44.0'
const PASSPORT_APP_ID = 'bll8iq97cem8'

const BBS_WEB_SALT = 'G1ktdwFL4IyGkHuuWSmz0wUe9Db9scyK'
const PASSPORT_X4_SALT = 'xV8v4Qu54lUKrEYFZkJhB8cuOh9Asafs'
const PASSPORT_EXCHANGE_SALT = 'JwYDpKvLj6MrMqqYU6jTKF17KNO2PXoS'

const PASSPORT_API = 'https://passport-api.mihoyo.com'
const TAKUMI_API = 'https://api-takumi.mihoyo.com'
const ZZZ_ACT_API = 'https://act-nap-api.mihoyo.com'

const QRCODE_FETCH_URL = `${PASSPORT_API}/account/ma-cn-passport/app/createQRLogin`
const QRCODE_QUERY_URL = `${PASSPORT_API}/account/ma-cn-passport/app/queryQRLoginStatus`
const TOKEN_EXCHANGE_URL = `${PASSPORT_API}/account/ma-cn-session/app/exchange`
const ACCOUNT_ROLES_URL = `${TAKUMI_API}/binding/api/getUserGameRolesByCookie`

const WEBVIEW_CHROME_VERSION = '103.0.5060.129'

const GAMES = {
  genshin: { name: '原神', gameBiz: 'hk4e_cn', actId: 'e202311201442471', api: TAKUMI_API, signgame: 'hk4e' },
  starrail: { name: '崩坏：星穹铁道', gameBiz: 'hkrpg_cn', actId: 'e202304121516551', api: TAKUMI_API, signgame: 'hkrpg' },
  zzz: { name: '绝区零', gameBiz: 'nap_cn', actId: 'e202406242138391', api: ZZZ_ACT_API, signgame: 'zzz' },
  honkai3rd: { name: '崩坏3', gameBiz: 'bh3_cn', actId: 'e202306201626331', api: TAKUMI_API, signgame: 'bh3' },
  tears: { name: '未定事件簿', gameBiz: 'nxx_cn', actId: 'e202202251749321', api: TAKUMI_API, signgame: 'nxx' },
  honkai2: { name: '崩坏学园2', gameBiz: 'bh2_cn', actId: 'e202203291431091', api: TAKUMI_API, signgame: 'bh2' },
  planet: { name: '星布谷地', gameBiz: 'hyg_cn', actId: 'e202611241658231', api: TAKUMI_API, signgame: 'hyg' },
}

for (const game of Object.values(GAMES)) {
  const base = `${game.api}/event/luna/${game.signgame}`
  game.homeUrl = `${base}/home?lang=zh-cn`
  game.infoUrl = `${base}/info?lang=zh-cn`
  game.signUrl = `${base}/sign`
}

// 星布谷地的签到地址要求带 lang 参数，和其它游戏不同
GAMES.planet.signUrl = `${GAMES.planet.api}/event/luna/hyg/sign?lang=zh-cn`

const DEFAULT_GAMES = ['genshin', 'starrail', 'zzz']
const CAPTCHA_RETCODE = 1034

// ---------------------------------------------------------------------------
// 签名与设备信息
// ---------------------------------------------------------------------------

function md5(text) {
  return createHash('md5').update(text, 'utf8').digest('hex')
}

function randomText(length) {
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789'
  let out = ''
  for (let i = 0; i < length; i += 1) out += chars[Math.floor(Math.random() * chars.length)]
  return out
}

function randomInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min
}

/** 网页端 DS（x-rpc-client_type=5）。 */
function dsWeb() {
  const t = String(Math.floor(Date.now() / 1000))
  const r = randomText(6)
  return `${t},${r},${md5(`salt=${BBS_WEB_SALT}&t=${t}&r=${r}`)}`
}

/** 通行证 x4 DS（扫码登录）。 */
function dsX4(body) {
  const t = String(Math.floor(Date.now() / 1000))
  const r = randomInt(100000, 200000)
  return `${t},${r},${md5(`salt=${PASSPORT_X4_SALT}&t=${t}&r=${r}&b=${body}&q=`)}`
}

/** 通行证换票 DS。 */
function dsExchange(body) {
  const t = String(Math.floor(Date.now() / 1000))
  const r = randomText(6)
  return `${t},${r},${md5(`salt=${PASSPORT_EXCHANGE_SALT}&t=${t}&r=${r}&b=${body}&q=`)}`
}

const DEVICE_PRESET = {
  brand: 'Xiaomi',
  model: '23127PN0CC',
  os: '14',
}

function deviceModel(device) {
  return device.model || DEVICE_PRESET.model
}

function deviceName(device) {
  return `${device.brand || DEVICE_PRESET.brand} ${deviceModel(device)}`
}

function deviceOs(device) {
  return device.os || DEVICE_PRESET.os
}

function mobileUa(device) {
  return (
    `Mozilla/5.0 (Linux; Android ${deviceOs(device)}; ${deviceModel(device)}) ` +
    'AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 ' +
    `Chrome/${WEBVIEW_CHROME_VERSION} Mobile Safari/537.36 miHoYoBBS/${BBS_VERSION}`
  )
}

function qrHeaders(device, body) {
  return {
    'User-Agent': `Mozilla/5.0 miHoYoBBS/${PASSPORT_APP_VERSION} Capture/2.2.0`,
    Accept: '*/*',
    'Accept-Language': 'zh-cn',
    'x-rpc-client_type': '3',
    'x-rpc-app_version': PASSPORT_APP_VERSION,
    'x-rpc-device_id': device.id,
    'x-rpc-game_biz': 'bbs_cn',
    'x-rpc-app_id': PASSPORT_APP_ID,
    'x-rpc-sdk_version': PASSPORT_APP_VERSION,
    'x-rpc-device_model': deviceModel(device),
    'x-rpc-device_name': deviceName(device),
    'x-rpc-account_version': PASSPORT_APP_VERSION,
    DS: dsX4(body),
    'Content-Type': 'application/json; charset=UTF-8',
  }
}

function exchangeHeaders(device, body) {
  return {
    'content-type': 'application/json',
    DS: dsExchange(body),
    'user-agent': mobileUa(device),
    'x-rpc-app_version': BBS_VERSION,
    'x-rpc-client_type': '2',
    'x-rpc-app_id': PASSPORT_APP_ID,
    'x-rpc-device_id': device.id,
    'x-rpc-device_name': deviceName(device),
    'x-rpc-device_model': deviceModel(device),
    'x-rpc-game_biz': 'bbs_cn',
    'x-rpc-sdk_version': PASSPORT_SDK_VERSION,
    'x-rpc-account_version': PASSPORT_SDK_VERSION,
    'x-rpc-lifecycle_id': device.lifecycleId,
  }
}

function gameHeaders(account, device, game) {
  return {
    Accept: 'application/json, text/plain, */*',
    DS: dsWeb(),
    'x-rpc-channel': 'miyousheluodi',
    Origin: 'https://act.mihoyo.com',
    'x-rpc-app_version': BBS_VERSION,
    'User-Agent': mobileUa(device),
    'x-rpc-client_type': '5',
    Referer: 'https://act.mihoyo.com/',
    'Accept-Language': 'zh-CN,en-US;q=0.8',
    'X-Requested-With': 'com.mihoyo.hyperion',
    Cookie: account.cookie,
    'x-rpc-device_id': device.id,
    'x-rpc-signgame': game.signgame,
  }
}

// ---------------------------------------------------------------------------
// 网络
// ---------------------------------------------------------------------------

async function requestJson(url, { method = 'GET', headers = {}, body, signal } = {}) {
  const response = await fetch(url, {
    method,
    headers,
    body,
    signal: signal ?? AbortSignal.timeout(20000),
  })
  const text = await response.text()
  let data
  try {
    data = JSON.parse(text)
  } catch {
    throw new Error(`接口返回非 JSON（HTTP ${response.status}）：${text.slice(0, 200)}`)
  }
  return { data, status: response.status }
}

function ensureOk(data, message) {
  if (data?.retcode !== 0) {
    throw new Error(`${message}：retcode=${data?.retcode} ${data?.message ?? ''}`.trim())
  }
  return data
}

/** 把常见 retcode 翻成用户能照做的动作。 */
function friendlyFailure(retcode, message) {
  if (retcode === -100) return '登录凭证已失效，请在面板里重新扫码登录'
  if (retcode === CAPTCHA_RETCODE) return '触发人机验证，请到米游社 APP 手动签到一次'
  if (retcode === -5003) return '今日已签到'
  if (retcode === -500001) return '接口灰度中，当前账号暂不支持该签到接口'
  return `${message ?? '请求失败'}（${retcode}）`
}

// ---------------------------------------------------------------------------
// 简单的本地存储
// ---------------------------------------------------------------------------

function dataDir() {
  const home = process.env.DSH_HOME || path.join(os.homedir(), '.dsh')
  return path.join(home, 'miyoushe-checkin')
}

let cache = null

async function load() {
  if (cache) return cache
  const file = path.join(dataDir(), 'state.json')
  let raw = {}
  try {
    raw = JSON.parse(await fs.readFile(file, 'utf8'))
  } catch {
    raw = {}
  }
  cache = {
    device: {
      id: raw.device?.id || randomUUID(),
      lifecycleId: raw.device?.lifecycleId || randomUUID(),
      brand: raw.device?.brand || DEVICE_PRESET.brand,
      model: raw.device?.model || DEVICE_PRESET.model,
      os: raw.device?.os || DEVICE_PRESET.os,
    },
    accounts: Array.isArray(raw.accounts) ? raw.accounts : [],
    games: normalizeGames(raw.games),
    schedule: {
      enable: Boolean(raw.schedule?.enable),
      time: normalizeTime(raw.schedule?.time),
      jitterMinutes: normalizeJitter(raw.schedule?.jitterMinutes),
      nextRun: raw.schedule?.nextRun ?? null,
      last: raw.schedule?.last ?? null,
    },
  }
  if (!raw.device?.id) await save()
  return cache
}

function normalizeTime(value) {
  const text = String(value ?? '')
  const match = /^([01]?\d|2[0-3]):([0-5]\d)$/.exec(text.trim())
  if (!match) return '09:00'
  return `${match[1].padStart(2, '0')}:${match[2]}`
}

function normalizeJitter(value) {
  const number = Number(value)
  if (!Number.isFinite(number)) return 30
  return Math.min(Math.max(Math.round(number), 0), 180)
}

/** 面板里勾选的游戏：过滤未知 key，空集合或非法值回落默认三款。 */
function normalizeGames(value) {
  if (!Array.isArray(value)) return [...DEFAULT_GAMES]
  const picked = value.filter((key) => typeof key === 'string' && GAMES[key])
  return picked.length ? [...new Set(picked)] : [...DEFAULT_GAMES]
}

function publicSchedule(schedule) {
  return {
    enable: schedule.enable,
    time: schedule.time,
    jitterMinutes: schedule.jitterMinutes,
    nextRun: schedule.nextRun,
    last: schedule.last,
  }
}

let saveChain = Promise.resolve()

async function save() {
  // 串行化写入，避免两次保存同时改同一个临时文件
  saveChain = saveChain.then(writeState, writeState)
  return saveChain
}

async function writeState() {
  if (!cache) return
  const dir = dataDir()
  await fs.mkdir(dir, { recursive: true })
  const file = path.join(dir, 'state.json')
  const payload = JSON.stringify(cache, null, 2)
  const tmp = `${file}.${process.pid}.tmp`
  await fs.writeFile(tmp, payload, { mode: 0o600 })
  try {
    await fs.rename(tmp, file)
  } catch {
    // Windows 上偶尔 rename 失败（文件被占用或杀软扫描），退化为直接覆写
    await fs.writeFile(file, payload, { mode: 0o600 })
    await fs.rm(tmp, { force: true })
  }
}

function publicAccount(account) {
  return {
    id: account.id,
    name: account.name,
    uid: account.uid,
    mid: account.mid,
    createdAt: account.createdAt,
    lastCheckin: account.lastCheckin ?? null,
  }
}

// ---------------------------------------------------------------------------
// 扫码登录
// ---------------------------------------------------------------------------

async function startLogin() {
  const state = await load()
  const body = '{}'
  const { data } = await requestJson(QRCODE_FETCH_URL, {
    method: 'POST',
    headers: qrHeaders(state.device, body),
    body,
  })
  ensureOk(data, '生成登录二维码失败')
  const url = data.data?.url
  const ticket = data.data?.ticket
  if (!url || !ticket) throw new Error('二维码接口没有返回 url / ticket')
  return { url, ticket }
}

async function pollLogin(ticket) {
  const state = await load()
  const body = JSON.stringify({ ticket })
  const { data } = await requestJson(QRCODE_QUERY_URL, {
    method: 'POST',
    headers: qrHeaders(state.device, body),
    body,
  })
  ensureOk(data, '查询扫码状态失败')
  const payload = data.data || {}
  const status = String(payload.status || '')
  if (status !== 'Confirmed') return { status }

  const userInfo = payload.user_info || {}
  const tokens = Array.isArray(payload.tokens) ? payload.tokens : []
  const stoken = String(tokens[0]?.token || '')
  const mid = String(userInfo.mid || '')
  const uid = String(userInfo.aid || '')
  if (!stoken || !mid || !uid) throw new Error('扫码结果缺少 stoken / mid / aid')

  const credentials = await exchangeTokens(state.device, stoken, mid)
  const account = {
    id: randomUUID(),
    name: `账号 ${state.accounts.length + 1}`,
    uid,
    mid,
    stoken,
    cookie: buildCookie(uid, mid, credentials.ltoken, credentials.cookieToken),
    createdAt: new Date().toISOString(),
  }
  state.accounts.push(account)
  await save()
  return { status, account: publicAccount(account) }
}

async function exchangeToken(device, stoken, mid, dstType) {
  const body = JSON.stringify({
    dst_token_type: dstType,
    src_token: { token: stoken, token_type: 1 },
    mid,
  })
  const { data } = await requestJson(TOKEN_EXCHANGE_URL, {
    method: 'POST',
    headers: exchangeHeaders(device, body),
    body,
  })
  ensureOk(data, '用 stoken 换取网页凭证失败')
  const token = data.data?.token?.token
  if (!token) throw new Error('换票接口没有返回 token')
  return String(token)
}

async function exchangeTokens(device, stoken, mid) {
  const ltoken = await exchangeToken(device, stoken, mid, 2)
  const cookieToken = await exchangeToken(device, stoken, mid, 4)
  return { ltoken, cookieToken }
}

function buildCookie(uid, mid, ltoken, cookieToken) {
  return [
    `account_id_v2=${uid}`,
    `account_mid_v2=${mid}`,
    `cookie_token_v2=${cookieToken}`,
    `ltmid_v2=${mid}`,
    `ltoken_v2=${ltoken}`,
    `ltuid_v2=${uid}`,
  ].join('; ')
}

/** cookie_token_v2 只有 48 小时，签到前先换一次新凭证。 */
async function refreshCookie(account, device) {
  if (!account.stoken?.startsWith('v2_') || !account.mid) return
  try {
    const tokens = await exchangeTokens(device, account.stoken, account.mid)
    account.cookie = buildCookie(account.uid, account.mid, tokens.ltoken, tokens.cookieToken)
    await save()
  } catch {
    // 换票失败就沿用旧 cookie，让签到接口自己报错，信息更具体
  }
}

// ---------------------------------------------------------------------------
// 签到
// ---------------------------------------------------------------------------

async function getRoles(account, device, game) {
  const { data } = await requestJson(`${ACCOUNT_ROLES_URL}?game_biz=${encodeURIComponent(game.gameBiz)}`, {
    headers: gameHeaders(account, device, game),
  })
  if (data.retcode !== 0) {
    throw new Error(`获取${game.name}绑定角色失败：${friendlyFailure(data.retcode, data.message)}`)
  }
  return Array.isArray(data.data?.list) ? data.data.list : []
}

async function getAwards(account, device, game) {
  const { data } = await requestJson(`${game.homeUrl}&act_id=${game.actId}`, {
    headers: gameHeaders(account, device, game),
  })
  return data.retcode === 0 && Array.isArray(data.data?.awards) ? data.data.awards : []
}

async function getSignInfo(account, device, game, role) {
  const query = `act_id=${game.actId}&region=${encodeURIComponent(role.region)}&uid=${encodeURIComponent(role.game_uid)}`
  const { data } = await requestJson(`${game.infoUrl}&${query}`, {
    headers: gameHeaders(account, device, game),
  })
  return data.retcode === 0 ? data.data || {} : {}
}

async function sign(account, device, game, role) {
  const { data } = await requestJson(game.signUrl, {
    method: 'POST',
    headers: { ...gameHeaders(account, device, game), 'Content-Type': 'application/json' },
    body: JSON.stringify({ act_id: game.actId, region: role.region, uid: role.game_uid }),
  })
  return data
}

function describeAward(awards, index) {
  if (!awards.length) return '未知奖励'
  const award = awards[Math.min(Math.max(index, 0), awards.length - 1)]
  return `「${award.name ?? '未知'}」×${award.cnt ?? '?'}`
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

async function checkinAccount(account, device, gameKeys) {
  const results = []
  for (const key of gameKeys) {
    const game = GAMES[key]
    if (!game) {
      results.push({ game: key, status: 'skipped', message: `未知游戏：${key}` })
      continue
    }
    let roles
    try {
      roles = await getRoles(account, device, game)
    } catch (error) {
      results.push({ game: game.name, status: 'failed', message: error.message })
      continue
    }
    if (!roles.length) {
      results.push({ game: game.name, status: 'skipped', message: '没有绑定角色' })
      continue
    }
    const awards = await getAwards(account, device, game).catch(() => [])
    for (const role of roles) {
      const uid = String(role.game_uid || '')
      const nickname = String(role.nickname || uid)
      const base = { game: game.name, role: nickname, uid, region: role.region }
      try {
        const info = await getSignInfo(account, device, game, role)
        if (info.first_bind) {
          results.push({ ...base, status: 'skipped', message: '首次绑定，请先在米游社 APP 手动签到一次' })
          continue
        }
        const dayIndex = Math.max(Number(info.total_sign_day || 1) - 1, 0)
        if (info.is_sign) {
          results.push({ ...base, status: 'signed', reward: describeAward(awards, dayIndex), message: '今日已签到' })
          continue
        }
        const data = await sign(account, device, game, role)
        if (data.retcode === -5003) {
          results.push({ ...base, status: 'signed', reward: describeAward(awards, dayIndex), message: '今日已签到' })
        } else if (data.retcode === CAPTCHA_RETCODE) {
          results.push({ ...base, status: 'failed', message: '触发人机验证，请稍后在米游社 APP 手动签到' })
        } else if (data.retcode === 0) {
          results.push({
            ...base,
            status: 'ok',
            reward: describeAward(awards, dayIndex + 1),
            message: '签到成功',
          })
        } else {
          results.push({ ...base, status: 'failed', message: friendlyFailure(data.retcode, data.message) })
        }
      } catch (error) {
        results.push({ ...base, status: 'failed', message: error.message })
      }
      await sleep(400)
    }
    await sleep(600)
  }
  return results
}

// ---------------------------------------------------------------------------
// 操作入口（UI 与 Agent 工具共用）
// ---------------------------------------------------------------------------

const runtime = { busy: false }

async function listAccounts() {
  const state = await load()
  return state.accounts.map(publicAccount)
}

async function removeAccount(id) {
  const state = await load()
  const index = state.accounts.findIndex((account) => account.id === id)
  if (index < 0) throw new Error('账号不存在')
  state.accounts.splice(index, 1)
  await save()
}

async function runCheckin({ accountId, games } = {}) {
  if (runtime.busy) throw new Error('已有签到任务在执行，请稍候')
  const state = await load()
  if (!state.accounts.length) throw new Error('还没有登录任何米游社账号，请先扫码登录')
  const targets = accountId ? state.accounts.filter((account) => account.id === accountId) : state.accounts
  if (!targets.length) throw new Error('指定账号不存在')
  const gameKeys = normalizeGames(Array.isArray(games) && games.length ? games : state.games)
  runtime.busy = true
  const output = []
  try {
    for (const account of targets) {
      await refreshCookie(account, state.device)
      const results = await checkinAccount(account, state.device, gameKeys)
      // 全部跳过（例如只签了某个没绑定角色的游戏）不算一次真实签到，不覆盖上次记录
      if (results.some((item) => item.status !== 'skipped')) {
        account.lastCheckin = { at: new Date().toISOString(), results }
      }
      output.push({ account: publicAccount(account), results })
      await sleep(800)
    }
    await save()
    return output
  } finally {
    runtime.busy = false
  }
}

// ---------------------------------------------------------------------------
// 每日调度：在 [time, time + jitter] 之间随机挑一个时刻执行
// ---------------------------------------------------------------------------

const scheduler = { timer: null, token: 0 }

function computeNextRun(schedule, from = new Date()) {
  const [hours, minutes] = schedule.time.split(':').map(Number)
  const base = new Date(from)
  base.setHours(hours, minutes, 0, 0)
  const offset = schedule.jitterMinutes
    ? Math.floor(Math.random() * (schedule.jitterMinutes * 60 * 1000))
    : 0
  let next = new Date(base.getTime() + offset)
  if (next.getTime() <= from.getTime()) {
    next = new Date(next.getTime() + 24 * 60 * 60 * 1000)
  }
  return next
}

function summarizeRun(groups) {
  const flat = groups.flatMap((group) => group.results || [])
  return {
    at: new Date().toISOString(),
    total: flat.length,
    ok: flat.filter((item) => item.status === 'ok' || item.status === 'signed').length,
    failed: flat.filter((item) => item.status === 'failed').length,
  }
}

async function armSchedule() {
  const state = await load()
  const schedule = state.schedule
  const token = (scheduler.token += 1)
  if (scheduler.timer) {
    clearTimeout(scheduler.timer)
    scheduler.timer = null
  }
  if (!schedule.enable) {
    if (schedule.nextRun !== null) {
      schedule.nextRun = null
      await save()
    }
    return
  }
  const next = computeNextRun(schedule)
  schedule.nextRun = next.toISOString()
  await save()
  if (token !== scheduler.token) return
  const delay = Math.min(Math.max(next.getTime() - Date.now(), 1000), 2 ** 31 - 1)
  scheduler.timer = setTimeout(async () => {
    if (token !== scheduler.token) return
    try {
      if (!runtime.busy) {
        const groups = await runCheckin({})
        state.schedule.last = summarizeRun(groups)
      }
    } catch (error) {
      state.schedule.last = {
        at: new Date().toISOString(),
        total: 0,
        ok: 0,
        failed: 0,
        error: error.message || String(error),
      }
    }
    await save().catch(() => {})
    if (token === scheduler.token) armSchedule().catch(() => {})
  }, delay)
}

async function updateGames(value) {
  const state = await load()
  state.games = normalizeGames(value)
  await save()
  return state.games
}

async function updateSchedule(patch) {
  const state = await load()
  if (patch.enable !== undefined) state.schedule.enable = Boolean(patch.enable)
  if (patch.time !== undefined) state.schedule.time = normalizeTime(patch.time)
  if (patch.jitterMinutes !== undefined) state.schedule.jitterMinutes = normalizeJitter(patch.jitterMinutes)
  await save()
  await armSchedule()
  return publicSchedule(state.schedule)
}

function stopSchedule() {
  scheduler.token += 1
  if (scheduler.timer) {
    clearTimeout(scheduler.timer)
    scheduler.timer = null
  }
}

// ---------------------------------------------------------------------------
// HTTP 接口（同源，Web 控制台使用）
// ---------------------------------------------------------------------------

const PREFIX = '/miyoushe-checkin'

function json(body, status = 200) {
  return { status, body: JSON.stringify(body) }
}

function readJson(text) {
  try {
    return text ? JSON.parse(text) : {}
  } catch {
    return {}
  }
}

async function handleHttp({ method, url, body }) {
  const route = url.pathname.slice(PREFIX.length) || '/'

  try {
    if (method === 'GET' && route === '/state') {
      const state = await load()
      return json({
        accounts: state.accounts.map(publicAccount),
        busy: runtime.busy,
        games: state.games,
        schedule: publicSchedule(state.schedule),
      })
    }
    if (method === 'POST' && route === '/games') {
      return json({ games: await updateGames(readJson(body).games) })
    }
    if (method === 'POST' && route === '/schedule') {
      return json({ schedule: await updateSchedule(readJson(body)) })
    }
    if (method === 'POST' && route === '/login/start') {
      return json(await startLogin())
    }
    if (method === 'GET' && route === '/login/poll') {
      const ticket = url.searchParams.get('ticket') || ''
      if (!ticket) return json({ error: '缺少 ticket' }, 400)
      return json(await pollLogin(ticket))
    }
    if (method === 'POST' && route === '/checkin') {
      return json({ results: await runCheckin(readJson(body)) })
    }
    if (method === 'POST' && route === '/accounts/remove') {
      await removeAccount(String(readJson(body).id || ''))
      return json({ ok: true })
    }
    return json({ error: 'Not found' }, 404)
  } catch (error) {
    return json({ error: error.message || String(error) }, 400)
  }
}

// ---------------------------------------------------------------------------
// Agent 工具
// ---------------------------------------------------------------------------

function textTool(name, description, parameters, handler) {
  return {
    name,
    description,
    parameters: { type: 'object', properties: parameters, additionalProperties: false },
    output: {
      schema: { type: 'string' },
      render: (_args, value) => [{ type: 'text', text: value }],
    },
    async execute(args, exec) {
      exec.signal?.throwIfAborted?.()
      return handler(args ?? {})
    },
  }
}

export const inject = ['tools']

export function apply(ctx) {
  ctx.effect(() => {
    armSchedule().catch(() => {})
    return () => stopSchedule()
  })

  // 面板的 HTTP 路由必须等待 webServer Service 就绪后再注册。webServer 是异步
  // 初始化的，在 apply 阶段 `ctx.get('webServer')` 可能返回 undefined，那样
  // 路由就永远不会注册（DSH 0.3.0-rc.3 起表现为此问题：面板 404、账号显示为空）。
  ctx.inject(['webServer'], (webCtx) => {
    webCtx.effect(
      () =>
        webCtx.webServer.register({
          kind: 'prefix',
          path: PREFIX,
          handler: (req, res) => handleNodeRequest(req, res),
        }),
      'miyoushe-checkin: panel HTTP routes',
    )
  })

  ctx.effect(() =>
    ctx.tools.register(
      textTool(
        'miyoushe_accounts',
        '列出本机已登录的米游社账号（名称、UID、上次签到结果）。用于确认要签到的账号。',
        {},
        async () => {
          const accounts = await listAccounts()
          if (!accounts.length) return '还没有登录任何米游社账号。可以让用户在「米游社签到」面板里扫码登录。'
          return JSON.stringify(accounts, null, 2)
        },
      ),
    ),
  )

  ctx.effect(() =>
    ctx.tools.register(
      textTool(
        'miyoushe_login',
        '米游社扫码登录。action=start 生成登录二维码信息（返回 url 与 ticket），action=poll 查询扫码结果；用户用米游社 APP 扫码确认后账号自动保存。',
        {
          action: { type: 'string', enum: ['start', 'poll'], description: 'start 生成二维码，poll 查询状态' },
          ticket: { type: 'string', description: 'action=poll 时必填，来自 start 的返回值' },
        },
        async (args) => {
          if (args.action === 'poll') {
            if (!args.ticket) throw new Error('action=poll 需要 ticket')
            return JSON.stringify(await pollLogin(args.ticket), null, 2)
          }
          const info = await startLogin()
          return JSON.stringify(
            {
              ...info,
              hint: '把 url 生成二维码给用户用米游社 APP 扫码，然后用 action=poll 轮询 ticket。',
            },
            null,
            2,
          )
        },
      ),
    ),
  )

  ctx.effect(() =>
    ctx.tools.register(
      textTool(
        'miyoushe_checkin',
        '对已登录的米游社账号执行游戏社区签到（原神、崩坏：星穹铁道、绝区零，可选崩坏3、未定事件簿、崩坏学园2）。返回每个角色的签到结果。',
        {
          account: { type: 'string', description: '账号名称或 UID，省略则签所有账号' },
          games: {
            type: 'array',
            items: { type: 'string' },
            description: '游戏 key：genshin / starrail / zzz / honkai3rd / tears / honkai2 / planet；省略则使用面板里勾选的游戏（默认前三个）',
          },
        },
        async (args) => {
          const accounts = await listAccounts()
          const target = args.account
            ? accounts.find((item) => item.name === args.account || item.uid === args.account)
            : undefined
          if (args.account && !target) throw new Error(`找不到账号：${args.account}`)
          const results = await runCheckin({ accountId: target?.id, games: args.games })
          return JSON.stringify(results, null, 2)
        },
      ),
    ),
  )
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

/** Node IncomingMessage → 内部路由调用。 */
async function handleNodeRequest(req, res) {
  try {
    const body = await readBody(req)
    const url = new URL(req.url || '/', `http://${req.headers.host || '127.0.0.1'}`)
    const response = await handleHttp({ method: (req.method || 'GET').toUpperCase(), url, body })
    res.statusCode = response.status
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.setHeader('cache-control', 'no-store')
    res.end(response.body)
  } catch (error) {
    res.statusCode = 500
    res.setHeader('content-type', 'application/json; charset=utf-8')
    res.end(JSON.stringify({ error: error.message || String(error) }))
  }
}
