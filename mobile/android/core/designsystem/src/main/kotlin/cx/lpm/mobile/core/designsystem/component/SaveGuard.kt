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

/** An edit that isn't saved (iOS `UnsavedEdit`), as leaving it asks about it. */
data class UnsavedEdit(
    /** What the edit is of, as its list shows it, or null for one never saved. */
    val name: String?,
    /** What a new one is called in the title: "skill", "server". */
    val noun: String,
    /** Why it can't be saved yet, which leaves Save out. */
    val blocked: String?
)

/** Asks to save a form's edit before the form goes; see [AsksToSave]. */
@Stable
class SaveGuard {
    internal class Leaving(val save: () -> Unit, val go: () -> Unit)

    private var edit: UnsavedEdit? by mutableStateOf(null)
    private var saving by mutableStateOf(false)
    private var close = Leaving({}, {})
    internal var asked: Leaving? by mutableStateOf(null)

    /** Nothing would be lost, so a swipe may close the form's sheet. */
    val free: Boolean get() = edit == null && !saving

    /** Closes the form, asking first while there's an edit in it. */
    fun leave() = before(close.save, close.go)

    /**
     * Runs [go], first asking while there's an edit it would lose: [save] saves that and
     * goes on by itself, once the save worked.
     */
    fun before(save: () -> Unit, go: () -> Unit) {
        when {
            saving -> Unit
            edit == null -> go()
            else -> asked = Leaving(save, go)
        }
    }

    internal fun update(edit: UnsavedEdit?, saving: Boolean, close: Leaving) {
        this.edit = edit
        this.saving = saving
        this.close = close
    }
}

@Composable
fun rememberSaveGuard(): SaveGuard = remember { SaveGuard() }

/**
 * Keeps [edit] until it's saved or let go (iOS `asksToSave`): while there is one, leaving
 * through [guard], or system back, asks whether to save it, let it go or stay. [onSave]
 * closes the form only once the save worked; [onClose] closes it as it is. Call it inside
 * the form's sheet, and give that the guard's [SaveGuard.leave] for a swipe.
 */
@Composable
fun AsksToSave(
    guard: SaveGuard,
    edit: UnsavedEdit?,
    saving: Boolean,
    onSave: () -> Unit,
    onClose: () -> Unit
) {
    SideEffect { guard.update(edit, saving, SaveGuard.Leaving(onSave, onClose)) }
    BackHandler(enabled = edit != null || saving, onBack = guard::leave)
    val leaving = guard.asked
    if (leaving == null || edit == null) return
    val save = AlertButton(stringResource(R.string.unsaved_save), onClick = leaving.save)
    LpmAlert(
        title = title(edit),
        message = message(edit),
        buttons = listOfNotNull(
            save.takeIf { edit.blocked == null },
            AlertButton(
                stringResource(R.string.unsaved_confirm),
                AlertRole.Destructive,
                onClick = leaving.go
            ),
            AlertButton(stringResource(R.string.unsaved_cancel), AlertRole.Cancel)
        ),
        onDismissRequest = { guard.asked = null }
    )
}

private val SENTENCE_ENDS = listOf('.', '!', '?')

@Composable
private fun title(edit: UnsavedEdit): String {
    val name = edit.name
    val id = when {
        edit.blocked == null && name == null -> R.string.unsaved_save_new
        edit.blocked == null -> R.string.unsaved_save_changes
        name == null -> R.string.unsaved_discard_new
        else -> R.string.unsaved_discard_changes
    }
    return stringResource(id, name ?: edit.noun)
}

@Composable
private fun message(edit: UnsavedEdit): String {
    val new = edit.name == null
    return edit.blocked?.let {
        val reason = if (it.lastOrNull() in SENTENCE_ENDS) it else "$it."
        stringResource(if (new) R.string.unsaved_blocked_new else R.string.unsaved_blocked, reason)
    } ?: stringResource(if (new) R.string.unsaved_lost_new else R.string.unsaved_lost)
}
