package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.feature.terminal.R

/**
 * The prompt of the turn being read, once it has gone off the top: one line across the
 * top of the conversation, and a tap goes back to it. iOS `ConversationPinnedPrompt`,
 * the desktop's ConversationPinnedPrompt. [trailing] is left at its end, for what floats
 * over the corner.
 */
@Composable
internal fun ConversationPinnedPrompt(
    text: String,
    at: Long?,
    onShow: () -> Unit,
    modifier: Modifier = Modifier,
    trailing: Dp = SIDE
) {
    val colors = LpmTheme.colors
    val said = remember(text) { PinnedPrompt.said(text) }
    val time = rememberClockTime(at)
    val label = stringResource(R.string.conversation_pinned_prompt, said)
    Column(modifier.fillMaxWidth().background(colors.secondarySystemBackground)) {
        Row(
            Modifier
                .fillMaxWidth()
                .clickable(role = Role.Button, onClick = onShow)
                .clearAndSetSemantics {
                    contentDescription = label
                    role = Role.Button
                    onClick {
                        onShow()
                        true
                    }
                }
                .heightIn(min = PinnedPrompt.MIN_HEIGHT),
            horizontalArrangement = Arrangement.Center,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                Modifier
                    .widthIn(max = MAX_WIDTH)
                    .fillMaxWidth()
                    .padding(start = SIDE, end = trailing),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painterResource(DesignR.drawable.ic_arrow_upward),
                    contentDescription = null,
                    modifier = Modifier.size(14.dp),
                    tint = colors.tertiaryLabel
                )
                Text(
                    text = said,
                    modifier = Modifier.weight(1f),
                    style = LpmTheme.typography.footnote,
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                // A phone's width leaves room for little more than the prompt.
                if (time != null && trailing <= SIDE) {
                    Text(
                        text = time,
                        style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                        color = colors.tertiaryLabel,
                        maxLines = 1
                    )
                }
            }
        }
        HorizontalDivider(color = colors.separator)
    }
}

private val MAX_WIDTH = 680.dp
private val SIDE = 16.dp

/**
 * Over the top of [list], the prompt of the turn whose row is at the top of the screen, when
 * that [pins], and the view switch in the corner over [surface]; [onShow] goes to that
 * prompt's row.
 */
@Composable
internal fun BoxScope.ConversationTopOver(
    list: LazyListState,
    rows: List<ConversationRow>,
    pins: Boolean,
    surface: Color,
    onShow: (String) -> Unit
) {
    val pinned = if (pins) rememberPinnedPrompt(list, rows) else null
    if (pinned != null) {
        val density = LocalDensity.current
        val width by remember(list, density) {
            derivedStateOf { with(density) { list.layoutInfo.viewportSize.width.toDp() } }
        }
        ConversationPinnedPrompt(
            pinned.text,
            pinned.at,
            onShow = { onShow(pinned.row) },
            modifier = Modifier.align(Alignment.TopCenter),
            // What the switch covers of the column, or the column's own margin.
            trailing = max(SIDE, VIEW_SWITCH_WIDTH - max(0.dp, width - MAX_WIDTH) / 2)
        )
    }
    // On the pinned prompt's line when there is one, rather than across its edge.
    ConversationViewSwitch(
        surface,
        Modifier
            .align(Alignment.TopEnd)
            .padding(top = if (pinned != null) 1.dp else 8.dp, end = 12.dp)
    )
}

/**
 * The prompt of the turn whose row is at the top of [list], laid out from the end up; null
 * while there's none to pin.
 */
@Composable
private fun rememberPinnedPrompt(
    list: LazyListState,
    rows: List<ConversationRow>
): PinnedPrompt.Pinned? {
    val roomDp = PinnedPrompt.room()
    val room = with(LocalDensity.current) { roomDp.roundToPx() }
    // In a list laid out from the end up, offsets count from the bottom: the row at the
    // top is the one [PinnedPrompt.room] below the top of the screen, where one brought
    // to the top lands.
    val top by remember(list, room) {
        derivedStateOf {
            val info = list.layoutInfo
            val line = info.viewportEndOffset - room
            info.visibleItemsInfo.lastOrNull { it.offset < line }?.key as? String
        }
    }
    return remember(rows, top) { PinnedPrompt.prompt(rows, PinnedPrompt.readRow(rows, top)) }
}

/** Which prompt pins, and how it reads on one line. */
internal object PinnedPrompt {
    /** The bar's height at the least. */
    val MIN_HEIGHT = 34.dp

    /**
     * Where a row brought to the top lands, under the bar at this text size: the row there
     * is the one being read, so going back to the pinned prompt never pins the one before.
     */
    @Composable
    fun room(): Dp {
        val line = with(LocalDensity.current) { LpmTheme.typography.footnote.lineHeight.toDp() }
        return max(VIEW_SWITCH_ROOM, max(MIN_HEIGHT, line) + 6.dp)
    }

    /** A prompt pinned: its row, its words and when it was sent. */
    data class Pinned(val row: String, val text: String, val at: Long?)

    /** What the list draws under its newest row, by key. */
    private val UNDER_ROWS = setOf("plan", "awaiting", "status", "end")

    /**
     * The row being read when the list item [top] is at the top of the screen: the newest
     * of [rows] once only what comes under it is left there, as over a tall question.
     */
    fun readRow(rows: List<ConversationRow>, top: String?): String? =
        if (top in UNDER_ROWS) rows.lastOrNull()?.id else top

    /**
     * Of [rows], oldest first, the prompt of the turn the row [top] at the top of the
     * screen is in, once that prompt is wholly above it: none while a prompt is the top row.
     */
    fun prompt(rows: List<ConversationRow>, top: String?): Pinned? {
        val at =
            top?.let { id -> rows.indexOfFirst { it.id == id } }?.takeIf { it > 0 } ?: return null
        if ((rows[at] as? ConversationRow.Entry)?.item?.kind is ConversationItem.Kind.Prompt) {
            return null
        }
        for (i in at - 1 downTo 0) {
            val item = (rows[i] as? ConversationRow.Entry)?.item ?: continue
            val prompt = item.kind as? ConversationItem.Kind.Prompt ?: continue
            return Pinned(rows[i].id, prompt.text, item.at)
        }
        return null
    }

    /** A prompt's own words on one line, without the lines it quotes. */
    fun said(text: String): String {
        val own = text.split("\n").filterNot { it.trim().startsWith(">") }.joinToString(" ")
        val words = own.ifBlank { text }
        return words.split(Regex("\\s+")).filter { it.isNotEmpty() }.joinToString(" ")
    }
}
