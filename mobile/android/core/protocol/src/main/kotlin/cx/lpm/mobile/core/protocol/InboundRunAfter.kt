package cx.lpm.mobile.core.protocol

import cx.lpm.mobile.core.model.RunAfterOption
import cx.lpm.mobile.core.model.RunAfterWait
import cx.lpm.mobile.core.model.objects
import cx.lpm.mobile.core.model.string

/** Every action waiting to run after something, as the Mac holds them. */
data class RunAfterList(val waits: List<RunAfterWait>) : Inbound

/** What an action can wait for right now, or why the Mac couldn't say. */
data class RunAfterOptionsReply(
    val project: String,
    val action: String,
    val options: List<RunAfterOption>,
    val error: String?
) : Inbound

/** A wait armed, or why it wasn't. */
data class RunAfterArmReply(val project: String, val error: String?) : Inbound

internal val runAfterParsers = parsers {
    put("runAfter") { o ->
        RunAfterList(o.objects("waits").orEmpty().mapNotNull(RunAfterWait::parse))
    }
    put("runAfterOptions") { o ->
        RunAfterOptionsReply(
            project = o.str("project"),
            action = o.str("action"),
            options = o.objects("options").orEmpty().mapNotNull(RunAfterOption::parse),
            error = if (o.ok) {
                null
            } else {
                o.string("error")
                    ?: "The Mac couldn't say what it can wait for."
            }
        )
    }
    put("runAfterArm") { o ->
        RunAfterArmReply(
            project = o.str("project"),
            error = o.failure("That change didn't go through.")
        )
    }
}
