package cx.lpm.mobile.core.data.client

import cx.lpm.mobile.core.protocol.Wire

// What sets a new copy up, and merging a copy into the project it was made from.

fun LpmClient.requestCopySetupOutput(project: String) =
    sendLive(Wire.copyWork("copySetupOutput", project))

fun LpmClient.stopCopySetup(project: String) = sendLive(Wire.copyWork("stopCopySetup", project))

fun LpmClient.requestCopyMerge(project: String) = sendLive(Wire.copyWork("copyMerge", project))

fun LpmClient.mergeCopy(project: String) = sendLive(Wire.copyWork("copyMergeInto", project))
