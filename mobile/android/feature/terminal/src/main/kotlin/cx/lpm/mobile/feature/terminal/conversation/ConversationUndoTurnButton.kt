package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TurnUndo
import cx.lpm.mobile.feature.terminal.R

/**
 * Under a finished turn whose files lpm saved before it started: takes back what the
 * turn changed, after saying what goes. [held] while the agent works, since it may be
 * changing the same files. [inline] sits among the reply's buttons, as an icon. The
 * desktop's ConversationUndoTurn (iOS `ConversationUndoTurnButton`).
 */
@Composable
internal fun ConversationUndoTurnButton(
    undo: TurnUndo,
    actions: ConversationActions,
    held: Boolean,
    modifier: Modifier = Modifier,
    inline: Boolean = false
) {
    val onUndo = actions.onUndoTurn ?: return
    val haptics = LocalHapticFeedback.current
    val colors = LpmTheme.colors
    val label = stringResource(R.string.undo_turn)
    val wait = stringResource(R.string.undo_turn_wait)
    val dim = if (held || actions.undoChecking()) 0.5f else 1f
    val tap = {
        haptics.performHapticFeedback(
            if (held) HapticFeedbackType.Reject else HapticFeedbackType.ContextClick
        )
        onUndo(undo, held)
    }
    val shape = RoundedCornerShape(8.dp)
    val described = Modifier.semantics { if (held) stateDescription = wait }
    if (inline) {
        Box(
            modifier
                .size(width = 34.dp, height = 30.dp)
                .clip(shape)
                .alpha(dim)
                .clickable(role = Role.Button, onClick = tap)
                .then(described),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_undo),
                contentDescription = label,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(18.dp)
            )
        }
    } else {
        Row(
            modifier
                .clip(shape)
                .alpha(dim)
                .clickable(role = Role.Button, onClick = tap)
                .then(described)
                .padding(vertical = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_undo),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(16.dp)
            )
            Text(text = label, style = LpmTheme.typography.footnote, color = colors.secondaryLabel)
        }
    }
}
