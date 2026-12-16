package cx.lpm.mobile.core.protocol

import kotlinx.serialization.json.put

/** Tell Me When It Finishes' requests. Only for a Mac whose `features` has "tellWhen". */
sealed interface WireTellWhen {
    /** The command [run] in [terminal], as `terminalRun` named it. */
    fun tellWhen(project: String, terminal: String, run: String): String = frame("tellWhen") {
        put("project", project)
        put("terminal", terminal)
        put("run", run)
    }

    /** The background run [runId]; the news calls it [label]. */
    fun tellWhenAction(project: String, runId: String, label: String): String = frame("tellWhen") {
        put("project", project)
        put("runId", runId)
        put("label", label)
    }

    fun tellWhenCancel(terminal: String): String = frame("tellWhenCancel") {
        put("terminal", terminal)
    }

    fun tellWhenCancelAction(runId: String): String = frame("tellWhenCancel") {
        put("runId", runId)
    }

    fun tellWhenList(): String = frame("tellWhenList")
}
