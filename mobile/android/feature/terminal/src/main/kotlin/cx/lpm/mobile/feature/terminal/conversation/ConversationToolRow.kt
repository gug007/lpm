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
import androidx.compose.ui.graphics.Color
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
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.isLargeText
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationStep
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

private const val LARGE_TEXT_LINES = 3

/**
 * One thing the agent did, on a line of a steps card that opens to what it was given
 * and what came back. [nested] inside an opened run of calls, which is the line around it.
 */
@Composable
internal fun ConversationToolRow(
    item: ConversationItem,
    tool: ConversationTool,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    nested: Boolean = false,
    previews: Boolean = false
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    var menuOpen by remember { mutableStateOf(false) }
    val failed = tool.state == ConversationTool.State.Failed
    val added = tool.added
    val removed = tool.removed
    val tone = MarkTone.of(tool.state, running = live && tool.isRunning)
    val stopped = tone == MarkTone.Stopped
    val spoken = spoken(tool, stopped)
    // A command the agent is still running, timed and followed under its line.
    val command = live && tool.isRunning && tool.what == "run"
    val since = item.at
    // Once more when the call ends: it has more to show then.
    if (expanded) LaunchedEffect(item.id, tool.state) { actions.onLoadDetail(item) }
    StepBox(
        nested = nested,
        failed = failed,
        modifier = modifier,
        menu = {
            ConversationStepMenu(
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
            tone = tone
        ) {
            Text(
                text = words(tool, stopped),
                modifier = Modifier.weight(1f, fill = command),
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.label,
                maxLines = if (expanded) Int.MAX_VALUE else stepLineLimit(),
                overflow = TextOverflow.Ellipsis
            )
            if (added != null && removed != null) DiffStat(added, removed)
            if (command && since != null) ConversationStepClock(since)
        }
        if (command) {
            ConversationStepTail(
                tool.tail.orEmpty(),
                actions.onShowTerminal,
                Modifier.padding(start = 14.dp),
                command = tool.command
            )
        }
        if (expanded) {
            ConversationToolDetail(
                actions.detail(item),
                tool.path,
                actions.onOpenPath,
                file = ConversationDiffFile.of(tool, actions.projectPath)
            )
        } else if (previews) {
            ConversationEditPreview(item, tool.path, actions, Modifier.padding(start = 14.dp))
        }
    }
}

/**
 * A run of calls on one line, opening to each of them: reads and searches ("Read 3 files,
 * searched twice"), or commands that are over, the way the terminal shows them ("Ran 6
 * commands · 1 failed").
 */
@Composable
internal fun ConversationCalls(
    run: ConversationStep,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val failed = run.items.count { it.tool?.state == ConversationTool.State.Failed }
    val running = run.items.lastOrNull {
        it.tool?.isThought == false
    }?.tool?.takeIf { it.isRunning }
    val label = when (run) {
        is ConversationStep.Lookups -> lookupsLabel(run, running?.takeIf { live })

        is ConversationStep.Commands -> pluralStringResource(
            R.plurals.conversation_ran,
            run.ran,
            run.ran
        )

        else -> ""
    }
    val note = if (run is ConversationStep.Commands && failed > 0) {
        pluralStringResource(R.plurals.conversation_failed, failed, failed)
    } else {
        ""
    }
    StepBox(nested = false, failed = false, modifier = modifier) {
        StepLine(
            expanded = expanded,
            spoken = listOf(label, note).filter { it.isNotEmpty() }.joinToString(", "),
            onClick = { expanded = !expanded },
            onLongClick = null,
            tone = when {
                failed > 0 -> MarkTone.Failed
                running == null -> MarkTone.Done
                live -> MarkTone.Running
                else -> MarkTone.Stopped
            }
        ) {
            Text(
                text = stepWords(label, note = note, failed = true),
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                maxLines = stepLineLimit(),
                overflow = TextOverflow.Ellipsis
            )
        }
        if (expanded) {
            run.items.forEach { item ->
                val tool = item.tool ?: return@forEach
                if (tool.isThought) {
                    ConversationThoughtRow(tool, nested = true)
                } else {
                    ConversationToolRow(item, tool, live, actions, nested = true)
                }
            }
        }
    }
}

internal val ConversationTool.isRunning: Boolean get() = state == ConversationTool.State.Running

/** A line of a steps card, tinted red when its call failed, or a call inside an opened line. */
@Composable
internal fun StepBox(
    nested: Boolean,
    failed: Boolean,
    modifier: Modifier = Modifier,
    menu: @Composable () -> Unit = {},
    content: @Composable () -> Unit
) {
    val tint = if (failed && !nested) LpmTheme.colors.red.copy(alpha = 0.06f) else Color.Transparent
    Box(modifier) {
        Column(
            Modifier
                .fillMaxWidth()
                .background(tint)
                .padding(
                    horizontal = if (nested) 0.dp else 10.dp,
                    vertical = if (nested) 2.dp else 7.dp
                ),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) { content() }
        menu()
    }
}

/**
 * A step's line: its mark, its words, what [trailing] adds at its end, and a chevron that
 * turns as it opens. A [tone] says how it went, and is read out ahead of [spoken]. It
 * opens only when [enabled].
 */
@Composable
internal fun StepLine(
    expanded: Boolean,
    spoken: String,
    onClick: () -> Unit,
    onLongClick: (() -> Unit)?,
    tone: MarkTone? = null,
    enabled: Boolean = true,
    mark: @Composable () -> Unit = { tone?.let { ConversationMark(it) } },
    trailing: @Composable RowScope.() -> Unit = {},
    words: @Composable RowScope.() -> Unit
) {
    val said = tone?.let { "${stringResource(it.word)}, $spoken" } ?: spoken
    val state = stringResource(
        if (expanded) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    Row(
        modifier = Modifier
            .combinedClickable(
                interactionSource = null,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onLongClick = onLongClick,
                onClick = onClick
            )
            .clearAndSetSemantics {
                contentDescription = said
                stateDescription = state
            }
            .fillMaxWidth()
            .heightIn(min = 24.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        mark()
        Row(
            Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) { words() }
        trailing()
        DisclosureChevron(Modifier.rotate(if (expanded) 90f else 0f))
    }
}

/** A step line's words: at the largest text sizes a line is a few letters, so it takes three. */
@Composable
internal fun stepLineLimit(): Int = if (isLargeText()) LARGE_TEXT_LINES else 1

@Composable
private fun words(tool: ConversationTool, stopped: Boolean): AnnotatedString = stepWords(
    verb(tool, stopped),
    note = note(tool, stopped),
    failed = tool.state == ConversationTool.State.Failed,
    subject = tool.subject,
    code = tool.code
)

/** A step line's words: what was done, what on, and how it went, in red when that's a failure. */
@Composable
private fun stepWords(
    lead: String,
    note: String,
    failed: Boolean,
    subject: String = "",
    code: Boolean = false
): AnnotatedString {
    val colors = LpmTheme.colors
    return buildAnnotatedString {
        withStyle(SpanStyle(color = colors.secondaryLabel)) { append(lead) }
        if (subject.isNotEmpty()) {
            append(" ")
            withStyle(SpanStyle(fontFamily = if (code) FontFamily.Monospace else null)) {
                append(subject)
            }
        }
        if (note.isNotEmpty()) {
            withStyle(SpanStyle(color = if (failed) colors.red else colors.secondaryLabel)) {
                append(" · $note")
            }
        }
    }
}

/** Left running by an agent no longer at it, a call reads as over. */
private fun verb(tool: ConversationTool, stopped: Boolean): String =
    if (stopped && tool.past.isNotEmpty()) tool.past else tool.verb

@Composable
private fun note(tool: ConversationTool, stopped: Boolean): String {
    if (!stopped) return tool.note
    return listOf(tool.note, stringResource(R.string.conversation_step_stopped))
        .filter { it.isNotEmpty() }
        .joinToString(" · ")
}

@Composable
private fun spoken(tool: ConversationTool, stopped: Boolean): String {
    val added = tool.added
    val removed = tool.removed
    val changes = if (added != null && removed != null) {
        stringResource(R.string.conversation_changes, "$added", "$removed")
    } else {
        null
    }
    return listOfNotNull(
        listOf(verb(tool, stopped), tool.subject).filter { it.isNotEmpty() }.joinToString(" "),
        note(tool, stopped).ifEmpty { null },
        changes
    ).joinToString(", ")
}

/** "Read 3 files", "Searched twice", "Read 2 files, searched once". */
@Composable
private fun lookupsLabel(run: ConversationStep.Lookups, running: ConversationTool?): String {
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
