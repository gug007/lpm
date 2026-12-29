package cx.lpm.mobile.core.data.automations

import cx.lpm.mobile.core.data.client.pauseJobs
import cx.lpm.mobile.core.data.client.resumeJobs
import kotlinx.coroutines.flow.update

/*
 * Every automation on the Mac paused at once (`pauseJobs`), while each keeps its own
 * switch.
 */

/** Until [until] (unix seconds), or until somebody resumes them. */
fun AutomationsStore.pauseAll(until: Long?) {
    val c = client ?: return
    mutable.update { it.copy(pausing = true) }
    c.pauseJobs(until)
}

fun AutomationsStore.resumeAll() {
    val c = client ?: return
    mutable.update { it.copy(pausing = true) }
    c.resumeJobs()
}
