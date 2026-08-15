const { db, ok, fail, assertFamilyMember, getMemberNameMap, getOpenid } = require("./common")

exports.main = async event => {
  const { openid, context } = getOpenid(event)
  let familyId = event.familyId

  if (!openid) {
    return fail(`未获取到微信 openid。context=${JSON.stringify(context)}`, "NO_OPENID")
  }

  if (!familyId) {
    const memberResult = await db.collection("family_members")
      .where({ openid })
      .limit(1)
      .get()
    if (!memberResult.data.length) {
      return ok({
        hasFamily: false,
        currentOpenid: openid,
        family: null,
        members: [],
        tasks: [],
        commonItems: []
      })
    }
    familyId = memberResult.data[0].familyId
  }

  const member = await assertFamilyMember(familyId, openid)
  if (!member) {
    return fail("你不属于这个家庭", "FORBIDDEN")
  }

  const [familyResult, membersResult, tasksResult, itemsResult] = await Promise.all([
    db.collection("families").doc(familyId).get(),
    db.collection("family_members").where({ familyId }).get(),
    db.collection("supply_tasks").where({
      familyId,
      status: db.command.in(["pending", "claimed"])
    }).orderBy("createdAt", "desc").get(),
    db.collection("common_items").where({ familyId }).orderBy("sortOrder", "asc").get()
  ])

  const memberNameMap = await getMemberNameMap(familyId)
  const tasks = tasksResult.data.map(task => ({
    ...task,
    createdByName: memberNameMap[task.createdBy] || "家人",
    claimedByName: memberNameMap[task.claimedBy] || ""
  }))

  return ok({
    hasFamily: true,
    currentOpenid: openid,
    family: {
      ...familyResult.data,
      _id: familyId
    },
    members: membersResult.data,
    tasks,
    commonItems: itemsResult.data
  })
}
