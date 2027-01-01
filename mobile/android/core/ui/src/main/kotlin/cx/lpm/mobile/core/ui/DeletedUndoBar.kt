package cx.lpm.mobile.core.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource

/** Undo for an action, a service or a profile just deleted from a project's config. */
@Composable
fun DeletedUndoBar(name: String?, onUndo: () -> Unit, modifier: Modifier = Modifier) {
    UndoBar(
        message = name?.let { stringResource(R.string.ui_deleted, it) },
        onUndo = onUndo,
        modifier = modifier
    )
}
