package cx.lpm.mobile.feature.terminal.undo

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.TurnCheckpoint
import cx.lpm.mobile.core.model.TurnToast
import cx.lpm.mobile.core.model.UndoPlan
import cx.lpm.mobile.feature.terminal.R

// What undoing a turn says, from the desktop's undoTurn/undoTurn.ts (iOS `UndoTurnText`).

@Composable
internal fun undoTitle(plan: UndoPlan): String =
    stringResource(if (plan.applies) R.string.undo_turn_title else R.string.undo_turn_rewind_title)

@Composable
internal fun undoConfirm(plan: UndoPlan): String = stringResource(
    if (plan.applies) R.string.undo_turn_confirm else R.string.undo_turn_rewind_confirm
)

/** What the question says, a sentence or two to a line; [prompt] is the turn's first line. */
@Composable
internal fun undoLines(plan: UndoPlan, prompt: String?): List<String> {
    val before = prompt?.let { stringResource(R.string.undo_turn_before, it) }
        ?: stringResource(R.string.undo_turn_before_this)
    val first = stringResource(
        if (plan.applies) R.string.undo_turn_text else R.string.undo_turn_rewind_text,
        before
    )
    val later = if (!plan.applies && plan.later > 0) {
        pluralStringResource(R.plurals.undo_turn_later, plan.later, plan.later)
    } else {
        null
    }
    val others = if (plan.others) {
        stringResource(
            if (plan.applies) R.string.undo_turn_others_stay else R.string.undo_turn_others_go
        )
    } else {
        null
    }
    val moved = if (plan.headMoved) stringResource(R.string.undo_turn_head_moved) else null
    return listOfNotNull(first, later, others, moved)
}

/** A turn in the list to pick from: what it changed. */
@Composable
internal fun turnLabel(turn: TurnCheckpoint): String = turn.files?.let {
    pluralStringResource(R.plurals.undo_turn_files, it, it)
} ?: stringResource(R.string.undo_turn_still_working)

@Composable
internal fun toastText(toast: TurnToast): String = when (toast.says) {
    TurnToast.Says.Undoing -> stringResource(R.string.undo_turn_undoing)
    TurnToast.Says.RewindingFiles -> stringResource(R.string.undo_turn_rewinding)
    TurnToast.Says.BringingBack -> stringResource(R.string.undo_turn_bringing_back)
    TurnToast.Says.Undone -> stringResource(R.string.undo_turn_undone)
    TurnToast.Says.FilesRewound -> stringResource(R.string.undo_turn_files_rewound)
    TurnToast.Says.FilesBack -> stringResource(R.string.undo_turn_files_back)
    TurnToast.Says.Rewound -> stringResource(R.string.undo_turn_rewound)
    TurnToast.Says.Wait -> stringResource(R.string.undo_turn_wait)
    TurnToast.Says.Failed -> toast.error.orEmpty()
}
