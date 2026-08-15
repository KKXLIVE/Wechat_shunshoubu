const { db, _, now, ok, fail, assertFamilyMember, getOpenid } = require("./common")

exports.main = async event => {
  const { openid, context } = getOpenid(event)
  const familyId = event.familyId
  const itemName = String(event.itemName || "").trim()
  const quantity = String(event.quantity || "不限").trim()
  const note = String(event.note || "").trim()

  if (!openid) {
    return fail(`未获取到微信 openid。context=${JSON.stringify(context)}`, "NO_OPENID")
  }

  if (!familyId) {
    return fail("缺少家庭 ID")
  }
  if (!itemName) {
    return fail("请填写要买的东西")
  }

  const member = await assertFamilyMember(familyId, openid)
  if (!member) {
    return fail("你不属于这个家庭", "FORBIDDEN")
  }

  const duplicate = await db.collection("supply_tasks")
    .where({
      familyId,
      itemName,
      status: _.in(["pending", "claimed"])
    })
    .limit(1)
    .get()

  const taskResult = await db.collection("supply_tasks").add({
    data: {
      familyId,
      itemName,
      quantity: quantity || "不限",
      note,
      status: "pending",
      createdBy: openid,
      claimedBy: "",
      completedBy: "",
      createdAt: now(),
      claimedAt: null,
      completedAt: null,
      updatedAt: now()
    }
  })

  await db.collection("common_items")
    .where({ familyId, name: itemName })
    .update({
      data: {
        useCount: _.inc(1),
        updatedAt: now()
      }
    })

  return ok({
    taskId: taskResult._id,
    hasDuplicate: duplicate.data.length > 0
  })
}
