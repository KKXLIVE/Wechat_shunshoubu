const store = require("../../utils/store")
const cloudApi = require("../../utils/cloudApi")
const { USE_CLOUD } = require("../../env")

function withTimeout(promise, timeout, message) {
  let timer
  const timeoutPromise = new Promise((resolve, reject) => {
    timer = setTimeout(() => reject(new Error(message)), timeout)
  })
  return Promise.race([promise, timeoutPromise]).finally(() => clearTimeout(timer))
}

Page({
  data: {
    useCloud: USE_CLOUD,
    hasFamily: false,
    family: {},
    members: [],
    currentUser: {},
    familyName: "我们家",
    nicknameInFamily: "我",
    inviteCode: "",
    mode: "create",
    isLoggedIn: false,
    connectionState: "connecting",
    connectionMessage: "正在连接家庭服务...",
    isSubmitting: false
  },

  onLoad(options) {
    if (options.inviteCode) {
      this.setData({
        inviteCode: String(options.inviteCode).toUpperCase(),
        mode: "join"
      })
    }
  },

  onShow() {
    this.refresh()
  },

  onShareAppMessage() {
    const inviteCode = this.data.family.inviteCode || this.data.family.invitedCode || ""
    if (!inviteCode) {
      wx.showToast({ title: "当前家庭没有邀请码", icon: "none" })
    }
    return {
      title: "加入我的顺手补家庭清单",
      path: `/pages/family/family?inviteCode=${inviteCode}`
    }
  },

  async refresh() {
    if (USE_CLOUD) {
      await this.refreshFromCloud()
      return
    }
    this.refreshFromLocal()
  },

  refreshFromLocal() {
    const state = store.getState()
    this.setData({
      hasFamily: true,
      family: state.family,
      members: state.members.map(member => ({
        ...member,
        icon: member.name.slice(0, 1)
      })),
      currentUser: store.getCurrentUser(state)
    })
  },

  async refreshFromCloud() {
    try {
      const app = getApp()
      this.setData({
        connectionState: "connecting",
        connectionMessage: "正在连接家庭服务..."
      })
      await withTimeout(app.ensureLogin(), 8000, "家庭服务连接超时")
      this.setData({
        isLoggedIn: true,
        connectionState: "ready",
        connectionMessage: ""
      })
      const response = await withTimeout(cloudApi.getHomeData(), 8000, "家庭数据读取超时")
      if (!response.hasFamily) {
        this.setData({
          hasFamily: false,
          family: {},
          members: [],
          currentUser: {}
        })
        return
      }
      const currentMember = response.members.find(member => member.openid === response.currentOpenid) || {}
      this.setData({
        hasFamily: true,
        family: {
          ...response.family,
          _id: response.family._id || response.family.id || response.familyId || ""
        },
        members: response.members.map(member => ({
          id: member.openid,
          name: member.nicknameInFamily || "家人",
          icon: (member.nicknameInFamily || "家").slice(0, 1),
          role: member.role === "owner" ? "管理员" : "成员",
          notifyEnabled: member.notifyEnabled
        })),
        currentUser: {
          id: response.currentOpenid,
          name: currentMember.nicknameInFamily || "我"
        }
      })
    } catch (error) {
      const message = error.message || "服务器读取失败"
      this.setData({
        isLoggedIn: false,
        hasFamily: false,
        connectionState: "error",
        connectionMessage: `${message}，点击重试`
      })
    }
  },

  async retryConnection() {
    if (this.data.connectionState === "connecting") return
    this.setData({
      connectionState: "connecting",
      connectionMessage: "正在重新连接家庭服务..."
    })
    try {
      await withTimeout(getApp().login({}, { force: true }), 8000, "家庭服务连接超时")
    } catch (error) {
      this.setData({
        isLoggedIn: false,
        connectionState: "error",
        connectionMessage: `${error.message || "重新连接失败"}，点击重试`
      })
      return
    }
    this.refresh()
  },

  handleFamilyNameInput(event) {
    this.setData({ familyName: event.detail.value })
  },

  handleNicknameInput(event) {
    this.setData({ nicknameInFamily: event.detail.value })
  },

  handleInviteCodeInput(event) {
    this.setData({ inviteCode: event.detail.value.toUpperCase() })
  },

  switchMode(event) {
    this.setData({ mode: event.currentTarget.dataset.mode })
  },

  async handleCreateFamily() {
    if (!USE_CLOUD) return
    if (this.data.isSubmitting) return
    const familyName = this.data.familyName.trim()
    const nicknameInFamily = this.data.nicknameInFamily.trim()
    if (!familyName) {
      wx.showToast({ title: "请输入家庭名称", icon: "none" })
      return
    }
    try {
      const app = getApp()
      this.setData({ isSubmitting: true })
      wx.showLoading({ title: "正在连接" })
      await app.ensureLogin()
      wx.hideLoading()
      wx.showLoading({ title: "正在创建" })
      const response = await cloudApi.createFamily({
        name: familyName,
        nicknameInFamily: nicknameInFamily || "我"
      })
      if (!response.familyId) {
        const error = new Error("createFamily 返回成功，但没有返回 familyId")
        error.detail = response
        throw error
      }
      await this.refresh()
      wx.showToast({ title: response.alreadyJoined ? "已进入家庭" : "创建成功", icon: "success" })
      setTimeout(() => {
        wx.switchTab({ url: "/pages/index/index" })
      }, 600)
    } catch (error) {
      wx.showModal({
        title: "创建失败",
        content: error.message || "服务器暂时不可用，请稍后重试",
        showCancel: false
      })
    } finally {
      wx.hideLoading()
      this.setData({ isSubmitting: false })
    }
  },

  async handleJoinFamily() {
    if (!USE_CLOUD) return
    if (this.data.isSubmitting) return
    const inviteCode = this.data.inviteCode.trim().toUpperCase()
    const nicknameInFamily = this.data.nicknameInFamily.trim()
    if (!inviteCode) {
      wx.showToast({ title: "请输入邀请码", icon: "none" })
      return
    }
    try {
      this.setData({ isSubmitting: true })
      wx.showLoading({ title: "正在连接" })
      await getApp().ensureLogin()
      wx.hideLoading()
      wx.showLoading({ title: "正在加入" })
      const response = await cloudApi.joinFamily({
        inviteCode,
        nicknameInFamily: nicknameInFamily || "我"
      })
      if (!response.familyId) {
        const error = new Error("joinFamily 返回成功，但没有返回 familyId")
        error.detail = response
        throw error
      }
      await this.refresh()
      wx.showToast({ title: "加入成功", icon: "success" })
      setTimeout(() => {
        wx.switchTab({ url: "/pages/index/index" })
      }, 600)
    } catch (error) {
      wx.showModal({
        title: "加入失败",
        content: error.message || "服务器暂时不可用，请稍后重试",
        showCancel: false
      })
    } finally {
      wx.hideLoading()
      this.setData({ isSubmitting: false })
    }
  },

  async handleLeaveFamily() {
    if (!USE_CLOUD) return
    let familyId = this.data.family._id || this.data.family.id || ""
    if (!familyId) {
      try {
        wx.showLoading({ title: "正在同步" })
        await getApp().ensureLogin()
        const response = await cloudApi.getHomeData()
        familyId = response.family && (response.family._id || response.family.id || response.familyId)
      } catch (error) {
        wx.showToast({ title: error.message || "家庭信息同步失败", icon: "none" })
        return
      } finally {
        wx.hideLoading()
      }
    }
    if (!familyId) {
      wx.showToast({ title: "没有找到当前家庭", icon: "none" })
      await this.refresh()
      return
    }
    wx.showModal({
      title: "退出当前家庭？",
      content: "退出后你将离开当前家庭空间，可以重新创建或加入其他家庭。原家庭数据不会被删除。",
      confirmText: "退出",
      confirmColor: "#b5472f",
      success: async result => {
        if (!result.confirm) return
        try {
          wx.showLoading({ title: "正在退出" })
          await getApp().ensureLogin()
          await cloudApi.leaveFamily(familyId)
          this.setData({
            hasFamily: false,
            family: {},
            members: [],
            currentUser: {},
            mode: "join",
            inviteCode: ""
          })
          wx.showToast({ title: "已退出", icon: "success" })
        } catch (error) {
          wx.showModal({
            title: "退出失败",
            content: error.message || "请稍后再试",
            showCancel: false
          })
        } finally {
          wx.hideLoading()
        }
      }
    })
  },

  handleCopyInviteCode() {
    const inviteCode = this.data.family.inviteCode || this.data.family.invitedCode
    if (!inviteCode) {
      wx.showToast({ title: "暂无邀请码", icon: "none" })
      return
    }
    wx.setClipboardData({
      data: inviteCode,
      success: () => {
        wx.showToast({ title: "已复制邀请码", icon: "success" })
      }
    })
  }
})
