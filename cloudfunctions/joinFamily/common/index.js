const cloud = require("wx-server-sdk")

cloud.init({
  env: cloud.DYNAMIC_CURRENT_ENV
})

const db = cloud.database()
const _ = db.command

function now() {
  return db.serverDate()
}

function ok(data = {}) {
  return {
    ok: true,
    ...data
  }
}

function fail(message, code = "BAD_REQUEST") {
  return {
    ok: false,
    code,
    message
  }
}

function getOpenid(event = {}) {
  const context = cloud.getWXContext()
  const eventUserInfo = event.userInfo || {}
  const openid =
    context.OPENID ||
    context.WX_OPENID ||
    context.openid ||
    context.wxOpenid ||
    context.FROM_OPENID ||
    event.OPENID ||
    event.openid ||
    event.wxOpenid ||
    eventUserInfo.openId ||
    eventUserInfo.openid ||
    eventUserInfo.OPENID ||
    ""
  return {
    openid,
    context,
    eventUserInfo
  }
}

async function assertFamilyMember(familyId, openid) {
  if (!familyId) {
    return null
  }
  const result = await db.collection("family_members")
    .where({ familyId, openid })
    .limit(1)
    .get()
  return result.data[0] || null
}

async function getMemberNameMap(familyId) {
  const result = await db.collection("family_members")
    .where({ familyId })
    .get()
  const map = {}
  result.data.forEach(member => {
    map[member.openid] = member.nicknameInFamily || "家人"
  })
  return map
}

async function createDefaultItems(familyId) {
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
  await Promise.all(items.map((item, index) => db.collection("common_items").add({
    data: {
      familyId,
      name: item[0],
      quickQuantities: item[1],
      useCount: 0,
      sortOrder: index + 1,
      createdAt: now(),
      updatedAt: now()
    }
  })))
}

module.exports = {
  cloud,
  db,
  _,
  now,
  ok,
  fail,
  getOpenid,
  assertFamilyMember,
  getMemberNameMap,
  createDefaultItems
}
