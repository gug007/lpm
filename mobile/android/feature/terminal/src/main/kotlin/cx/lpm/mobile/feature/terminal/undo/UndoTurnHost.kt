package cx.lpm.mobile.feature.terminal.undo

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.theme.AppAppearance
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TurnToast
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.conversation.ConversationTarget
import kotlinx.coroutines.delay

/**
 * Undoing a turn over a tab (iOS `UndoTurnHost`): the question first, the toast after
 * with its Undo and Tell the agent ([onTell] puts that line in the composer), and while
 * [picking] the list of turns to pick from where the tab shows no chat, which
 * [onClosePicker] closes.
 */
@Composable
internal fun BoxScope.UndoTurnHost(
    target: ConversationTarget,
    picking: Boolean,
    onClosePicker: () -> Unit,
    onTell: (String) -> Unit,
    viewModel: UndoTurnViewModel = undoTurnViewModel(target)
) {
    val state by viewModel.state.collectAsStateWithLifecycle()
    state.ask?.takeIf { it.target.terminal == target.terminal }?.let {
        AppAppearance { UndoTurnQuestion(it, viewModel::answer) }
    }
    state.toast?.takeIf { it.terminal == target.terminal }?.let { toast ->
        key(toast.id) {
            LaunchedEffect(Unit) {
                if (toast.busy) return@LaunchedEffect
                delay(toast.visibleForMs)
                viewModel.dismiss(toast.id)
            }
            val tell = toast.tell?.let { tellText(it, toast.file) }
            UndoTurnToast(
                toast = toast,
                onUndo = viewModel::bringBack,
                onTell = tell?.let {
                    {
                        viewModel.dismiss(toast.id)
                        onTell(it)
                    }
                },
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .padding(start = 16.dp, end = 16.dp, bottom = 12.dp)
            )
        }
    }
    if (picking) {
        AppAppearance {
            UndoTurnPicker(
                load = viewModel::turns,
                onPick = { turn ->
                    onClosePicker()
                    viewModel.start(turn.id)
                },
                onDismiss = onClosePicker
            )
        }
    }
}

/** What the undo says once asked for: at work, done with its buttons, or why not. */
@Composable
private fun UndoTurnToast(
    toast: TurnToast,
    onUndo: (String) -> Unit,
    onTell: (() -> Unit)?,
    modifier: Modifier = Modifier
) {
    val undo = toast.undo
    val buttons = undo != null || onTell != null
    // Why one file couldn't be undone goes under the line that names it.
    val detail = toast.error.takeIf { toast.file != null }
    val shape = if (detail == null) CircleShape else RoundedCornerShape(18.dp)
    Row(
        modifier
            .background(Color.Black.copy(alpha = 0.82f), shape)
            .border(1.dp, Color.White.copy(alpha = 0.15f), shape)
            .padding(start = 14.dp, end = if (buttons) 6.dp else 14.dp, top = 8.dp, bottom = 8.dp)
            .semantics { liveRegion = LiveRegionMode.Polite },
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (toast.busy) ActivityIndicator(color = Color.White)
        Column(
            Modifier.weight(1f, fill = false),
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = toastText(toast),
                style = LpmTheme.typography.footnote,
                color = Color.White,
                maxLines = 3,
                overflow = TextOverflow.Ellipsis
            )
            if (detail != null) {
                Text(
                    text = detail,
                    style = LpmTheme.typography.footnote,
                    color = Color.White.copy(alpha = 0.7f),
                    maxLines = 5,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        undo?.let { ToastButton(stringResource(R.string.undo_turn_undo)) { onUndo(it) } }
        onTell?.let { ToastButton(stringResource(R.string.undo_turn_tell), it) }
    }
}

@Composable
private fun ToastButton(title: String, onClick: () -> Unit) {
    val haptics = LocalHapticFeedback.current
    Text(
        text = title,
        style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
        color = Color.Black,
        maxLines = 1,
        modifier = Modifier
            .clip(CircleShape)
            .background(Color.White, CircleShape)
            .clickable(role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                onClick()
            }
            .padding(horizontal = 12.dp, vertical = 5.dp)
    )
}
