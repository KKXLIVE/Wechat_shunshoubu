const { db, now, ok, fail, getOpenid } = require("./common")

const FUNCTION_VERSION = "joinFamily-20260719-login-flow-v3"

function normalizeCode(value) {
  return String(value || "").trim().toUpperCase()
}

function getFamilyInviteCode(family = {}) {
  return family.inviteCode || family.invitedCode || ""
}

async function findFamilyByCode(inviteCode) {
  let familyResult = await db.collection("families")
    .where({ inviteCode })
    .limit(1)
    .get()

  if (familyResult.data.length) {
    return familyResult
  }

  familyResult = await db.collection("families")
    .where({ invitedCode: inviteCode })
    .limit(1)
    .get()

  if (familyResult.data.length) {
    return familyResult
  }

  if (inviteCode.length >= 12) {
    try {
      const familyById = await db.collection("families").doc(inviteCode).get()
      if (familyById.data) {
        return { data: [familyById.data] }
      }
    } catch (error) {}
  }

  const list = await db.collection("families").limit(100).get()
  const family = list.data.find(item => normalizeCode(getFamilyInviteCode(item)) === inviteCode || item._id === inviteCode)
  return {
    data: family ? [family] : []
  }
}

exports.main = async event => {
  const { openid, context } = getOpenid(event)
  const inviteCode = String(event.inviteCode || "").trim().toUpperCase()
  const nicknameInFamily = String(event.nicknameInFamily || "我").trim()

  if (!openid) {
    return fail(`未获取到微信 openid。context=${JSON.stringify(context)}`, "NO_OPENID")
  }

  if (!inviteCode) {
    return fail("邀请码不能为空")
  }

  const familyResult = await findFamilyByCode(inviteCode)

  if (!familyResult.data.length) {
    const list = await db.collection("families").limit(20).get()
    const codes = list.data.map(item => getFamilyInviteCode(item) || item._id).filter(Boolean)
    return {
      ...fail(`邀请码 ${inviteCode} 无效，没有找到对应家庭${codes.length ? `。当前可用邀请码：${codes.join("、")}` : ""}`),
      functionVersion: FUNCTION_VERSION,
      searchedCode: inviteCode,
      availableCodes: codes,
      env: context.ENV || ""
    }
  }

  const family = familyResult.data[0]
  const existing = await db.collection("family_members")
    .where({ openid })
    .limit(1)
    .get()

  if (existing.data.length) {
    if (existing.data[0].familyId === family._id) {
      return ok({
        familyId: family._id,
        alreadyJoined: true,
        functionVersion: FUNCTION_VERSION
      })
    }
    await Promise.all(existing.data.map(member => db.collection("family_members").doc(member._id).remove()))
  }

  await db.collection("family_members").add({
    data: {
      familyId: family._id,
      openid,
      role: "member",
      nicknameInFamily,
      notifyEnabled: false,
      createdAt: now(),
      updatedAt: now()
    }
  })

  return ok({
    familyId: family._id,
    switchedFamily: existing.data.length > 0,
    functionVersion: FUNCTION_VERSION,
    env: context.ENV || "",
    joinedCode: getFamilyInviteCode(family) || family._id
  })
}
