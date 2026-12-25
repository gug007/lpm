package cx.lpm.mobile.feature.notes.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import cx.lpm.mobile.core.ui.UndoBar
import cx.lpm.mobile.feature.notes.R

/** Undo for the [count] notes just deleted, while the Mac hasn't heard (iOS `noteUndoBar`). */
@Composable
internal fun NoteUndoBar(count: Int, onUndo: () -> Unit, modifier: Modifier = Modifier) {
    val message = if (count == 0) {
        null
    } else {
        pluralStringResource(R.plurals.notes_deleted, count, count)
    }
    UndoBar(message, onUndo, modifier)
}
