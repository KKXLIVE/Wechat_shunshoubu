const { db, now, ok, fail, createDefaultItems, getOpenid } = require("./common")

const FUNCTION_VERSION = "createFamily-20260719-cloud-only-v1"

function makeInviteCode() {
  return Math.random().toString(36).slice(2, 8).toUpperCase()
}

function getCreatedId(result = {}) {
  return result._id || result.id || result.ID || result.insertedId || ""
}

exports.main = async event => {
  const { openid, context } = getOpenid(event)
  const name = String(event.name || "我们家").trim()
  const nicknameInFamily = String(event.nicknameInFamily || "我").trim()

  if (!openid) {
    return fail(`未获取到微信 openid。context=${JSON.stringify(context)}`, "NO_OPENID")
  }

  if (!name) {
    return fail("请输入家庭名称")
  }

  const userResult = await db.collection("users")
    .where({ openid })
    .limit(1)
    .get()
  if (!userResult.data.length) {
    await db.collection("users").add({
      data: {
        openid,
        nickname: nicknameInFamily || "微信用户",
        avatarUrl: "",
        createdAt: now(),
        updatedAt: now()
      }
    })
  }

  const existedMember = await db.collection("family_members")
    .where({ openid })
    .limit(1)
    .get()

  if (existedMember.data.length) {
    const existingFamilyId = existedMember.data[0].familyId
    let family = null
    try {
      const familyResult = await db.collection("families").doc(existingFamilyId).get()
      family = {
        ...familyResult.data,
        _id: existingFamilyId
      }
    } catch (error) {
      return fail("你已有家庭成员记录，但家庭数据不存在，请检查 families 集合", "BROKEN_FAMILY")
    }
    return ok({
      familyId: existingFamilyId,
      family: {
        ...family,
        inviteCode: family.inviteCode || family.invitedCode || ""
      },
      inviteCode: family.inviteCode || family.invitedCode || "",
      alreadyJoined: true,
      functionVersion: FUNCTION_VERSION
    })
  }

  const inviteCode = makeInviteCode()
  const familyResult = await db.collection("families").add({
    data: {
      name,
      creatorOpenid: openid,
      inviteCode,
      invitedCode: inviteCode,
      createdAt: now(),
      updatedAt: now()
    }
  })
  const familyId = getCreatedId(familyResult)

  if (!familyId) {
    return fail(`家庭记录已尝试创建，但云数据库没有返回记录ID：${JSON.stringify(familyResult)}`, "NO_FAMILY_ID")
  }

  await db.collection("family_members").add({
    data: {
      familyId,
      openid,
      role: "owner",
      nicknameInFamily,
      notifyEnabled: false,
      createdAt: now(),
      updatedAt: now()
    }
  })

  await createDefaultItems(familyId)

  return ok({
    familyId,
    inviteCode,
    family: {
      _id: familyId,
      name,
      inviteCode,
      invitedCode: inviteCode,
      creatorOpenid: openid
    },
    functionVersion: FUNCTION_VERSION
  })
}
