package cx.lpm.mobile.core.navigation

import androidx.navigation3.runtime.NavKey
import cx.lpm.mobile.core.model.SessionKey
import kotlinx.serialization.Serializable

/** Every agent tab's reply, unread first. */
@Serializable
data class MessagesKey(val session: SessionKey = SessionKey.Live) : NavKey

/** One reply: what the agent in [terminal] finished on, to read, hear or mark read. */
@Serializable
data class ReplyKey(
    val project: String,
    val terminal: String,
    val session: SessionKey = SessionKey.Live
) : NavKey

/** Catch up's player over Messages: the unread replies read aloud one after another. */
@Serializable
data class CatchUpKey(val session: SessionKey = SessionKey.Live) : NavKey
