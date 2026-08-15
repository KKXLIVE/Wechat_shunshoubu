const STORAGE_KEY = "shunshoubu_demo_state"

const defaultState = {
  family: {
    id: "family_001",
    name: "我们家",
    inviteCode: "HOME88"
  },
  members: [
    { id: "u_mom", name: "妈妈", role: "管理员", notifyEnabled: true },
    { id: "u_dad", name: "爸爸", role: "成员", notifyEnabled: true },
    { id: "u_kid", name: "小雨", role: "成员", notifyEnabled: false }
  ],
  currentUserId: "u_mom",
  commonItems: [
    { name: "米", quantities: ["一袋", "两袋", "不限"] },
    { name: "油", quantities: ["一桶", "两桶", "不限"] },
    { name: "盐", quantities: ["一包", "两包", "不限"] },
    { name: "鸡蛋", quantities: ["10 个", "30 个", "不限"] },
    { name: "牛奶", quantities: ["1 盒", "1 箱", "不限"] },
    { name: "纸巾", quantities: ["1 提", "2 提", "不限"] },
    { name: "垃圾袋", quantities: ["1 卷", "2 卷", "不限"] },
    { name: "洗衣液", quantities: ["1 瓶", "2 瓶", "不限"] },
    { name: "洗洁精", quantities: ["1 瓶", "2 瓶", "不限"] },
    { name: "牙膏", quantities: ["1 支", "2 支", "不限"] }
  ],
  tasks: [
    {
      id: "task_001",
      itemName: "纸巾",
      quantity: "1 提",
      note: "卫生间快没了",
      status: "pending",
      createdBy: "u_mom",
      claimedBy: "",
      completedBy: "",
      createdAt: 1784380800000,
      claimedAt: 0,
      completedAt: 0
    },
    {
      id: "task_002",
      itemName: "牛奶",
      quantity: "1 箱",
      note: "",
      status: "claimed",
      createdBy: "u_kid",
      claimedBy: "u_dad",
      completedBy: "",
      createdAt: 1784382600000,
      claimedAt: 1784383200000,
      completedAt: 0
    }
  ]
}

function clone(value) {
  return JSON.parse(JSON.stringify(value))
}

function getState() {
  const saved = wx.getStorageSync(STORAGE_KEY)
  if (saved && saved.family) {
    return saved
  }
  const initialState = clone(defaultState)
  wx.setStorageSync(STORAGE_KEY, initialState)
  return initialState
}

function setState(nextState) {
  wx.setStorageSync(STORAGE_KEY, nextState)
  return nextState
}

function resetState() {
  const initialState = clone(defaultState)
  wx.setStorageSync(STORAGE_KEY, initialState)
  return initialState
}

function getCurrentUser(state) {
  return state.members.find(member => member.id === state.currentUserId) || state.members[0]
}

function getMemberName(state, userId) {
  const member = state.members.find(item => item.id === userId)
  return member ? member.name : "家人"
}

function addTask(payload) {
  const state = getState()
  const now = Date.now()
  const task = {
    id: `task_${now}`,
    itemName: payload.itemName,
    quantity: payload.quantity || "不限",
    note: payload.note || "",
    status: "pending",
    createdBy: state.currentUserId,
    claimedBy: "",
    completedBy: "",
    createdAt: now,
    claimedAt: 0,
    completedAt: 0
  }
  state.tasks.unshift(task)
  setState(state)
  return task
}

function claimTask(taskId) {
  const state = getState()
  const task = state.tasks.find(item => item.id === taskId)
  if (!task) {
    return { ok: false, message: "这条提醒不存在" }
  }
  if (task.status !== "pending") {
    return { ok: false, message: "已经有人认领了" }
  }
  task.status = "claimed"
  task.claimedBy = state.currentUserId
  task.claimedAt = Date.now()
  setState(state)
  return { ok: true, task }
}

function cancelClaim(taskId) {
  const state = getState()
  const task = state.tasks.find(item => item.id === taskId)
  if (!task || task.status !== "claimed") {
    return { ok: false, message: "当前不能取消认领" }
  }
  if (task.claimedBy !== state.currentUserId) {
    return { ok: false, message: "只有认领人可以取消" }
  }
  task.status = "pending"
  task.claimedBy = ""
  task.claimedAt = 0
  setState(state)
  return { ok: true, task }
}

function completeTask(taskId) {
  const state = getState()
  const task = state.tasks.find(item => item.id === taskId)
  if (!task) {
    return { ok: false, message: "这条提醒不存在" }
  }
  if (task.status !== "claimed") {
    return { ok: false, message: "先认领后再完成" }
  }
  if (task.claimedBy !== state.currentUserId) {
    return { ok: false, message: "只有认领人可以完成" }
  }
  task.status = "done"
  task.completedBy = state.currentUserId
  task.completedAt = Date.now()
  setState(state)
  return { ok: true, task }
}

function switchUser(userId) {
  const state = getState()
  const exists = state.members.some(member => member.id === userId)
  if (exists) {
    state.currentUserId = userId
    setState(state)
  }
  return getState()
}

function addMember(name) {
  const state = getState()
  const trimmedName = String(name || "").trim()
  if (!trimmedName) {
    return { ok: false, message: "请输入成员称呼" }
  }
  const member = {
    id: `u_${Date.now()}`,
    name: trimmedName,
    role: "成员",
    notifyEnabled: true
  }
  state.members.push(member)
  setState(state)
  return { ok: true, member }
}

module.exports = {
  getState,
  setState,
  resetState,
  getCurrentUser,
  getMemberName,
  addTask,
  claimTask,
  cancelClaim,
  completeTask,
  switchUser,
  addMember
}
