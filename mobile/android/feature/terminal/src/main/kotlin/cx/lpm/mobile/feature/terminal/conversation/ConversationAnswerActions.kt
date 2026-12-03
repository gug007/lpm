package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.delay

/**
 * What a turn's reply offers under it, as the desktop's row does: Copy, which answers
 * with a check, Read aloud, which stops the reading it started, Quote in Reply, and
 * More with the rest.
 */
@Composable
internal fun ConversationAnswerActions(
    text: String,
    onCompose: (String) -> Unit,
    modifier: Modifier = Modifier,
    reading: Boolean = false,
    onRead: (() -> Unit)? = null,
    onFork: (() -> Unit)? = null,
    onForkCopy: (() -> Unit)? = null
) {
    val copy = rememberCopy()
    val context = LocalContext.current
    val haptics = LocalHapticFeedback.current
    val colors = LpmTheme.colors
    var copied by remember { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    LaunchedEffect(copied) {
        if (!copied) return@LaunchedEffect
        delay(COPIED_MS)
        copied = false
    }
    // The first icon lines up with the words above it.
    Row(modifier.offset(x = (-8).dp)) {
        ActionIcon(
            icon = if (copied) DesignR.drawable.ic_check else DesignR.drawable.ic_content_copy,
            label = stringResource(
                if (copied) R.string.conversation_copied else R.string.conversation_copy
            ),
            tint = if (copied) colors.green else colors.secondaryLabel
        ) {
            copy(markdownPlainText(text))
            haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
            copied = true
        }
        onRead?.let {
            ActionIcon(
                icon = if (reading) {
                    DesignR.drawable.ic_stop_circle
                } else {
                    DesignR.drawable.ic_volume_up
                },
                label = stringResource(
                    if (reading) {
                        R.string.conversation_stop_reading
                    } else {
                        R.string.conversation_read_aloud
                    }
                ),
                tint = if (reading) colors.tint else colors.secondaryLabel,
                onClick = it
            )
        }
        ActionIcon(DesignR.drawable.ic_reply, stringResource(R.string.conversation_quote)) {
            onCompose(quoted(markdownPlainText(text)))
        }
        Box {
            ActionIcon(DesignR.drawable.ic_more_horiz, stringResource(R.string.conversation_more)) {
                menuOpen = true
            }
            ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                ContextMenuItem(
                    title = stringResource(R.string.conversation_copy_markdown),
                    onClick = { copy(text) },
                    icon = painterResource(DesignR.drawable.ic_article)
                )
                ContextMenuItem(
                    title = stringResource(R.string.conversation_share),
                    onClick = { context.shareText(markdownPlainText(text)) },
                    icon = painterResource(DesignR.drawable.ic_ios_share)
                )
                if (onFork != null || onForkCopy != null) ContextMenuDivider()
                onFork?.let {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_fork),
                        onClick = it,
                        icon = painterResource(DesignR.drawable.ic_fork_right)
                    )
                }
                onForkCopy?.let {
                    ContextMenuItem(
                        title = stringResource(R.string.conversation_fork_copy),
                        onClick = it,
                        icon = painterResource(DesignR.drawable.ic_library_add)
                    )
                }
            }
        }
    }
}

@Composable
private fun ActionIcon(
    @DrawableRes icon: Int,
    label: String,
    tint: Color = LpmTheme.colors.secondaryLabel,
    onClick: () -> Unit
) {
    Box(
        Modifier
            .size(width = 34.dp, height = 30.dp)
            .clip(RoundedCornerShape(8.dp))
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = label,
            tint = tint,
            modifier = Modifier.size(18.dp)
        )
    }
}

/** Each line quoted, ready for the reply under it. */
internal fun quoted(text: String): String =
    text.split("\n").joinToString("\n") { if (it.isEmpty()) ">" else "> $it" } + "\n\n"

private const val COPIED_MS = 1_500L
