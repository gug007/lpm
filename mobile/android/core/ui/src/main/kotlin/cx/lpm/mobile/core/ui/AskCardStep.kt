package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable

/**
 * The step a question is about, as its conversation knows it, for the question's card to
 * show in place of what the screen says.
 */
@Immutable
data class AskCardStep(
    /** What the agent wants, when the step says. */
    val title: String?,
    /** The file it's about. */
    val path: String?,
    /** Its parts; null until they're read, the screen's words shown meanwhile. */
    val content: (@Composable () -> Unit)?,
    /** The lines its edit adds and removes. */
    val counts: Pair<Int, Int>?,
    /** Lines its parts fold away. */
    val folded: Int,
    /** A line of its change may run past the edge. */
    val wraps: Boolean,
    /** The command it waits to run. */
    val command: String? = null
)
