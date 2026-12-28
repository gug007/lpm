package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * The way to all of a part that was cut, as the desktop's `PartRest`: [read] gives all it
 * says, for copying, and [show] has the step's parts drawn whole. Null and false when the
 * Mac couldn't.
 */
internal class ConversationPartRest(
    val read: suspend () -> String?,
    val show: suspend () -> Boolean
)

/** The way to all of part [index] of [item]. */
internal fun ConversationActions.rest(item: ConversationItem, index: Int) = ConversationPartRest(
    read = { onLoadWhole(item, false)?.getOrNull(index)?.text },
    show = { onLoadWhole(item, true) != null }
)

/** The way to all of each of [item]'s parts, by place: the same while only its tail moves. */
@Composable
internal fun ConversationActions.rememberRest(
    item: ConversationItem
): (Int) -> ConversationPartRest =
    remember(this, item.id, item.tool?.state) { { index -> rest(item, index) } }

/**
 * All of the command [item] ran, which its line may only name or start; null when it
 * couldn't be read.
 */
internal suspend fun ConversationActions.command(item: ConversationItem): String? {
    val held = (detail(item) as? ConversationDetail.Parts)?.parts?.command()
    if (held != null && !held.cut) return held.text
    val parts = onLoadWhole(item, false) ?: return null
    return parts.command()?.text ?: item.tool?.subject
}

private fun List<ConversationPart>.command(): ConversationPart? =
    firstOrNull { it.label == "Command" }

/** Which part says what an edit changed: its diff, or what it wrote. */
internal fun List<ConversationPart>.changeIndex(): Int? =
    indexOfFirst { it.style == ConversationPart.Style.Diff }.takeIf { it >= 0 }
        ?: indexOfFirst { it.label == "Contents" }.takeIf { it >= 0 }

/** What the rest of a cut part was asked for. */
internal enum class PartUse { Show, Copy }

/** A cut part's line and its Copy: the rest on its way, or not to be had. */
@Stable
internal class ConversationPartLoad(private val scope: CoroutineScope) {
    /** What the rest is on its way for. */
    var loading by mutableStateOf<PartUse?>(null)
        private set

    /** What the last try didn't get it for, until that's been read. */
    var failed by mutableStateOf<PartUse?>(null)
        private set

    fun show(rest: ConversationPartRest, onShown: () -> Unit = {}) = ask(PartUse.Show) {
        rest.show().also { if (it) onShown() }
    }

    /** Hands [put] all of [part], read first when it's cut. */
    fun copy(part: ConversationPart, rest: ConversationPartRest?, put: (String) -> Unit) {
        if (!part.cut || rest == null) return put(part.text)
        ask(PartUse.Copy) { rest.read()?.let(put) != null }
    }

    fun dismissFailure() {
        failed = null
    }

    private fun ask(use: PartUse, run: suspend () -> Boolean) {
        if (loading != null) return
        loading = use
        scope.launch {
            try {
                if (!run()) failed = use
            } finally {
                loading = null
            }
        }
    }
}

@Composable
internal fun rememberPartLoad(): ConversationPartLoad {
    val scope = rememberCoroutineScope()
    return remember(scope) { ConversationPartLoad(scope) }
}
