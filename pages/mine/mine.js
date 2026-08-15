const store = require("../../utils/store")
const cloudApi = require("../../utils/cloudApi")
const { USE_CLOUD } = require("../../env")

Page({
  data: {
    useCloud: USE_CLOUD,
    hasFamily: true,
    family: {},
    currentUser: {},
    wxProfile: {},
    profileForm: {
      nickname: "",
      avatarUrl: ""
    },
    createdCount: 0,
    claimedCount: 0
  },

  onShow() {
    this.refresh()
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
    const rawUser = store.getCurrentUser(state)
    const currentUser = {
      ...rawUser,
      icon: rawUser.name.slice(0, 1)
    }
    this.setData({
      family: state.family,
      currentUser,
      createdCount: state.tasks.filter(task => task.createdBy === currentUser.id).length,
      claimedCount: state.tasks.filter(task => task.claimedBy === currentUser.id).length
    })
  },

  async refreshFromCloud() {
    try {
      const app = getApp()
      await app.ensureLogin()
      const profile = app.globalData.user || {}
      const response = await cloudApi.getHomeData()
      if (!response.hasFamily) {
        this.setData({
          hasFamily: false,
          family: { name: "未加入家庭" },
          currentUser: { name: "我", icon: "我", role: "未加入", notifyEnabled: false },
          wxProfile: profile,
          profileForm: {
            nickname: profile.nickname || "",
            avatarUrl: profile.avatarUrl || ""
          },
          createdCount: 0,
          claimedCount: 0
        })
        return
      }
      const currentMember = response.members.find(member => member.openid === response.currentOpenid) || {}
      const name = currentMember.nicknameInFamily || "我"
      this.setData({
        hasFamily: true,
        family: response.family,
        currentUser: {
          id: response.currentOpenid,
          name,
          icon: name.slice(0, 1),
          role: currentMember.role === "owner" ? "管理员" : "成员",
          notifyEnabled: currentMember.notifyEnabled
        },
        wxProfile: profile,
        profileForm: {
          nickname: profile.nickname || "",
          avatarUrl: profile.avatarUrl || ""
        },
        createdCount: response.tasks.filter(task => task.createdBy === response.currentOpenid).length,
        claimedCount: response.tasks.filter(task => task.claimedBy === response.currentOpenid).length
      })
    } catch (error) {
      wx.showToast({ title: error.message || "服务器读取失败", icon: "none" })
    }
  },

  handleAvatarChoose(event) {
    this.setData({
      "profileForm.avatarUrl": event.detail.avatarUrl
    })
  },

  handleNicknameInput(event) {
    this.setData({
      "profileForm.nickname": event.detail.value || ""
    })
  },

  async handleWechatLogin() {
    if (!USE_CLOUD) return
    const nickname = String(this.data.profileForm.nickname || "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 16) || "微信用户"
    try {
      wx.showLoading({ title: "正在保存" })
      const app = getApp()
      await app.login({
        nickname,
        avatarUrl: this.data.profileForm.avatarUrl || ""
      }, { force: true })
      await this.refresh()
      wx.showToast({ title: "资料已保存", icon: "success" })
    } catch (error) {
      wx.showToast({ title: error.message || "登录失败", icon: "none" })
    } finally {
      wx.hideLoading()
    }
  }
})
