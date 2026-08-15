const { API_BASE_URL, USE_SERVER } = require("../env")

function getAppData() {
  const app = typeof getApp === "function" ? getApp() : null
  return app && app.globalData ? app.globalData : {}
}

function requestApi(name, data = {}) {
  const baseUrl = String(API_BASE_URL || "").replace(/\/$/, "")
  if (!baseUrl || baseUrl.indexOf("你的域名") !== -1) {
    return Promise.reject(new Error("请先在 env.js 里配置 API_BASE_URL 为你的服务器 HTTPS 域名"))
  }

  const appData = getAppData()
  const payload = name === "login" || !appData.openid ? data : {
    ...data,
    openid: appData.openid
  }
  const header = {
    "content-type": "application/json"
  }
  if (appData.token) {
    header.Authorization = `Bearer ${appData.token}`
  }

  return new Promise((resolve, reject) => {
    wx.request({
      url: `${baseUrl}/api/${name}`,
      method: "POST",
      timeout: 15000,
      data: payload,
      header,
      success: result => {
        const response = result.data || {}
        if (result.statusCode < 200 || result.statusCode >= 300 || response.ok === false) {
          const error = new Error(response.message || `${name} 请求失败`)
          error.code = response.code
          error.detail = response
          reject(error)
          return
        }
        resolve(response)
      },
      fail: error => {
        const message = String(error.errMsg || "")
        if (message.indexOf("timeout") !== -1) {
          reject(new Error("服务器连接超时，请检查网络后重试"))
          return
        }
        reject(new Error(message || `${name} 请求失败`))
      }
    })
  })
}

function callFunction(name, data = {}) {
  if (USE_SERVER) {
    return requestApi(name, data)
  }
  if (!wx.cloud) {
    return Promise.reject(new Error("当前基础库不支持 wx.cloud，请确认使用微信小程序环境"))
  }
  const appData = getAppData()
  const payload = name === "login" || !appData.openid ? data : {
    ...data,
    openid: appData.openid
  }
  return wx.cloud.callFunction({
    name,
    data: payload
  }).then(result => {
    const response = result.result || {}
    if (response.ok === false) {
      const error = new Error(response.message || "云函数调用失败")
      error.code = response.code
      error.detail = response
      return Promise.reject(error)
    }
    return response
  }).catch(error => {
    const message = error.message || error.errMsg || `${name} 调用失败`
    const wrapped = new Error(`${name}: ${message}`)
    wrapped.original = error
    return Promise.reject(wrapped)
  })
}

function setLoginState(response) {
  const appData = getAppData()
  appData.openid = response.openid || ""
  appData.token = response.token || appData.token || ""
  appData.user = response.user || null
}

function login(profile = {}) {
  return new Promise((resolve, reject) => {
    let loginTimedOut = false
    const loginTimer = setTimeout(() => {
      loginTimedOut = true
      reject(new Error("微信登录超时，请点击重试"))
    }, 10000)
    wx.login({
      success: result => {
        clearTimeout(loginTimer)
        if (loginTimedOut) return
        if (!result.code) {
          reject(new Error("wx.login 未返回 code"))
          return
        }
        callFunction("login", {
          ...profile,
          code: result.code
        }).then(response => {
          if (!response.openid) {
            reject(new Error(response.message || "登录成功但没有返回 openid"))
            return
          }
          setLoginState(response)
          resolve(response)
        }).catch(reject)
      },
      fail: error => {
        clearTimeout(loginTimer)
        if (loginTimedOut) return
        reject(new Error(error.errMsg || "wx.login 调用失败"))
      }
    })
  })
}

function getCurrentOpenid() {
  return getAppData().openid || ""
}

function requireOpenid(actionText = "继续操作") {
  const openid = getCurrentOpenid()
  if (!openid) {
    return Promise.reject(new Error(`登录尚未完成，请稍后再${actionText}`))
  }
  return Promise.resolve(openid)
}

function withOpenid(actionText, name, data = {}) {
  return requireOpenid(actionText).then(() => callFunction(name, data))
}

function createFamily(data) {
  return withOpenid("创建家庭", "createFamily", data)
}

function joinFamily(data) {
  return withOpenid("加入家庭", "joinFamily", data).then(response => {
    if (!response.familyId) {
      const error = new Error("joinFamily 没有返回 familyId")
      error.detail = response
      throw error
    }
    return response
  })
}

function leaveFamily(familyId) {
  return withOpenid("退出家庭", "leaveFamily", { familyId }).then(response => {
    if (response.ok) {
      const appData = getAppData()
      appData.familyId = ""
    }
    return response
  })
}

function getHomeData(familyId) {
  return withOpenid("查看家庭", "getHomeData", { familyId }).then(response => {
    if (response.hasFamily && response.family && response.family._id) {
      const appData = getAppData()
      appData.familyId = response.family._id
    }
    return response
  })
}

function getHistoryData(familyId) {
  return withOpenid("查看记录", "getHistoryData", { familyId })
}

function addSupplyTask(data) {
  return withOpenid("发布补货提醒", "addSupplyTask", data)
}

function claimSupplyTask(taskId) {
  return withOpenid("认领补货任务", "claimSupplyTask", { taskId })
}

function cancelClaim(taskId) {
  return withOpenid("取消认领", "cancelClaim", { taskId })
}

function completeSupplyTask(taskId) {
  return withOpenid("完成补货任务", "completeSupplyTask", { taskId })
}

module.exports = {
  callFunction,
  login,
  createFamily,
  joinFamily,
  leaveFamily,
  getHomeData,
  getHistoryData,
  addSupplyTask,
  claimSupplyTask,
  cancelClaim,
  completeSupplyTask
}
