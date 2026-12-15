package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.PlacedPin
import cx.lpm.mobile.feature.terminal.R

/** Where a row brought to the top lands, under the bar and what floats below it. */
internal val PINS_ROOM = VIEW_SWITCH_ROOM

/**
 * The pinned message above where the reader is, across the top of the chat: a tap goes to
 * it, and again to the one before. A tick on the left for each pin, and the list button
 * shows them all (iOS `ConversationPinsBar`, the desktop's).
 */
@Composable
internal fun ConversationPinsBar(
    placed: List<PlacedPin>,
    rows: List<ConversationRow>,
    list: LazyListState,
    pinning: ConversationPinning,
    onGo: (PlacedPin) -> Unit,
    onUnpin: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val room = with(LocalDensity.current) { PINS_ROOM.roundToPx() }
    // The list is laid out from the end up, so offsets count from the bottom.
    val top by remember(list, room) {
        derivedStateOf {
            val line = list.layoutInfo.viewportEndOffset - room
            list.layoutInfo.visibleItemsInfo.lastOrNull { it.offset < line }?.key as? String
        }
    }
    val at = PlacedPin.shown(placed, rows, PinnedPrompt.readRow(rows, top), pinning.above) ?: return
    val shown = placed[at]
    val pin = shown.pin
    val colors = LpmTheme.colors
    val count = stringResource(R.string.conversation_pin_count, at + 1, placed.size)
    val below = pin.preview.ifEmpty { pin.at?.let { chatMoment(it) }.orEmpty() }
    var listed by remember { mutableStateOf(false) }
    Column(modifier.fillMaxWidth().background(colors.secondarySystemBackground)) {
        Row(
            Modifier
                .align(Alignment.CenterHorizontally)
                .widthIn(max = 680.dp)
                .fillMaxWidth()
                .heightIn(min = 48.dp)
                .padding(start = 16.dp, end = 8.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            val label = stringResource(R.string.conversation_go_to_pin, count, pin.label)
            Row(
                Modifier
                    .weight(1f)
                    .clickable(interactionSource = null, indication = null) { onGo(shown) }
                    .clearAndSetSemantics {
                        contentDescription = label
                        role = Role.Button
                        onClick {
                            onGo(shown)
                            true
                        }
                    }
                    .padding(vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Ticks(placed.size, at)
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
                    Text(
                        pin.label,
                        style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
                        color = colors.label,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (below.isNotEmpty()) {
                        Text(
                            below,
                            style = LpmTheme.typography.caption1,
                            color = colors.secondaryLabel,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
            if (pinning.finding != null) {
                val finding = stringResource(R.string.conversation_pin_finding)
                ActivityIndicator(
                    Modifier.semantics { contentDescription = finding },
                    size = ActivityIndicatorSize.Small
                )
            } else if (placed.size > 1) {
                Text(
                    count,
                    modifier = Modifier.clearAndSetSemantics {},
                    style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                    color = colors.secondaryLabel,
                    maxLines = 1
                )
            }
            Box {
                Box(
                    Modifier
                        .size(36.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .clickable(role = Role.Button) { listed = true },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        painterResource(DesignR.drawable.ic_format_list_bulleted),
                        contentDescription = stringResource(R.string.conversation_all_pins),
                        tint = colors.secondaryLabel,
                        modifier = Modifier.size(18.dp)
                    )
                }
                ConversationPinsList(
                    open = listed,
                    placed = placed,
                    shown = shown.id,
                    onGo = {
                        listed = false
                        onGo(it)
                    },
                    onUnpin = onUnpin,
                    onDismiss = { listed = false }
                )
            }
        }
        HorizontalDivider(color = colors.separator)
    }
}

/** A tick for each pin, the one the bar shows in the accent color. */
@Composable
private fun Ticks(count: Int, current: Int) {
    val colors = LpmTheme.colors
    Column(
        Modifier.width(3.dp).height(32.dp),
        verticalArrangement = Arrangement.spacedBy(if (count > CROWDED) 0.dp else 2.dp)
    ) {
        repeat(count) { at ->
            Box(
                Modifier
                    .weight(1f)
                    .fillMaxWidth()
                    .background(
                        if (at == current) colors.tint else colors.label.copy(alpha = 0.25f),
                        RoundedCornerShape(1.5.dp)
                    )
            )
        }
    }
}

// Past this many, gaps between the ticks would leave no room for the ticks.
private const val CROWDED = 12
