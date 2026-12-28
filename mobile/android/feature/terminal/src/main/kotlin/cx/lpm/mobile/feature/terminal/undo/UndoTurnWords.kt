package cx.lpm.mobile.feature.terminal.undo

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.model.TurnCheckpoint
import cx.lpm.mobile.core.model.TurnToast
import cx.lpm.mobile.core.model.UndoPlan
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.feature.terminal.R

// What undoing a turn says, from the desktop's undoTurn/undoTurn.ts (iOS `UndoTurnText`).

@Composable
internal fun undoTitle(plan: UndoPlan, file: UndoTarget.File?): String = stringResource(
    when {
        file != null -> R.string.undo_file_title
        plan.applies -> R.string.undo_turn_title
        else -> R.string.undo_turn_rewind_title
    }
)

@Composable
internal fun undoConfirm(plan: UndoPlan, file: UndoTarget.File?): String = stringResource(
    when {
        file != null -> R.string.undo_file_confirm
        plan.applies -> R.string.undo_turn_confirm
        else -> R.string.undo_turn_rewind_confirm
    }
)

/**
 * What the question says, a sentence or two to a line; [prompt] is the turn's first line,
 * [file] the one file it's about.
 */
@Composable
internal fun undoLines(plan: UndoPlan, prompt: String?, file: UndoTarget.File?): List<String> {
    val before = prompt?.let { stringResource(R.string.undo_turn_before, it) }
        ?: stringResource(R.string.undo_turn_before_this)
    if (file != null) {
        val created = plan.list.firstOrNull()?.created == true
        val from = plan.list.firstOrNull()?.from
        if (from != null) {
            // The old name, with its folder when only that changed.
            val old = from.substringAfterLast('/').takeIf { it != file.name } ?: from
            return listOf(stringResource(R.string.undo_file_renamed, file.name, old, before))
        }
        return listOf(
            stringResource(
                if (created) R.string.undo_file_created else R.string.undo_file_text,
                file.name,
                before
            )
        )
    }
    val first = if (plan.applies) {
        pluralStringResource(R.plurals.undo_turn_text, plan.files, plan.files, before)
    } else {
        stringResource(R.string.undo_turn_rewind_text, before)
    }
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
    return listOfNotNull(first, later, others, uncovered(plan.uncovered), moved)
}

/** The files the turn changed that lpm can't put back, if any. */
@Composable
private fun uncovered(names: List<String>): String? = when (names.size) {
    0 -> null

    1 -> stringResource(R.string.undo_turn_uncovered, names[0])

    2 -> stringResource(R.string.undo_turn_uncovered_two, names[0], names[1])

    else -> stringResource(
        R.string.undo_turn_uncovered_more,
        names[0],
        names[1],
        (names.size - 2).toString()
    )
}

/** A turn in the list to pick from: what it changed. */
@Composable
internal fun turnLabel(turn: TurnCheckpoint): String = turn.files?.let {
    pluralStringResource(R.plurals.undo_turn_files, it, it)
} ?: stringResource(R.string.undo_turn_still_working)

@Composable
internal fun toastText(toast: TurnToast): String = when (toast.says) {
    TurnToast.Says.Undoing -> toast.file?.let {
        stringResource(R.string.undo_file_undoing, it.name)
    }
        ?: stringResource(R.string.undo_turn_undoing)

    TurnToast.Says.RewindingFiles -> stringResource(R.string.undo_turn_rewinding)

    TurnToast.Says.BringingBack -> stringResource(R.string.undo_turn_bringing_back)

    TurnToast.Says.Undone -> toast.file?.let { stringResource(R.string.undo_file_undone, it.name) }
        ?: stringResource(R.string.undo_turn_undone)

    TurnToast.Says.FilesRewound -> stringResource(R.string.undo_turn_files_rewound)

    TurnToast.Says.FilesBack -> stringResource(R.string.undo_turn_files_back)

    TurnToast.Says.Rewound -> stringResource(R.string.undo_turn_rewound)

    TurnToast.Says.FilesStayed -> stringResource(R.string.undo_turn_files_stayed)

    TurnToast.Says.Wait -> stringResource(R.string.undo_turn_wait)

    TurnToast.Says.Failed -> toast.file?.let { stringResource(R.string.undo_file_failed, it.name) }
        ?: toast.error.orEmpty()
}

/** For the composer, so an agent that remembers the turn knows its changes are gone. */
@Composable
internal fun tellText(prompt: String, file: UndoTarget.File?): String = if (file == null) {
    stringResource(R.string.undo_turn_tell_text, prompt)
} else {
    stringResource(R.string.undo_file_tell_text, file.from, prompt)
}
