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

  if (task.status !== "claimed") {
    return fail("这条提醒还没有被认领")
  }

  if (task.claimedBy !== openid && task.createdBy !== openid && member.role !== "owner") {
    return fail("只有认领人、添加人或管理员可以完成", "FORBIDDEN")
  }

  await db.collection("supply_tasks").doc(taskId).update({
    data: {
      status: "done",
      completedBy: openid,
      completedAt: now(),
      updatedAt: now()
    }
  })

  return ok({ taskId })
}
