package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.core.model.UndoTarget
import cx.lpm.mobile.feature.terminal.R

/**
 * On a changed file's row: takes back what the turn did to that [file] alone, after asking.
 * [held] while the agent works (the desktop's ConversationUndoFile).
 */
@Composable
internal fun ConversationUndoFileButton(
    undo: TurnUndo,
    file: UndoTarget.File,
    actions: ConversationActions,
    held: Boolean,
    modifier: Modifier = Modifier
) {
    val onUndo = actions.onUndoFile ?: return
    val haptics = LocalHapticFeedback.current
    val label = stringResource(R.string.undo_file, file.name)
    val wait = stringResource(R.string.undo_turn_wait)
    val tap = {
        haptics.performHapticFeedback(
            if (held) HapticFeedbackType.Reject else HapticFeedbackType.ContextClick
        )
        onUndo(undo, file, held)
    }
    Box(
        modifier
            .size(width = 32.dp, height = 40.dp)
            .alpha(if (held || actions.undoChecking()) 0.5f else 1f)
            .clickableNoIndication(tap)
            .clearAndSetSemantics {
                contentDescription = label
                role = Role.Button
                if (held) stateDescription = wait
                onClick {
                    tap()
                    true
                }
            },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_undo),
            contentDescription = null,
            tint = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.size(16.dp)
        )
    }
}
