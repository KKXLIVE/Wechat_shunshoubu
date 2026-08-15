const { db, now, ok, fail, getOpenid } = require("./common")
const https = require("https")

const APP_ID = process.env.WECHAT_APP_ID || "wxdb3451dff599b6fe"

function requestJson(url) {
  return new Promise((resolve, reject) => {
    https.get(url, response => {
      let raw = ""
      response.on("data", chunk => {
        raw += chunk
      })
      response.on("end", () => {
        try {
          resolve(JSON.parse(raw))
        } catch (error) {
          reject(new Error(`微信接口返回解析失败：${raw}`))
        }
      })
    }).on("error", reject)
  })
}

async function getOpenidByCode(code) {
  const secret = process.env.WECHAT_APP_SECRET
  if (!secret) {
    throw new Error("缺少云函数环境变量 WECHAT_APP_SECRET")
  }
  if (!code) {
    throw new Error("缺少 wx.login 返回的 code")
  }
  const url = `https://api.weixin.qq.com/sns/jscode2session?appid=${APP_ID}&secret=${secret}&js_code=${code}&grant_type=authorization_code`
  const result = await requestJson(url)
  if (!result.openid) {
    throw new Error(`jscode2session 未返回 openid：${JSON.stringify(result)}`)
  }
  return result.openid
}

exports.main = async event => {
  let { openid, context } = getOpenid(event)
  let loginSource = openid ? "cloudContext" : ""
  const nickname = event.nickname || "微信用户"
  const avatarUrl = event.avatarUrl || ""

  if (!openid) {
    try {
      openid = await getOpenidByCode(event.code)
      loginSource = "wxLoginCode"
    } catch (error) {
      return fail(`${error.message}；hasCode=${event.code ? "yes" : "no"}；hasSecret=${process.env.WECHAT_APP_SECRET ? "yes" : "no"}；appid=${APP_ID}；context=${JSON.stringify(context)}`, "NO_OPENID")
    }
  }

  const existing = await db.collection("users")
    .where({ openid })
    .limit(1)
    .get()

  if (existing.data.length) {
    const user = existing.data[0]
    await db.collection("users").doc(user._id).update({
      data: {
        nickname,
        avatarUrl,
        updatedAt: now()
      }
    })
    return ok({
      openid,
      loginSource,
      user: {
        ...user,
        nickname,
        avatarUrl
      }
    })
  }

  const created = await db.collection("users").add({
    data: {
      openid,
      nickname,
      avatarUrl,
      createdAt: now(),
      updatedAt: now()
    }
  })

  return ok({
    openid,
    loginSource,
    user: {
      _id: created._id,
      openid,
      nickname,
      avatarUrl
    }
  })
}
