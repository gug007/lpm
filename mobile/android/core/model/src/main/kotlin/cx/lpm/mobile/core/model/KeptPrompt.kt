package cx.lpm.mobile.core.model

import kotlinx.serialization.Serializable

/**
 * An agent's prompt sent while its Mac was away, kept on the phone until the Mac
 * takes it (iOS `KeptPrompt`).
 */
@Serializable
data class KeptPrompt(
    val id: String,
    /** The saved Mac's local id. */
    val mac: String,
    val project: String,
    val terminal: String,
    /** The tab's lasting key, which finds it once a restart gave it another terminal. */
    val tab: String,
    val label: String,
    val agent: String,
    val text: String,
    /** The to-do it is, if any, which runs once it goes in. */
    val todo: String? = null,
    /** The saved draft it was opened from, if any, which leaves Drafts once it goes in. */
    val draft: String? = null,
    val queuedAt: Long,
    /** Why it stopped waiting: it goes again only when asked to. */
    val failure: String? = null
) {
    fun overdue(now: Long): Boolean = now - queuedAt >= LIFETIME_MS

    companion object {
        /** How long one waits for its Mac before it stops. */
        const val LIFETIME_MS = 7L * 24 * 60 * 60 * 1000
    }
}
