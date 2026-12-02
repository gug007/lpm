package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.isLargeText
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRow
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.core.ui.pulseAlpha
import cx.lpm.mobile.feature.terminal.R

private const val LARGE_TEXT_LINES = 3

/**
 * One thing the agent did, on a line that opens to what it was given and what came
 * back. [nested] inside an opened run of reads and searches, which is the box around it.
 */
@Composable
internal fun ConversationToolRow(
    item: ConversationItem,
    tool: ConversationTool,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    nested: Boolean = false
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    val failed = tool.state == ConversationTool.State.Failed
    // A step that failed shows why.
    LaunchedEffect(failed) { if (failed) expanded = true }
    val added = tool.added
    val removed = tool.removed
    val spoken = spoken(tool)
    val large = isLargeText()
    // Once more when the call ends: it has more to show then.
    if (expanded) LaunchedEffect(item.id, tool.state) { actions.onLoadDetail(item) }
    StepBox(
        nested = nested,
        modifier = modifier,
        menu = {
            ToolMenu(
                expanded = menuOpen,
                onDismiss = { menuOpen = false },
                tool = tool,
                spoken = spoken,
                detail = actions.detail(item),
                onOpenPath = actions.onOpenPath
            )
        }
    ) {
        StepLine(
            expanded = expanded,
            spoken = spoken,
            onClick = { expanded = !expanded },
            onLongClick = { menuOpen = true },
            dot = { StepDot(tool.state, running = live && tool.isRunning) }
        ) {
            Text(
                text = words(tool),
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.label,
                // At the largest text sizes a line is a few letters, so it takes three.
                maxLines = when {
                    expanded -> Int.MAX_VALUE
                    large -> LARGE_TEXT_LINES
                    else -> 1
                },
                overflow = TextOverflow.Ellipsis
            )
            if (added != null && removed != null) DiffStat(added, removed)
        }
        if (expanded) ConversationToolDetail(actions.detail(item), tool.path, actions.onOpenPath)
    }
}

/** A step's long-press menu: its words, its command, what came back, its file. */
@Composable
private fun ToolMenu(
    expanded: Boolean,
    onDismiss: () -> Unit,
    tool: ConversationTool,
    spoken: String,
    detail: ConversationDetail?,
    onOpenPath: (String) -> Unit
) {
    val copy = rememberCopy()
    ContextMenu(expanded = expanded, onDismissRequest = onDismiss) {
        ContextMenuItem(
            title = stringResource(R.string.conversation_copy),
            onClick = { copy(spoken) },
            icon = painterResource(DesignR.drawable.ic_content_copy)
        )
        if (tool.what == "run" && tool.subject.isNotEmpty()) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_command),
                onClick = { copy(tool.subject) },
                icon = painterResource(DesignR.drawable.ic_terminal)
            )
        }
        val parts = (detail as? ConversationDetail.Parts)?.parts.orEmpty()
        if (parts.size > 1) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_output),
                onClick = { copy(parts.last().text) },
                icon = painterResource(DesignR.drawable.ic_format_align_left)
            )
        }
        if (tool.path.isNotEmpty()) {
            ContextMenuItem(
                title = stringResource(R.string.conversation_copy_path),
                onClick = { copy(tool.path) },
                icon = painterResource(DesignR.drawable.ic_link)
            )
            ContextMenuItem(
                title = stringResource(R.string.conversation_open_file),
                onClick = { onOpenPath(tool.path) },
                icon = painterResource(DesignR.drawable.ic_description)
            )
        }
    }
}

/** A run of reads and searches on one line, opening to each of them. */
@Composable
internal fun ConversationLookups(
    run: ConversationRow.Lookups,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val running = run.running.takeIf { live }
    val label = lookupsLabel(run, running)
    StepBox(nested = false, modifier = modifier) {
        StepLine(
            expanded = expanded,
            spoken = label,
            onClick = { expanded = !expanded },
            onLongClick = null,
            dot = {
                StepDot(
                    if (run.failed) ConversationTool.State.Failed else ConversationTool.State.Done,
                    running = running != null
                )
            }
        ) {
            Text(
                text = label,
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.secondaryLabel,
                maxLines = if (isLargeText()) LARGE_TEXT_LINES else 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (expanded) {
            run.items.forEach { item ->
                item.tool?.let { ConversationToolRow(item, it, live, actions, nested = true) }
            }
        }
    }
}

private val ConversationTool.isRunning: Boolean get() = state == ConversationTool.State.Running

@Composable
private fun StepBox(
    nested: Boolean,
    modifier: Modifier = Modifier,
    menu: @Composable () -> Unit = {},
    content: @Composable () -> Unit
) {
    Box(modifier) {
        Column(
            Modifier
                .fillMaxWidth()
                .background(
                    LpmTheme.colors.label.copy(alpha = if (nested) 0f else 0.05f),
                    RoundedCornerShape(10.dp)
                )
                .padding(
                    horizontal = if (nested) 0.dp else 10.dp,
                    vertical = if (nested) 2.dp else 7.dp
                ),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) { content() }
        menu()
    }
}

/** A step's line: its dot, its words, and a chevron that turns as it opens. */
@Composable
private fun StepLine(
    expanded: Boolean,
    spoken: String,
    onClick: () -> Unit,
    onLongClick: (() -> Unit)?,
    dot: @Composable () -> Unit,
    words: @Composable RowScope.() -> Unit
) {
    val state = stringResource(
        if (expanded) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    Row(
        modifier = Modifier
            .combinedClickable(
                interactionSource = null,
                indication = null,
                role = Role.Button,
                onLongClick = onLongClick,
                onClick = onClick
            )
            .clearAndSetSemantics {
                contentDescription = spoken
                stateDescription = state
            }
            .fillMaxWidth()
            .heightIn(min = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        dot()
        Row(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) { words() }
        DisclosureChevron(Modifier.rotate(if (expanded) 90f else 0f))
    }
}

/** How a call went: the desktop's blue while it runs, then green or red. */
@Composable
private fun StepDot(state: ConversationTool.State, running: Boolean) {
    val colors = LpmTheme.colors
    val color = when {
        running -> colors.blue

        state == ConversationTool.State.Failed -> colors.red

        state == ConversationTool.State.Done -> colors.green

        // Left without its result by an agent no longer at it.
        else -> colors.secondaryLabel
    }
    val pulse = if (running) pulseAlpha() else null
    Box(
        Modifier
            .size(7.dp)
            .graphicsLayer { alpha = pulse?.invoke() ?: 1f }
            .background(color, CircleShape)
    )
}

@Composable
private fun words(tool: ConversationTool): AnnotatedString {
    val colors = LpmTheme.colors
    return buildAnnotatedString {
        withStyle(SpanStyle(color = colors.secondaryLabel)) { append(tool.verb) }
        if (tool.subject.isNotEmpty()) {
            append(" ")
            val family = if (tool.code) FontFamily.Monospace else null
            withStyle(SpanStyle(fontFamily = family)) { append(tool.subject) }
        }
        if (tool.note.isNotEmpty()) {
            val failed = tool.state == ConversationTool.State.Failed
            withStyle(SpanStyle(color = if (failed) colors.red else colors.secondaryLabel)) {
                append(" · ${tool.note}")
            }
        }
    }
}

@Composable
private fun spoken(tool: ConversationTool): String {
    val added = tool.added
    val removed = tool.removed
    val changes = if (added != null && removed != null) {
        stringResource(R.string.conversation_changes, "$added", "$removed")
    } else {
        null
    }
    return listOfNotNull(
        listOf(tool.verb, tool.subject).filter { it.isNotEmpty() }.joinToString(" "),
        tool.note.ifEmpty { null },
        changes
    ).joinToString(", ")
}

/** "Read 3 files", "Searched twice", "Read 2 files, searched once". */
@Composable
private fun lookupsLabel(run: ConversationRow.Lookups, running: ConversationTool?): String {
    if (running != null) {
        return stringResource(
            if (running.isRead) R.string.conversation_reading else R.string.conversation_searching
        )
    }
    val searches = run.searches
    val times = when (searches) {
        1 -> stringResource(R.string.conversation_once)
        2 -> stringResource(R.string.conversation_twice)
        else -> stringResource(R.string.conversation_times, searches.toString())
    }
    if (run.reads == 0) return stringResource(R.string.conversation_searched, times)
    val read = pluralStringResource(R.plurals.conversation_read, run.reads, run.reads)
    if (searches == 0) return read
    return stringResource(R.string.conversation_read_searched, read, times)
}
