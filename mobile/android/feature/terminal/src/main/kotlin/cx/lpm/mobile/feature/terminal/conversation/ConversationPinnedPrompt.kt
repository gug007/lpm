package cx.lpm.mobile.feature.terminal.conversation

import androidx.annotation.DrawableRes
import androidx.annotation.StringRes
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyListItemInfo
import androidx.compose.foundation.lazy.LazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.VerticalDivider
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.max
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.VideoRequest
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.core.ui.rememberClockTime
import cx.lpm.mobile.feature.terminal.R

/**
 * One line across the top of the conversation: the prompt of the turn being read, which a
 * tap goes back to, the chat's [pins], the list of its prompts and the way to those around
 * it. [line] is null in a chat with pins and no prompt. iOS `ConversationPinnedPrompt`, the
 * desktop's ConversationPinnedPrompt.
 */
@Composable
internal fun ConversationPinnedPrompt(
    line: ConversationPromptLine?,
    seesEnd: Boolean,
    onShow: (String) -> Unit,
    onList: () -> Unit,
    onStep: (next: Boolean) -> Unit,
    modifier: Modifier = Modifier,
    pins: (@Composable () -> Unit)? = null
) {
    val colors = LpmTheme.colors
    val steps = line?.several == true
    Column(modifier.fillMaxWidth().background(colors.secondarySystemBackground)) {
        Row(
            Modifier
                .align(Alignment.CenterHorizontally)
                .widthIn(max = 680.dp)
                .fillMaxWidth()
                .heightIn(min = PinnedPrompt.MIN_HEIGHT)
                .padding(start = 16.dp, end = if (steps) 6.dp else 16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (line != null) {
                Prompt(
                    line.prompt,
                    timed = pins == null,
                    onShow = { onShow(line.prompt.row) },
                    modifier = Modifier.weight(1f)
                )
            } else {
                Spacer(Modifier.weight(1f))
            }
            pins?.invoke()
            if (line != null && steps) {
                VerticalDivider(Modifier.height(18.dp), color = colors.separator)
                Row {
                    Step(
                        DesignR.drawable.ic_format_list_bulleted,
                        R.string.conversation_list_prompts,
                        enabled = true,
                        onClick = onList
                    )
                    Step(
                        DesignR.drawable.ic_keyboard_arrow_up,
                        R.string.conversation_previous_prompt,
                        enabled = line.before != null
                    ) { onStep(false) }
                    Step(
                        DesignR.drawable.ic_keyboard_arrow_down,
                        R.string.conversation_next_prompt,
                        enabled = line.after != null && !seesEnd
                    ) { onStep(true) }
                }
            }
        }
        HorizontalDivider(color = colors.separator)
    }
}

@Composable
private fun Prompt(
    prompt: ConversationPromptLine.Prompt,
    timed: Boolean,
    onShow: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val said = remember(prompt.text) { PinnedPrompt.said(prompt.text) }
    val video = remember(prompt.text) { VideoRequest.read(prompt.text) != null }
    val time = rememberClockTime(prompt.at)
    val label = stringResource(R.string.conversation_pinned_prompt, said)
    Row(
        modifier
            .clickable(interactionSource = null, indication = null, onClick = onShow)
            .clearAndSetSemantics {
                contentDescription = label
                role = Role.Button
                onClick {
                    onShow()
                    true
                }
            }
            .heightIn(min = PinnedPrompt.MIN_HEIGHT),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_arrow_upward),
            contentDescription = null,
            modifier = Modifier.size(14.dp),
            tint = colors.tertiaryLabel
        )
        if (video) {
            Icon(
                painterResource(DesignR.drawable.ic_videocam),
                contentDescription = null,
                modifier = Modifier.size(15.dp),
                tint = agentPausedTint
            )
        }
        Text(
            text = said,
            modifier = Modifier.weight(1f),
            style = LpmTheme.typography.footnote,
            color = colors.secondaryLabel,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        if (timed && time != null) {
            Text(
                text = time,
                style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                color = colors.tertiaryLabel,
                maxLines = 1
            )
        }
    }
}

@Composable
private fun Step(
    @DrawableRes icon: Int,
    @StringRes label: Int,
    enabled: Boolean,
    onClick: () -> Unit
) {
    Box(
        Modifier
            .size(width = 38.dp, height = PinnedPrompt.MIN_HEIGHT)
            .clip(RoundedCornerShape(8.dp))
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painterResource(icon),
            contentDescription = stringResource(label),
            tint = LpmTheme.colors.secondaryLabel.let {
                if (enabled) it else it.copy(alpha = 0.3f)
            },
            modifier = Modifier.size(20.dp)
        )
    }
}

/**
 * The line for the turn whose row is at the top of [list], laid out from the end up: over
 * the list or, with [pins], beside it. [room] is where a row brought to the top lands, and
 * [onShow] goes to a prompt's row.
 */
@Composable
internal fun ConversationPinnedPromptOver(
    list: LazyListState,
    rows: List<ConversationRow>,
    room: Dp,
    seesEnd: Boolean,
    onShow: (String) -> Unit,
    modifier: Modifier = Modifier,
    pins: (@Composable () -> Unit)? = null
) {
    val density = LocalDensity.current
    val roomPx = with(density) { room.roundToPx() }

    // In a list laid out from the end up, offsets count from the bottom: the row at the
    // top is the one [room] below the top of the screen, where one brought to the top
    // lands.
    fun topRow(): LazyListItemInfo? {
        val info = list.layoutInfo
        val line = info.viewportEndOffset - roomPx
        return info.visibleItemsInfo.lastOrNull { it.offset < line }
    }

    val top by remember(list, roomPx) { derivedStateOf { topRow()?.key as? String } }
    val always = pins != null
    val line = remember(rows, top, always) {
        ConversationPromptLine.of(rows, PinnedPrompt.readRow(rows, top), always)
    }
    if (line == null && pins == null) return
    var listing by rememberSaveable { mutableStateOf(false) }
    if (listing) {
        ConversationPromptsSheet(
            prompts = remember(rows) { ConversationPromptLine.all(rows) },
            reading = line?.prompt?.row,
            onGo = onShow,
            onDismiss = { listing = false }
        )
    }
    ConversationPinnedPrompt(
        line,
        seesEnd,
        onShow = onShow,
        onList = { listing = true },
        onStep = { next ->
            val slack = with(density) { PinnedPrompt.PASSED.roundToPx() }
            val passed = topRow()?.let {
                list.layoutInfo.viewportEndOffset - it.offset - it.size < roomPx - slack
            } ?: false
            val now =
                ConversationPromptLine.of(rows, PinnedPrompt.readRow(rows, top), always, passed)
            (if (next) now?.after else now?.before)?.let(onShow)
        },
        modifier = modifier,
        pins = pins
    )
}

/** Where the line is, which row it reads, and how a prompt reads on it. */
internal object PinnedPrompt {
    /** The line's height at the least. */
    val MIN_HEIGHT = 34.dp

    /** How far a prompt's row, with the space over it, goes up before its words start to. */
    val PASSED = 24.dp

    /**
     * Where a row brought to the top lands, under the line at this text size: the row there
     * is the one being read, so going to a prompt has the line name it.
     */
    @Composable
    fun room(): Dp {
        val line = with(LocalDensity.current) { LpmTheme.typography.footnote.lineHeight.toDp() }
        return max(MIN_HEIGHT, line) + 6.dp
    }

    /** What the list draws under its newest row, by key. */
    private val UNDER_ROWS = setOf("plan", "awaiting", "status", "end")

    /**
     * The row being read when the list item [top] is at the top of the screen: the newest
     * of [rows] once only what comes under it is left there, as over a tall question.
     */
    fun readRow(rows: List<ConversationRow>, top: String?): String? =
        if (top in UNDER_ROWS) rows.lastOrNull()?.id else top

    private val picture = Regex("\\[Image #\\d+]")
    private val spaces = Regex("\\s+")

    /**
     * A prompt's own words on one line, without the lines it quotes, its pictures' marks or
     * the command that asks for a video.
     */
    fun said(text: String): String {
        VideoRequest.read(text)?.let { return if (it.about.isEmpty()) "Video" else said(it.about) }
        val own = text.split("\n").filterNot { it.trim().startsWith(">") }.joinToString(" ")
        val words = own.ifBlank { text }
        return words.replace(picture, " ").split(spaces).filter { it.isNotEmpty() }
            .joinToString(" ").ifEmpty { "Image" }
    }
}
