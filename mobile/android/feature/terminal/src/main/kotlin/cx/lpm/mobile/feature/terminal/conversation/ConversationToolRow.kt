package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationStep
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.showsDiff
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.delay

/**
 * One thing the agent did, on a line of a steps card that opens to what it was given
 * and what came back. [nested] inside an opened run of calls, which is the line around it.
 * [aside] ends the line, a control of its own.
 */
@Composable
internal fun ConversationToolRow(
    item: ConversationItem,
    tool: ConversationTool,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    nested: Boolean = false,
    previews: Boolean = false,
    aside: (@Composable () -> Unit)? = null
) {
    val opens = detailedChat() && tool.showsDiff
    val (picked, pick) = rememberPicked()
    val expanded = picked ?: opens
    var menuOpen by remember { mutableStateOf(false) }
    val added = tool.added
    val removed = tool.removed
    val tone = MarkTone.of(tool.state, running = live && tool.isRunning, retried = tool.retried)
    val stopped = tone == MarkTone.Stopped
    val spoken = spoken(tool, stopped)
    // A command the agent is still running, timed and followed under its line.
    val command = live && tool.isRunning && tool.what == "run"
    val since = item.at
    // Once more when the call ends: it has more to show then.
    if (expanded) {
        LaunchedEffect(item.id, tool.state) {
            // Opened by itself, it loads once it's been near the screen a moment, so a fast
            // scroll doesn't ask for each one it passes.
            if (opens && actions.detail(item) == null) delay(CALM_MS)
            actions.onLoadDetail(item)
        }
    }
    StepBox(
        nested = nested,
        failed = tone == MarkTone.Failed,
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
            onClick = { pick(!expanded) },
            onLongClick = { menuOpen = true },
            picked = picked == true,
            tone = tone,
            aside = withLink(tool, aside)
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
                Modifier.padding(start = 14.dp),
                command = tool.command
            )
        }
        if (expanded) {
            ConversationToolDetail(
                actions.detail(item),
                tool.path,
                actions.onOpenPath,
                file = ConversationDiffFile.of(tool, actions.projectPath),
                command = tool.what == "run",
                room = if (opens) diffRoom(tool) else 0.dp
            )
        } else if (previews) {
            ConversationEditPreview(item, tool.path, actions, Modifier.padding(start = 14.dp))
        }
    }
}

/**
 * A run of calls on one line, opening to each of them: reads and searches ("Read 3 files,
 * searched twice"), or commands that are over, the way the terminal shows them ("Ran 6
 * commands · 1 failed · 1 retried": failures still open in red, those a later run of the
 * same command put right in tertiary). [aside] ends the line, a control of its own.
 */
@Composable
internal fun ConversationCalls(
    run: ConversationStep,
    live: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier,
    aside: (@Composable () -> Unit)? = null
) {
    var expanded by rememberSaveable { mutableStateOf(false) }
    val steps = run.items.mapNotNull { it.tool?.takeIf { tool -> !tool.isThought } }
    val failed = steps.count { it.state == ConversationTool.State.Failed && !it.retried }
    val retried = steps.count { it.retried }
    val running = steps.lastOrNull()?.takeIf { it.isRunning }
    // Failed only when none worked; a failure among calls that did shows in the count.
    val allFailed = failed > 0 && failed == steps.size
    val label = when (run) {
        is ConversationStep.Lookups -> lookupsLabel(run, running?.takeIf { live })

        is ConversationStep.Commands -> pluralStringResource(
            R.plurals.conversation_ran,
            run.ran,
            run.ran
        )

        else -> ""
    }
    val note = if (failed > 0) {
        pluralStringResource(R.plurals.conversation_failed, failed, failed)
    } else {
        ""
    }
    val tried = if (retried > 0) {
        pluralStringResource(R.plurals.conversation_retried, retried, retried)
    } else {
        ""
    }
    StepBox(nested = false, failed = false, modifier = modifier) {
        StepLine(
            expanded = expanded,
            spoken = listOf(label, note, tried).filter { it.isNotEmpty() }.joinToString(", "),
            onClick = { expanded = !expanded },
            onLongClick = null,
            tone = when {
                allFailed -> MarkTone.Failed
                running == null -> MarkTone.Done
                live -> MarkTone.Running
                else -> MarkTone.Stopped
            },
            aside = aside
        ) {
            Text(
                text = stepWords(label, note = note, failed = true, tried = tried),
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

private const val CALM_MS = 120L

/** About the height of an edit's diff: its lines, as many as show before the rest is asked for. */
private fun diffRoom(tool: ConversationTool): Dp =
    ((tool.added ?: 0) + (tool.removed ?: 0)).coerceAtMost(24).dp * 16

internal val ConversationTool.isRunning: Boolean get() = state == ConversationTool.State.Running

/** [aside] after the page the step made or changed, when it has one. */
private fun withLink(
    tool: ConversationTool,
    aside: (@Composable () -> Unit)?
): (@Composable () -> Unit)? {
    if (tool.link.isEmpty()) return aside
    return {
        ConversationStepLink(tool.link, tool.subject)
        aside?.invoke()
    }
}

@Composable
private fun words(tool: ConversationTool, stopped: Boolean): AnnotatedString = stepWords(
    verb(tool, stopped),
    note = note(tool, stopped),
    failed = tool.state == ConversationTool.State.Failed,
    subject = tool.subject,
    code = tool.code,
    retried = tool.retried
)

/**
 * A step line's words: what was done, what on, and how it went, in red when that's a
 * failure, then [tried], how many failures were put right. A [retried] line, a failure a
 * later run of the same step put right, recedes: its subject secondary, the rest tertiary.
 * A plain line sits right among the agent's words, so all of it is quieter than they are.
 */
@Composable
internal fun stepWords(
    lead: String,
    note: String,
    failed: Boolean,
    subject: String = "",
    code: Boolean = false,
    retried: Boolean = false,
    tried: String = ""
): AnnotatedString {
    val colors = LpmTheme.colors
    val muted = if (retried) colors.tertiaryLabel else colors.secondaryLabel
    val quiet = retried || LocalStepLines.current
    return buildAnnotatedString {
        withStyle(SpanStyle(color = muted)) { append(lead) }
        if (subject.isNotEmpty()) {
            append(" ")
            withStyle(
                SpanStyle(
                    color = if (quiet) colors.secondaryLabel else Color.Unspecified,
                    fontFamily = if (code) FontFamily.Monospace else null
                )
            ) { append(subject) }
        }
        if (note.isNotEmpty()) {
            withStyle(SpanStyle(color = if (failed && !retried) colors.red else muted)) {
                append(" · $note")
            }
        }
        if (tried.isNotEmpty()) {
            withStyle(SpanStyle(color = colors.tertiaryLabel)) { append(" · $tried") }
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
