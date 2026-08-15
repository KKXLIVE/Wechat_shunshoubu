const store = require("../../utils/store")
const cloudApi = require("../../utils/cloudApi")
const { USE_CLOUD } = require("../../env")

const fallbackItems = [
  { name: "米", quickQuantities: ["一袋", "两袋", "不限"] },
  { name: "油", quickQuantities: ["一桶", "两桶", "不限"] },
  { name: "盐", quickQuantities: ["一包", "两包", "不限"] },
  { name: "鸡蛋", quickQuantities: ["10 个", "30 个", "不限"] },
  { name: "牛奶", quickQuantities: ["1 盒", "1 箱", "不限"] },
  { name: "纸巾", quickQuantities: ["1 提", "2 提", "不限"] },
  { name: "垃圾袋", quickQuantities: ["1 卷", "2 卷", "不限"] },
  { name: "洗衣液", quickQuantities: ["1 瓶", "2 瓶", "不限"] },
  { name: "洗洁精", quickQuantities: ["1 瓶", "2 瓶", "不限"] },
  { name: "牙膏", quickQuantities: ["1 支", "2 支", "不限"] }
]

function decorateTasks(state) {
  const pushedMemberCount = Math.max(state.members.length - 1, 0)
  return state.tasks
    .filter(task => task.status === "pending" || task.status === "claimed")
    .map(task => ({
      ...task,
      createdByName: task.createdByName || store.getMemberName(state, task.createdBy),
      claimedByName: task.claimedByName || store.getMemberName(state, task.claimedBy),
      statusText: task.status === "pending" ? "等待认领" : "已认领",
      flowText: task.status === "pending" ? `已同步给 ${pushedMemberCount} 位家人` : `${task.claimedByName || store.getMemberName(state, task.claimedBy)}已接单`,
      actionHint: task.status === "pending" ? "家人打开小程序后可认领" : "其他成员会看到无需重复购买",
      isMine: task.createdBy === state.currentUserId
    }))
}

function decorateCommonItems(items) {
  return items.map(item => ({
    ...item,
    quantities: item.quantities || item.quickQuantities || ["不限"],
    icon: item.name.slice(0, 1)
  }))
}

Page({
  data: {
    family: {},
    hasFamily: true,
    currentUser: {},
    commonItems: [],
    activeTasks: [],
    pendingCount: 0,
    claimedCount: 0,
    doneTodayCount: 0,
    myPublishedCount: 0,
    pushedMemberCount: 0,
    sheetVisible: false,
    selectedItem: {},
    quantityOptions: ["不限"],
    selectedQuantity: "不限",
    note: "",
    isCustom: false,
    customName: ""
  },

  onLoad() {
    this.refresh()
  },

  onShow() {
    this.refresh()
  },

  onPullDownRefresh() {
    this.refresh()
    wx.stopPullDownRefresh()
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
    const todayStart = new Date().setHours(0, 0, 0, 0)
    const activeTasks = decorateTasks(state)
    const currentUser = store.getCurrentUser(state)
    this.setData({
      family: state.family,
      currentUser,
      commonItems: decorateCommonItems(state.commonItems),
      activeTasks,
      pendingCount: activeTasks.filter(task => task.status === "pending").length,
      claimedCount: activeTasks.filter(task => task.status === "claimed").length,
      doneTodayCount: state.tasks.filter(task => task.status === "done" && task.completedAt >= todayStart).length,
      myPublishedCount: activeTasks.filter(task => task.createdBy === currentUser.id).length,
      pushedMemberCount: Math.max(state.members.length - 1, 0)
    })
  },

  async refreshFromCloud() {
    try {
      const app = getApp()
      await app.ensureLogin()
      const response = await cloudApi.getHomeData()
      if (!response.hasFamily) {
        this.setData({
          hasFamily: false,
          family: { name: "还没有家庭" },
          currentUser: { id: response.currentOpenid || "", name: "我" },
          commonItems: decorateCommonItems(fallbackItems),
          activeTasks: [],
          pendingCount: 0,
          claimedCount: 0,
          doneTodayCount: 0,
          myPublishedCount: 0,
          pushedMemberCount: 0
        })
        return
      }

      const currentMember = response.members.find(member => member.openid === response.currentOpenid) || {}
      const state = {
        family: response.family,
        members: response.members.map(member => ({
          id: member.openid,
          name: member.nicknameInFamily || "家人",
          role: member.role,
          notifyEnabled: member.notifyEnabled
        })),
        currentUserId: response.currentOpenid,
        commonItems: response.commonItems.length ? response.commonItems : fallbackItems,
        tasks: response.tasks.map(task => ({
          ...task,
          id: task._id,
          createdByName: task.createdByName,
          claimedByName: task.claimedByName
        }))
      }
      const activeTasks = decorateTasks(state)
      this.setData({
        hasFamily: true,
        family: response.family,
        currentUser: {
          id: response.currentOpenid,
          name: currentMember.nicknameInFamily || "我",
          role: currentMember.role || "member"
        },
        commonItems: decorateCommonItems(state.commonItems),
        activeTasks,
        pendingCount: activeTasks.filter(task => task.status === "pending").length,
        claimedCount: activeTasks.filter(task => task.status === "claimed").length,
        doneTodayCount: 0,
        myPublishedCount: activeTasks.filter(task => task.createdBy === response.currentOpenid).length,
        pushedMemberCount: Math.max(response.members.length - 1, 0)
      })
    } catch (error) {
      wx.showToast({ title: error.message || "服务器读取失败", icon: "none" })
    }
  },

  openAddSheet(event) {
    const selectedItem = this.data.commonItems[event.currentTarget.dataset.index]
    this.setData({
      sheetVisible: true,
      selectedItem,
      quantityOptions: selectedItem.quantities || ["不限"],
      selectedQuantity: (selectedItem.quantities && selectedItem.quantities[0]) || "不限",
      note: "",
      isCustom: false,
      customName: ""
    })
  },

  openCustomSheet() {
    this.setData({
      sheetVisible: true,
      selectedItem: { name: "" },
      quantityOptions: ["不限", "少量", "多买点"],
      selectedQuantity: "不限",
      note: "",
      isCustom: true,
      customName: ""
    })
  },

  closeSheet() {
    this.setData({ sheetVisible: false })
  },

  noop() {},

  selectQuantity(event) {
    this.setData({ selectedQuantity: event.currentTarget.dataset.value })
  },

  handleNoteInput(event) {
    this.setData({ note: event.detail.value })
  },

  handleCustomNameInput(event) {
    this.setData({ customName: event.detail.value })
  },

  async handleAddTask() {
    const itemName = this.data.isCustom ? this.data.customName.trim() : this.data.selectedItem.name
    if (!itemName) {
      wx.showToast({ title: "先写要买什么", icon: "none" })
      return
    }
    if (USE_CLOUD && !this.data.family._id) {
      wx.showToast({ title: "请先创建家庭", icon: "none" })
      wx.switchTab({ url: "/pages/family/family" })
      return
    }
    if (USE_CLOUD) {
      try {
        wx.showLoading({ title: "正在推送" })
        await cloudApi.addSupplyTask({
          familyId: this.data.family._id,
          itemName,
          quantity: this.data.selectedQuantity,
          note: this.data.note
        })
        this.setData({ sheetVisible: false })
        await this.refresh()
        wx.showToast({ title: "已推送", icon: "success" })
      } catch (error) {
        wx.showToast({ title: error.message || "推送失败", icon: "none" })
      } finally {
        wx.hideLoading()
      }
      return
    }
    store.addTask({
      itemName,
      quantity: this.data.selectedQuantity,
      note: this.data.note
    })
    this.setData({ sheetVisible: false })
    this.refresh()
    wx.showToast({ title: "已推送", icon: "success" })
  },

  async handleClaim(event) {
    if (USE_CLOUD) {
      try {
        await cloudApi.claimSupplyTask(event.currentTarget.dataset.id)
        await this.refresh()
        wx.showToast({ title: "已认领", icon: "success" })
      } catch (error) {
        wx.showToast({ title: error.message || "认领失败", icon: "none" })
        this.refresh()
      }
      return
    }
    const result = store.claimTask(event.currentTarget.dataset.id)
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: "none" })
      this.refresh()
      return
    }
    this.refresh()
    wx.showToast({ title: "已认领", icon: "success" })
  },

  async handleComplete(event) {
    if (USE_CLOUD) {
      try {
        await cloudApi.completeSupplyTask(event.currentTarget.dataset.id)
        await this.refresh()
        wx.showToast({ title: "已买到", icon: "success" })
      } catch (error) {
        wx.showToast({ title: error.message || "操作失败", icon: "none" })
      }
      return
    }
    const result = store.completeTask(event.currentTarget.dataset.id)
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: "none" })
      return
    }
    this.refresh()
    wx.showToast({ title: "已买到", icon: "success" })
  },

  async handleCancelClaim(event) {
    if (USE_CLOUD) {
      try {
        await cloudApi.cancelClaim(event.currentTarget.dataset.id)
        await this.refresh()
        wx.showToast({ title: "已取消", icon: "success" })
      } catch (error) {
        wx.showToast({ title: error.message || "取消失败", icon: "none" })
      }
      return
    }
    const result = store.cancelClaim(event.currentTarget.dataset.id)
    if (!result.ok) {
      wx.showToast({ title: result.message, icon: "none" })
      return
    }
    this.refresh()
    wx.showToast({ title: "已取消", icon: "success" })
  },

  showUserSheet() {
    const state = store.getState()
    wx.showActionSheet({
      itemList: state.members.map(member => member.name),
      success: res => {
        const selected = state.members[res.tapIndex]
        store.switchUser(selected.id)
        this.refresh()
      }
    })
  },

  goFamily() {
    wx.switchTab({ url: "/pages/family/family" })
  }
})
