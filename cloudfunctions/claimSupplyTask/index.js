const { db, now, ok, fail, assertFamilyMember, getOpenid } = require("./common")

exports.main = async event => {
  const { openid, context } = getOpenid(event)
  const taskId = event.taskId

  if (!openid) {
    return fail(`未获取到微信 openid。context=${JSON.stringify(context)}`, "NO_OPENID")
  }

  if (!taskId) {
    return fail("缺少任务 ID")
  }

  const taskResult = await db.collection("supply_tasks").doc(taskId).get()
  const task = taskResult.data

  if (!task) {
    return fail("这条提醒不存在")
  }

  const member = await assertFamilyMember(task.familyId, openid)
  if (!member) {
    return fail("你不属于这个家庭", "FORBIDDEN")
  }

  if (task.status !== "pending") {
    return fail("已经被别人认领了", "TASK_NOT_PENDING")
  }

  const updateResult = await db.collection("supply_tasks")
    .where({
      _id: taskId,
      status: "pending"
    })
    .update({
      data: {
        status: "claimed",
        claimedBy: openid,
        claimedAt: now(),
        updatedAt: now()
      }
    })

  if (!updateResult.stats.updated) {
    return fail("已经被别人认领了", "TASK_NOT_PENDING")
  }

  return ok({ taskId })
}
