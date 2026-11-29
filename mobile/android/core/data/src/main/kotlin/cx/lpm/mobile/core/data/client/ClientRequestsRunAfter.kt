package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.protocol.Wire

// Run after: the waits the Mac holds, what an action can wait for, and arming or
// ending a wait.

fun LpmClient.requestRunAfterList() = send(Wire.runAfterList())

fun LpmClient.requestRunAfterOptions(project: String, action: String) =
    send(Wire.runAfterOptions(project, action))

fun LpmClient.runAfterArm(wait: RunAfterWait) = send(Wire.runAfterArm(wait))

fun LpmClient.runAfterCancel(project: String, action: String) =
    send(Wire.runAfterCancel(project, action))
