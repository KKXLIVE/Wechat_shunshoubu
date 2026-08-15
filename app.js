const { CLOUD_ENV_ID, USE_CLOUD, USE_SERVER } = require("./env")
const cloudApi = require("./utils/cloudApi")
const LOGIN_STORAGE_KEY = "shunshoubu_login"

App({
  onLaunch() {
    if (USE_CLOUD && !USE_SERVER && wx.cloud) {
      wx.cloud.init({
        env: CLOUD_ENV_ID,
        traceUser: true
      })
    }
    this.restoreLogin()
    if (USE_CLOUD) {
      this.login({}, { force: true }).catch(error => {
        console.error("automatic login failed", error)
      })
    }
  },

  restoreLogin() {
    try {
      const saved = wx.getStorageSync(LOGIN_STORAGE_KEY) || {}
      this.globalData.openid = saved.openid || ""
      this.globalData.token = saved.token || ""
      this.globalData.user = saved.user || null
    } catch (error) {
      console.warn("restore login failed", error)
    }
  },

  saveLogin() {
    try {
      wx.setStorageSync(LOGIN_STORAGE_KEY, {
        openid: this.globalData.openid,
        token: this.globalData.token,
        user: this.globalData.user
      })
    } catch (error) {
      console.warn("save login failed", error)
    }
  },

  login(profile = {}, options = {}) {
    if (this.loginPromise && !options.force) {
      return this.loginPromise
    }
    const promise = cloudApi.login(profile).then(response => {
      if (response.ok) {
        this.globalData.openid = response.openid
        this.globalData.token = response.token || ""
        this.globalData.user = response.user
        this.saveLogin()
      }
      return response
    }).catch(error => {
      console.error("login failed", error)
      return Promise.reject(error)
    }).finally(() => {
      if (this.loginPromise === promise) {
        this.loginPromise = null
      }
    })
    this.loginPromise = promise
    return promise
  },

  ensureLogin() {
    if (!USE_CLOUD) {
      return Promise.resolve({ ok: true })
    }
    if (this.loginPromise) {
      return this.loginPromise
    }
    if (this.globalData.openid && this.globalData.token) {
      return Promise.resolve({
        ok: true,
        openid: this.globalData.openid,
        user: this.globalData.user
      })
    }
    return this.login()
  },

  globalData: {
    openid: "",
    token: "",
    user: null,
    currentUser: {
      id: "u_mom",
      name: "妈妈",
      role: "owner"
    },
    familyId: "family_001"
  }
})
