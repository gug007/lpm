package cx.lpm.mobile.feature.memory.data

import cx.lpm.mobile.core.model.MemorySession
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.memory.format.memoryLastAgent

/** Who saved the session while it was being edited here. */
internal fun conflictText(theirs: MemorySession): String {
    val agent = memoryLastAgent(theirs.content)
    val who = if (agent.isEmpty()) "An agent" else providerMeta(agent).short
    return "$who saved to this session while you were editing. " +
        "Your text is still here: save again to replace what's there now."
}
