package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.staticCompositionLocalOf
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.model.ConversationChanges
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.core.ui.diff.firstChangedLine
import kotlinx.coroutines.launch

/** Opens a file of a chat at a line of it; null where one only opens at its top. */
internal val LocalOpenFileAt = staticCompositionLocalOf<((path: String, line: Int) -> Unit)?> {
    null
}

/** Opens a file at the line [changedAt] says, or with [onOpenPath] at its top without one. */
@Composable
internal fun openAtChange(
    path: String,
    changedAt: () -> Int,
    onOpenPath: (String) -> Unit
): () -> Unit {
    val openAt = LocalOpenFileAt.current
    return {
        val line = changedAt()
        if (line > 0 && openAt != null) openAt(path, line) else onOpenPath(path)
    }
}

/** Opens a file a turn changed at its newest edit, whose lines are still where that says. */
@Composable
internal fun openChangedFile(
    file: ConversationChanges.File,
    actions: ConversationActions
): () -> Unit {
    val openAt = LocalOpenFileAt.current
    val scope = rememberCoroutineScope()
    val newest = file.edits.lastOrNull().takeIf { openAt != null && !file.undone && !file.created }
    return {
        if (newest == null) {
            actions.onOpenPath(file.path)
        } else {
            scope.launch {
                val held = (actions.detail(newest) as? ConversationDetail.Parts)?.parts
                val line = (held ?: actions.onLoadWhole(newest, false)).orEmpty().changedLine
                if (line > 0) openAt?.invoke(file.path, line) else actions.onOpenPath(file.path)
            }
        }
    }
}

/** Where an edit first changed its file: 0, the top, when its parts don't say. */
internal val List<ConversationPart>.changedLine: Int
    get() = firstOrNull { it.style == ConversationPart.Style.Diff }
        ?.let { firstChangedLine(it.text) } ?: 0
