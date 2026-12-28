package cx.lpm.mobile.core.watch

import kotlinx.serialization.Serializable

/**
 * Which question an item asks (iOS `WatchQuestion`): the one on the agent's screen, and the
 * report it waits in. The same question asked again is another one, of a later report.
 */
@Serializable
data class WatchQuestion(val dialog: String? = null, val ts: Long? = null)
