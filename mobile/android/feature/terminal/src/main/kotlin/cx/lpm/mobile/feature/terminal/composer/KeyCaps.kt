package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.LocalIndication
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.delay

private val KeyShape = RoundedCornerShape(8.dp)

private const val SWITCH_GROUND_ALPHA = 0.18f

// A held arrow repeats, as on iOS: a pause, then steady steps until it's let go.
private const val REPEAT_DELAY_MS = 400L
private const val REPEAT_INTERVAL_MS = 80L

/**
 * A key on the bar. Held, it offers Edit Keys when [onEditKeys] is set; [held] is ctrl
 * waiting for the next key.
 */
@Composable
internal fun KeyCap(
    label: String,
    spoken: String,
    icon: Int? = null,
    held: Boolean = false,
    onEditKeys: (() -> Unit)? = null,
    onClick: () -> Unit
) {
    val colors = LpmTheme.colors
    val ink = if (held) Color.White else colors.label
    EditsKeys(onEditKeys) { onHold ->
        Row(
            modifier = Modifier
                .clip(KeyShape)
                .background(if (held) colors.tint else colors.tertiarySystemFill)
                .keyClick(onHold, onClick)
                .semantics {
                    contentDescription = spoken
                    if (held) selected = true
                }
                .defaultMinSize(minWidth = 52.dp, minHeight = 29.dp)
                .padding(horizontal = 9.dp, vertical = 7.dp),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (label.isNotEmpty()) {
                Text(
                    text = label,
                    modifier = Modifier.clearAndSetSemantics {},
                    style = LpmTheme.typography.footnote.copy(
                        fontWeight = FontWeight.Medium,
                        lineHeight = 15.sp,
                        letterSpacing = 0.sp
                    ),
                    color = ink,
                    textAlign = TextAlign.Center,
                    maxLines = 1
                )
            }
            if (icon != null) {
                Icon(
                    painterResource(icon),
                    contentDescription = null,
                    tint = ink,
                    modifier = Modifier.size(17.dp)
                )
            }
        }
    }
}

@Composable
internal fun ArrowKey(
    icon: Int,
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    repeats: Boolean = false
) {
    val interactions = remember { MutableInteractionSource() }
    val pressed by interactions.collectIsPressedAsState()
    val latest by rememberUpdatedState(onClick)
    var repeated by remember { mutableStateOf(false) }
    LaunchedEffect(repeats && pressed) {
        if (!(repeats && pressed)) {
            repeated = false
            return@LaunchedEffect
        }
        delay(REPEAT_DELAY_MS)
        while (true) {
            repeated = true
            latest()
            delay(REPEAT_INTERVAL_MS)
        }
    }
    Box(
        modifier = modifier
            .size(38.dp, 32.dp)
            .clip(KeyShape)
            .background(LpmTheme.colors.tertiarySystemFill)
            .clickable(interactions, LocalIndication.current, role = Role.Button) {
                if (!repeated) latest()
                repeated = false
            },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painterResource(icon),
            contentDescription = label,
            tint = LpmTheme.colors.label,
            modifier = Modifier.size(22.dp)
        )
    }
}

@Composable
internal fun ReplyChip(text: String, onEditKeys: (() -> Unit)?, onClick: () -> Unit) {
    EditsKeys(onEditKeys) { onHold ->
        Box(
            modifier = Modifier
                .height(32.dp)
                .clip(CircleShape)
                .background(LpmTheme.colors.tertiarySystemFill)
                .keyClick(onHold, onClick)
                .padding(horizontal = 13.dp),
            contentAlignment = Alignment.Center
        ) {
            Text(
                text = text,
                style = LpmTheme.typography.subheadline.copy(
                    fontSize = 14.sp,
                    letterSpacing = 0.sp
                ),
                color = LpmTheme.colors.label,
                maxLines = 1
            )
        }
    }
}

/** Names the view it goes to. */
@Composable
internal fun ViewSwitchKey(view: TerminalViewChoice) {
    val other = if (view.mode == TerminalViewMode.Terminal) {
        TerminalViewMode.Conversation
    } else {
        TerminalViewMode.Terminal
    }
    val tint = LpmTheme.colors.tint
    Row(
        modifier = Modifier
            .height(32.dp)
            .clip(CircleShape)
            .background(tint.copy(alpha = SWITCH_GROUND_ALPHA))
            .clickable(role = Role.Button) { view.onPick(other) }
            .padding(horizontal = 11.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(
                when (other) {
                    TerminalViewMode.Terminal -> DesignR.drawable.ic_terminal
                    TerminalViewMode.Conversation -> DesignR.drawable.ic_chat_bubble
                }
            ),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(15.dp)
        )
        Text(
            text = stringResource(
                when (other) {
                    TerminalViewMode.Terminal -> R.string.key_view_terminal
                    TerminalViewMode.Conversation -> R.string.key_view_chat
                }
            ),
            style = LpmTheme.typography.footnote.copy(
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.sp
            ),
            color = tint,
            maxLines = 1
        )
    }
}

/** Holding what [content] draws opens a menu with Edit Keys…, when there's somewhere to edit them. */
@Composable
private fun EditsKeys(
    onEditKeys: (() -> Unit)?,
    content: @Composable (onHold: (() -> Unit)?) -> Unit
) {
    var menu by remember { mutableStateOf(false) }
    Box {
        content(onEditKeys?.let { { menu = true } })
        if (onEditKeys != null) {
            ContextMenu(expanded = menu, onDismissRequest = { menu = false }) {
                ContextMenuItem(
                    title = stringResource(R.string.keys_edit),
                    icon = painterResource(DesignR.drawable.ic_tune),
                    onClick = onEditKeys
                )
            }
        }
    }
}

@OptIn(ExperimentalFoundationApi::class)
private fun Modifier.keyClick(onHold: (() -> Unit)?, onClick: () -> Unit): Modifier =
    if (onHold == null) {
        clickable(role = Role.Button, onClick = onClick)
    } else {
        combinedClickable(role = Role.Button, onLongClick = onHold, onClick = onClick)
    }
