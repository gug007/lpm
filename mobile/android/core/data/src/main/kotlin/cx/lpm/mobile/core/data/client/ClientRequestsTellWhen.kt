package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.protocol.Wire

// Tell Me When It Finishes: what the Mac will tell the end of, asking it to, and
// calling it off.

fun LpmClient.tellWhen(project: String, terminal: String, run: String) =
    send(Wire.tellWhen(project, terminal, run))

fun LpmClient.tellWhenAction(project: String, runId: String, label: String) =
    send(Wire.tellWhenAction(project, runId, label))

fun LpmClient.tellWhenCancel(terminal: String) = send(Wire.tellWhenCancel(terminal))

fun LpmClient.tellWhenCancelAction(runId: String) = send(Wire.tellWhenCancelAction(runId))

fun LpmClient.requestTellWhenList() = send(Wire.tellWhenList())
