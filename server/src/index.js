require("dotenv").config()

const crypto = require("crypto")
const cors = require("cors")
const express = require("express")
const jwt = require("jsonwebtoken")
const mysql = require("mysql2/promise")

const app = express()
const port = Number(process.env.PORT || 3000)
const host = process.env.HOST || "127.0.0.1"
const sessionSecret = process.env.SERVER_SESSION_SECRET || "dev-only-change-me"

const pool = mysql.createPool({
  host: process.env.MYSQL_HOST || "127.0.0.1",
  port: Number(process.env.MYSQL_PORT || 3306),
  user: process.env.MYSQL_USER || "root",
  password: process.env.MYSQL_PASSWORD || "",
  database: process.env.MYSQL_DATABASE || "shunshoubu",
  waitForConnections: true,
  connectionLimit: 10,
  namedPlaceholders: true
})

app.use(cors())
app.use(express.json())

function ok(data = {}) {
  return { ok: true, ...data }
}

function fail(message, code = "BAD_REQUEST", status = 400) {
  const error = new Error(message)
  error.code = code
  error.status = status
  throw error
}

function makeId() {
  return crypto.randomUUID()
}

function makeInviteCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

function signToken(openid) {
  return jwt.sign({ openid }, sessionSecret, { expiresIn: "30d" })
}

function camelDate(value) {
  return value ? new Date(value).toISOString() : null
}

function mapFamily(row) {
  if (!row) return null
  return {
    _id: row.id,
    name: row.name,
    creatorOpenid: row.creator_openid,
    inviteCode: row.invite_code,
    invitedCode: row.invite_code,
    createdAt: camelDate(row.created_at),
    updatedAt: camelDate(row.updated_at)
  }
}

function mapMember(row) {
  return {
    _id: String(row.id),
    familyId: row.family_id,
    openid: row.openid,
    role: row.role,
    nicknameInFamily: row.nickname_in_family,
    notifyEnabled: Boolean(row.notify_enabled),
    createdAt: camelDate(row.created_at),
    updatedAt: camelDate(row.updated_at)
  }
}

function mapItem(row) {
  const quickQuantities = typeof row.quick_quantities === "string"
    ? JSON.parse(row.quick_quantities)
    : row.quick_quantities
  return {
    _id: String(row.id),
    familyId: row.family_id,
    name: row.name,
    quickQuantities,
    useCount: row.use_count,
    sortOrder: row.sort_order,
    createdAt: camelDate(row.created_at),
    updatedAt: camelDate(row.updated_at)
  }
}

function mapTask(row, memberNameMap = {}) {
  return {
    _id: row.id,
    familyId: row.family_id,
    itemName: row.item_name,
    quantity: row.quantity,
    note: row.note,
    status: row.status,
    createdBy: row.created_by,
    claimedBy: row.claimed_by,
    completedBy: row.completed_by,
    createdAt: camelDate(row.created_at),
    claimedAt: camelDate(row.claimed_at),
    completedAt: camelDate(row.completed_at),
    updatedAt: camelDate(row.updated_at),
    createdByName: memberNameMap[row.created_by] || "家人",
    claimedByName: memberNameMap[row.claimed_by] || "",
    completedByName: memberNameMap[row.completed_by] || "家人"
  }
}

function route(handler) {
  return async (req, res) => {
    try {
      const result = await handler(req, res)
      res.json(result)
    } catch (error) {
      res.status(error.status || 500).json({
        ok: false,
        code: error.code || "SERVER_ERROR",
        message: error.message || "服务器错误"
      })
    }
  }
}

async function auth(req, _res, next) {
  try {
    const header = req.headers.authorization || ""
    const token = header.startsWith("Bearer ") ? header.slice(7) : ""
    if (token) {
      req.openid = jwt.verify(token, sessionSecret).openid
      next()
      return
    }
    fail("请先登录", "NO_OPENID", 401)
  } catch (error) {
    next(error)
  }
}

async function getMember(openid, familyId) {
  const [rows] = await pool.execute(
    "SELECT * FROM family_members WHERE family_id = :familyId AND openid = :openid LIMIT 1",
    { familyId, openid }
  )
  return rows[0] || null
}

async function assertFamilyMember(openid, familyId) {
  const member = await getMember(openid, familyId)
  if (!member) fail("你不属于这个家庭", "FORBIDDEN", 403)
  return member
}

async function getMemberNameMap(familyId) {
  const [rows] = await pool.execute(
    "SELECT openid, nickname_in_family FROM family_members WHERE family_id = :familyId",
    { familyId }
  )
  return rows.reduce((map, row) => {
    map[row.openid] = row.nickname_in_family || "家人"
    return map
  }, {})
}

async function createDefaultItems(conn, familyId) {
  const items = [
    ["米", ["一袋", "两袋", "不限"]],
    ["油", ["一桶", "两桶", "不限"]],
    ["盐", ["一包", "两包", "不限"]],
    ["鸡蛋", ["10 个", "30 个", "不限"]],
    ["牛奶", ["1 盒", "1 箱", "不限"]],
    ["纸巾", ["1 提", "2 提", "不限"]],
    ["垃圾袋", ["1 卷", "2 卷", "不限"]],
    ["洗衣液", ["1 瓶", "2 瓶", "不限"]],
    ["洗洁精", ["1 瓶", "2 瓶", "不限"]],
    ["牙膏", ["1 支", "2 支", "不限"]]
  ]
  for (const [index, item] of items.entries()) {
    await conn.execute(
      "INSERT IGNORE INTO common_items (family_id, name, quick_quantities, sort_order) VALUES (:familyId, :name, CAST(:quickQuantities AS JSON), :sortOrder)",
      {
        familyId,
        name: item[0],
        quickQuantities: JSON.stringify(item[1]),
        sortOrder: index + 1
      }
    )
  }
}

async function getOpenidByCode(code) {
  if (!code) fail("缺少 wx.login 返回的 code", "NO_LOGIN_CODE")
  const appid = process.env.WECHAT_APP_ID
  const secret = process.env.WECHAT_APP_SECRET
  if (!appid || !secret) fail("服务器缺少 WECHAT_APP_ID 或 WECHAT_APP_SECRET", "WECHAT_CONFIG_ERROR", 500)
  const url = new URL("https://api.weixin.qq.com/sns/jscode2session")
  url.searchParams.set("appid", appid)
  url.searchParams.set("secret", secret)
  url.searchParams.set("js_code", code)
  url.searchParams.set("grant_type", "authorization_code")
  const response = await fetch(url)
  const data = await response.json()
  if (!data.openid) fail(`jscode2session 未返回 openid：${JSON.stringify(data)}`, "NO_OPENID", 502)
  return data.openid
}

app.get("/health", route(async () => ok({ service: "shunshoubu-server" })))

app.post("/api/login", route(async req => {
  const openid = await getOpenidByCode(req.body.code)
  const hasNickname = typeof req.body.nickname === "string" && req.body.nickname.trim().length > 0
  const hasAvatarUrl = typeof req.body.avatarUrl === "string" && req.body.avatarUrl.trim().length > 0
  const nickname = hasNickname ? req.body.nickname.trim().slice(0, 64) : "微信用户"
  const avatarUrl = hasAvatarUrl ? req.body.avatarUrl.trim().slice(0, 512) : ""
  await pool.execute(
    `INSERT INTO users (openid, nickname, avatar_url)
     VALUES (:openid, :nickname, :avatarUrl)
     ON DUPLICATE KEY UPDATE
       nickname = IF(:hasNickname, VALUES(nickname), nickname),
       avatar_url = IF(:hasAvatarUrl, VALUES(avatar_url), avatar_url)`,
    { openid, nickname, avatarUrl, hasNickname, hasAvatarUrl }
  )
  const [rows] = await pool.execute("SELECT * FROM users WHERE openid = :openid LIMIT 1", { openid })
  return ok({
    openid,
    token: signToken(openid),
    loginSource: "serverWxLoginCode",
    user: {
      _id: String(rows[0].id),
      openid,
      nickname: rows[0].nickname,
      avatarUrl: rows[0].avatar_url
    }
  })
}))

app.post("/api/createFamily", auth, route(async req => {
  const openid = req.openid
  const name = String(req.body.name || "我们家").trim()
  const nicknameInFamily = String(req.body.nicknameInFamily || "我").trim() || "我"
  if (!name) fail("请输入家庭名称")

  const [existing] = await pool.execute(
    "SELECT family_id FROM family_members WHERE openid = :openid LIMIT 1",
    { openid }
  )
  if (existing.length) {
    const [families] = await pool.execute("SELECT * FROM families WHERE id = :id LIMIT 1", { id: existing[0].family_id })
    const family = mapFamily(families[0])
    return ok({
      familyId: family._id,
      family,
      inviteCode: family.inviteCode,
      alreadyJoined: true,
      functionVersion: "server-mysql-v1"
    })
  }

  const conn = await pool.getConnection()
  try {
    await conn.beginTransaction()
    const familyId = makeId()
    const inviteCode = makeInviteCode()
    await conn.execute(
      "INSERT INTO families (id, name, creator_openid, invite_code) VALUES (:familyId, :name, :openid, :inviteCode)",
      { familyId, name, openid, inviteCode }
    )
    await conn.execute(
      "INSERT INTO family_members (family_id, openid, role, nickname_in_family) VALUES (:familyId, :openid, 'owner', :nicknameInFamily)",
      { familyId, openid, nicknameInFamily }
    )
    await createDefaultItems(conn, familyId)
    await conn.commit()
    return ok({
      familyId,
      inviteCode,
      family: { _id: familyId, name, inviteCode, invitedCode: inviteCode, creatorOpenid: openid },
      functionVersion: "server-mysql-v1"
    })
  } catch (error) {
    await conn.rollback()
    throw error
  } finally {
    conn.release()
  }
}))

app.post("/api/joinFamily", auth, route(async req => {
  const openid = req.openid
  const inviteCode = String(req.body.inviteCode || "").trim().toUpperCase()
  const nicknameInFamily = String(req.body.nicknameInFamily || "我").trim() || "我"
  if (!inviteCode) fail("邀请码不能为空")

  const [families] = await pool.execute(
    "SELECT * FROM families WHERE invite_code = :inviteCode OR id = :inviteCode LIMIT 1",
    { inviteCode }
  )
  if (!families.length) fail(`邀请码 ${inviteCode} 无效，没有找到对应家庭`)
  const family = families[0]

  const [existing] = await pool.execute("SELECT * FROM family_members WHERE openid = :openid", { openid })
  if (existing.length && existing[0].family_id === family.id) {
    return ok({ familyId: family.id, alreadyJoined: true, functionVersion: "server-mysql-v1" })
  }
  await pool.execute("DELETE FROM family_members WHERE openid = :openid", { openid })
  await pool.execute(
    "INSERT INTO family_members (family_id, openid, role, nickname_in_family) VALUES (:familyId, :openid, 'member', :nicknameInFamily)",
    { familyId: family.id, openid, nicknameInFamily }
  )
  return ok({
    familyId: family.id,
    switchedFamily: existing.length > 0,
    joinedCode: family.invite_code,
    functionVersion: "server-mysql-v1"
  })
}))

app.post("/api/leaveFamily", auth, route(async req => {
  const where = req.body.familyId
    ? "openid = :openid AND family_id = :familyId"
    : "openid = :openid"
  const [result] = await pool.execute(`DELETE FROM family_members WHERE ${where}`, {
    openid: req.openid,
    familyId: req.body.familyId || ""
  })
  return ok({ removed: result.affectedRows })
}))

app.post("/api/getHomeData", auth, route(async req => {
  let familyId = req.body.familyId
  if (!familyId) {
    const [memberships] = await pool.execute("SELECT family_id FROM family_members WHERE openid = :openid LIMIT 1", { openid: req.openid })
    if (!memberships.length) {
      return ok({ hasFamily: false, currentOpenid: req.openid, family: null, members: [], tasks: [], commonItems: [] })
    }
    familyId = memberships[0].family_id
  }
  await assertFamilyMember(req.openid, familyId)
  const [[familyRows], [memberRows], [taskRows], [itemRows]] = await Promise.all([
    pool.execute("SELECT * FROM families WHERE id = :familyId LIMIT 1", { familyId }),
    pool.execute("SELECT * FROM family_members WHERE family_id = :familyId", { familyId }),
    pool.execute("SELECT * FROM supply_tasks WHERE family_id = :familyId AND status IN ('pending', 'claimed') ORDER BY created_at DESC", { familyId }),
    pool.execute("SELECT * FROM common_items WHERE family_id = :familyId ORDER BY sort_order ASC", { familyId })
  ])
  const memberNameMap = memberRows.reduce((map, row) => {
    map[row.openid] = row.nickname_in_family || "家人"
    return map
  }, {})
  return ok({
    hasFamily: true,
    currentOpenid: req.openid,
    family: mapFamily(familyRows[0]),
    members: memberRows.map(mapMember),
    tasks: taskRows.map(row => mapTask(row, memberNameMap)),
    commonItems: itemRows.map(mapItem)
  })
}))

app.post("/api/getHistoryData", auth, route(async req => {
  let familyId = req.body.familyId
  if (!familyId) {
    const [memberships] = await pool.execute("SELECT family_id FROM family_members WHERE openid = :openid LIMIT 1", { openid: req.openid })
    if (!memberships.length) return ok({ hasFamily: false, currentOpenid: req.openid, tasks: [] })
    familyId = memberships[0].family_id
  }
  await assertFamilyMember(req.openid, familyId)
  const memberNameMap = await getMemberNameMap(familyId)
  const [rows] = await pool.execute(
    "SELECT * FROM supply_tasks WHERE family_id = :familyId AND status = 'done' ORDER BY completed_at DESC LIMIT 50",
    { familyId }
  )
  return ok({ hasFamily: true, currentOpenid: req.openid, tasks: rows.map(row => mapTask(row, memberNameMap)) })
}))

app.post("/api/addSupplyTask", auth, route(async req => {
  const familyId = req.body.familyId
  const itemName = String(req.body.itemName || "").trim()
  const quantity = String(req.body.quantity || "不限").trim() || "不限"
  const note = String(req.body.note || "").trim()
  if (!familyId) fail("缺少家庭 ID")
  if (!itemName) fail("请填写要买的东西")
  await assertFamilyMember(req.openid, familyId)
  const [duplicate] = await pool.execute(
    "SELECT id FROM supply_tasks WHERE family_id = :familyId AND item_name = :itemName AND status IN ('pending', 'claimed') LIMIT 1",
    { familyId, itemName }
  )
  const taskId = makeId()
  await pool.execute(
    `INSERT INTO supply_tasks (id, family_id, item_name, quantity, note, status, created_by)
     VALUES (:taskId, :familyId, :itemName, :quantity, :note, 'pending', :openid)`,
    { taskId, familyId, itemName, quantity, note, openid: req.openid }
  )
  await pool.execute(
    "UPDATE common_items SET use_count = use_count + 1 WHERE family_id = :familyId AND name = :itemName",
    { familyId, itemName }
  )
  return ok({ taskId, hasDuplicate: duplicate.length > 0 })
}))

app.post("/api/claimSupplyTask", auth, route(async req => {
  const taskId = req.body.taskId
  if (!taskId) fail("缺少任务 ID")
  const [rows] = await pool.execute("SELECT * FROM supply_tasks WHERE id = :taskId LIMIT 1", { taskId })
  if (!rows.length) fail("这条提醒不存在", "NOT_FOUND", 404)
  await assertFamilyMember(req.openid, rows[0].family_id)
  const [result] = await pool.execute(
    "UPDATE supply_tasks SET status = 'claimed', claimed_by = :openid, claimed_at = NOW() WHERE id = :taskId AND status = 'pending'",
    { taskId, openid: req.openid }
  )
  if (!result.affectedRows) fail("已经被别人认领了", "TASK_NOT_PENDING")
  return ok({ taskId })
}))

app.post("/api/cancelClaim", auth, route(async req => {
  const taskId = req.body.taskId
  if (!taskId) fail("缺少任务 ID")
  const [rows] = await pool.execute("SELECT * FROM supply_tasks WHERE id = :taskId LIMIT 1", { taskId })
  const task = rows[0]
  if (!task) fail("这条提醒不存在", "NOT_FOUND", 404)
  const member = await assertFamilyMember(req.openid, task.family_id)
  if (task.status !== "claimed") fail("当前不能取消认领")
  if (task.claimed_by !== req.openid && member.role !== "owner") fail("只有认领人或管理员可以取消", "FORBIDDEN", 403)
  await pool.execute(
    "UPDATE supply_tasks SET status = 'pending', claimed_by = '', claimed_at = NULL WHERE id = :taskId",
    { taskId }
  )
  return ok({ taskId })
}))

app.post("/api/completeSupplyTask", auth, route(async req => {
  const taskId = req.body.taskId
  if (!taskId) fail("缺少任务 ID")
  const [rows] = await pool.execute("SELECT * FROM supply_tasks WHERE id = :taskId LIMIT 1", { taskId })
  const task = rows[0]
  if (!task) fail("这条提醒不存在", "NOT_FOUND", 404)
  const member = await assertFamilyMember(req.openid, task.family_id)
  if (task.status !== "claimed") fail("这条提醒还没有被认领")
  if (task.claimed_by !== req.openid && task.created_by !== req.openid && member.role !== "owner") {
    fail("只有认领人、添加人或管理员可以完成", "FORBIDDEN", 403)
  }
  await pool.execute(
    "UPDATE supply_tasks SET status = 'done', completed_by = :openid, completed_at = NOW() WHERE id = :taskId",
    { taskId, openid: req.openid }
  )
  return ok({ taskId })
}))

app.use((error, _req, res, _next) => {
  res.status(error.status || 500).json({
    ok: false,
    code: error.code || "SERVER_ERROR",
    message: error.message || "服务器错误"
  })
})

app.listen(port, host, () => {
  console.log(`Shunshoubu server listening on ${host}:${port}`)
})
