package cx.lpm.mobile.core.designsystem.component

import androidx.activity.compose.BackHandler
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.Stable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R

/** Asks before a form's unsaved changes go; see [rememberDiscardGuard]. */
@Stable
class DiscardGuard internal constructor() {
    internal var unsaved = false
    internal var pending: (() -> Unit)? by mutableStateOf(null)

    /** Runs [then], which throws the changes away, once the user has agreed to that. */
    operator fun invoke(then: () -> Unit) {
        if (unsaved) pending = then else then()
    }
}

/**
 * Keeps a form's changes until they're saved (iOS `keepsUnsaved`): while there are
 * [unsaved] ones, system back asks before [onBack], as does whatever else is run through
 * the guard. Call it inside the form's sheet, and keep that from being swiped away.
 */
@Composable
fun rememberDiscardGuard(unsaved: Boolean, saving: Boolean, onBack: () -> Unit): DiscardGuard {
    val guard = remember { DiscardGuard() }
    SideEffect { guard.unsaved = unsaved && !saving }
    BackHandler(enabled = unsaved || saving) { if (!saving) guard(onBack) }
    guard.pending?.let { discard ->
        LpmConfirmationDialog(
            title = stringResource(R.string.unsaved_title),
            buttons = listOf(
                AlertButton(
                    stringResource(R.string.unsaved_confirm),
                    AlertRole.Destructive,
                    onClick = discard
                ),
                AlertButton(stringResource(R.string.unsaved_keep), AlertRole.Cancel)
            ),
            onDismissRequest = { guard.pending = null }
        )
    }
    return guard
}
