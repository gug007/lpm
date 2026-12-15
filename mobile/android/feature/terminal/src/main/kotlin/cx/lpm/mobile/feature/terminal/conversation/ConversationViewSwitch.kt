package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationViewMode
import cx.lpm.mobile.feature.terminal.R

/** How much of the agent's work the chat shows, and picking another. */
@Immutable
internal class ConversationViewChoice(
    val mode: ConversationViewMode = ConversationViewMode.Normal,
    val onPick: (ConversationViewMode) -> Unit = {}
)

internal val LocalConversationView = staticCompositionLocalOf { ConversationViewChoice() }

/** Steps, thoughts and edits draw open until the reader shuts them. */
@Composable
@ReadOnlyComposable
internal fun detailedChat(): Boolean =
    LocalConversationView.current.mode == ConversationViewMode.Detailed

/**
 * How far down the chat the switch reaches: room left over a row brought to the top, and
 * over the first.
 */
internal val VIEW_SWITCH_ROOM = 44.dp

/** As much of the chat's right side as it takes, with its margins. */
internal val VIEW_SWITCH_WIDTH = 226.dp

// Past this it would cover most of a phone's width.
private const val MAX_FONT_SCALE = 1.15f

private val SHAPE = RoundedCornerShape(10.dp)
private val CHOICE_SHAPE = RoundedCornerShape(7.dp)

/**
 * How much of the agent's work the chat shows, floating over its top right corner (iOS
 * `ConversationViewSwitch`, the desktop's). [surface] is the chat's own color.
 */
@Composable
internal fun ConversationViewSwitch(surface: Color, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val choice = LocalConversationView.current
    val density = LocalDensity.current
    val name = stringResource(R.string.conversation_chat_view)
    CompositionLocalProvider(
        LocalDensity provides
            Density(density.density, density.fontScale.coerceAtMost(MAX_FONT_SCALE))
    ) {
        Row(
            modifier
                .shadow(8.dp, SHAPE)
                .background(surface, SHAPE)
                .border(1.dp, colors.label.copy(alpha = 0.12f), SHAPE)
                .padding(3.dp)
                .selectableGroup()
                .semantics { contentDescription = name },
            horizontalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            ConversationViewMode.entries.forEach { mode ->
                val on = mode == choice.mode
                Box(
                    Modifier
                        .clip(CHOICE_SHAPE)
                        .background(if (on) colors.label.copy(alpha = 0.09f) else Color.Transparent)
                        .selectable(selected = on, role = Role.Tab) { choice.onPick(mode) }
                        .semantics { onClick(label = mode.shows, action = null) }
                        .heightIn(min = 26.dp)
                        .padding(horizontal = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    val style = LpmTheme.typography.footnote
                    val picked = style.copy(fontWeight = FontWeight.SemiBold)
                    // As wide as it is when picked, so the others don't move.
                    Text(
                        mode.label,
                        Modifier.alpha(0f).clearAndSetSemantics {},
                        style = picked,
                        maxLines = 1
                    )
                    Text(
                        mode.label,
                        style = if (on) picked else style,
                        color = if (on) colors.label else colors.secondaryLabel,
                        maxLines = 1
                    )
                }
            }
        }
    }
}
