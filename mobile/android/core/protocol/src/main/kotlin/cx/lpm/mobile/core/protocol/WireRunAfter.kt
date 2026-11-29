package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.RunAfterWait
import kotlinx.serialization.json.put
import kotlinx.serialization.json.putJsonObject

/** Run after's requests. Only for a Mac whose `features` has "runAfter". */
sealed interface WireRunAfter {
    fun runAfterList(): String = frame("runAfterList")

    fun runAfterOptions(project: String, action: String): String = frame("runAfterOptions") {
        put("project", project)
        put("action", action)
    }

    /** `armedAt` is left to the Mac, which stamps the wait as it takes it. */
    fun runAfterArm(wait: RunAfterWait): String = frame("runAfterArm") {
        put("project", wait.project)
        put("action", wait.action)
        put("actionLabel", wait.actionLabel)
        put("on", wait.on)
        put("target", wait.target)
        put("label", wait.label)
        put("chip", wait.chip)
        put("now", wait.now)
        putJsonObject("inputValues") { wait.inputValues.forEach { (k, v) -> put(k, v) } }
    }

    fun runAfterCancel(project: String, action: String): String = frame("runAfterCancel") {
        put("project", project)
        put("action", action)
    }
}
