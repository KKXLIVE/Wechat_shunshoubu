const { db, ok, getOpenid } = require("./common")

async function countCollection(name) {
  try {
    const result = await db.collection(name).count()
    return {
      name,
      ok: true,
      total: result.total
    }
  } catch (error) {
    return {
      name,
      ok: false,
      message: error.message || String(error)
    }
  }
}

exports.main = async event => {
  const { openid, context } = getOpenid(event)
  const { APPID, ENV } = context
  const collections = [
    "users",
    "families",
    "family_members",
    "supply_tasks",
    "common_items"
  ]

  const checks = await Promise.all(collections.map(countCollection))

  let membership = null
  try {
    const memberResult = await db.collection("family_members")
      .where({ openid })
      .limit(1)
      .get()
    membership = memberResult.data[0] || null
  } catch (error) {
    membership = {
      error: error.message || String(error)
    }
  }

  return ok({
    openid,
    appid: APPID,
    env: ENV,
    context,
    eventUserInfo: event.userInfo || {},
    collections: checks,
    membership
  })
}
