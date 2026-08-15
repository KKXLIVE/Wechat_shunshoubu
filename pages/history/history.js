const store = require("../../utils/store")
const cloudApi = require("../../utils/cloudApi")
const { USE_CLOUD } = require("../../env")

function formatTime(timestamp) {
  if (!timestamp) return ""
  const date = new Date(timestamp.$date || timestamp)
  const month = date.getMonth() + 1
  const day = date.getDate()
  const hour = String(date.getHours()).padStart(2, "0")
  const minute = String(date.getMinutes()).padStart(2, "0")
  return `${month}/${day} ${hour}:${minute}`
}

Page({
  data: {
    doneTasks: []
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
    const doneTasks = state.tasks
      .filter(task => task.status === "done")
      .sort((a, b) => b.completedAt - a.completedAt)
      .map(task => ({
        ...task,
        createdByName: store.getMemberName(state, task.createdBy),
        completedByName: store.getMemberName(state, task.completedBy),
        completedText: formatTime(task.completedAt)
      }))
    this.setData({ doneTasks })
  },

  async refreshFromCloud() {
    try {
      const app = getApp()
      await app.ensureLogin()
      const response = await cloudApi.getHistoryData()
      const tasks = Array.isArray(response.tasks) ? response.tasks : []
      const doneTasks = tasks.map(task => ({
        ...task,
        id: task._id,
        completedText: formatTime(task.completedAt)
      }))
      this.setData({ doneTasks })
    } catch (error) {
      wx.showToast({ title: error.message || "读取失败", icon: "none" })
    }
  }
})
