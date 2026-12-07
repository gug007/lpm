package cx.lpm.mobile.core.data.push

import cx.lpm.mobile.core.model.AgentDialogRead
import kotlinx.coroutines.flow.StateFlow

/** What a question card needs to bring the wait it shows back later. */
interface AgentReminders {
    /** When each pending reminder comes back, in millis, by its [RemindLater.id]. */
    val due: StateFlow<Map<String, Long>>

    /** The id the reminder of [read]'s wait goes by, on the live Mac. */
    fun id(read: AgentDialogRead): String

    /** Whether a wait in [project] can come back later: it's heard about as a Waiting push would be. */
    fun offers(project: String): Boolean

    /** Bring back [read]'s wait at the time picked: that time, or null when it couldn't be set. */
    suspend fun remind(read: AgentDialogRead, question: String, choice: RemindLater): Long?
}
