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
import cx.lpm.mobile.core.model.ConversationFailures
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationStep
import cx.lpm.mobile.core.model.ConversationTool
import cx.lpm.mobile.core.model.formatDuration
import cx.lpm.mobile.core.model.showsDiff
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R
import kotlinx.coroutines.delay

/**
 * One thing the agent did, on a line of a steps card that opens to what it was given
 * and what came back. One that failed says so by its mark alone. [nested] inside an opened
 * run of calls, which is the line around it. [aside] ends the line, a control of its own.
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
    val asking = askedStep(live && tool.isRunning)
    val waits = asking.step == item.id
    // An edit still to approve shows whole on the card that asks, and only there.
    val unapproved = asking.step != null
    val opens = detailedChat() && tool.showsDiff && !unapproved
    val (picked, pick) = rememberPicked()
    val expanded = picked ?: opens
    var menuOpen by remember { mutableStateOf(false) }
    val added = tool.added
    val removed = tool.removed
    val tone = if (waits) {
        MarkTone.Waiting
    } else {
        MarkTone.of(tool.state, running = live && tool.isRunning, retried = tool.retried)
    }
    val folder = if (tool.sharesName) sharedFolder(tool, actions.projectPath) else ""
    val said = said(tool, tone, folder)
    // A command the agent is still running, timed and followed under its line.
    val command = tone == MarkTone.Running && tool.what == "run"
    val since = asking.since(item, tool)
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
        failed = false,
        modifier = modifier,
        menu = {
            ConversationStepMenu(
                expanded = menuOpen,
                onDismiss = { menuOpen = false },
                tool = tool,
                spoken = said,
                detail = actions.detail(item),
                onOpenPath = actions.onOpenPath
            )
        }
    ) {
        StepLine(
            expanded = expanded,
            spoken = tool.took?.let {
                "$said, ${stringResource(R.string.conversation_took, formatDuration(it))}"
            } ?: said,
            onClick = { pick(!expanded) },
            onLongClick = { menuOpen = true },
            picked = picked == true,
            tone = tone,
            trailing = { tool.took?.let { ConversationStepTook(it) } },
            aside = withLink(tool, aside)
        ) {
            Text(
                text = words(tool, tone),
                // The folder gives way to the name, so it's what takes the room left.
                modifier = if (folder.isEmpty()) Modifier.weight(1f, fill = false) else Modifier,
                style = LpmTheme.typography.subheadline,
                color = LpmTheme.colors.label,
                maxLines = if (expanded) Int.MAX_VALUE else stepLineLimit(),
                overflow = TextOverflow.Ellipsis
            )
            if (folder.isNotEmpty()) {
                Text(
                    text = folder,
                    modifier = Modifier.weight(1f, fill = false),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.StartEllipsis
                )
            }
            if (added != null && removed != null) DiffStat(added, removed)
            if (command && since != null) ConversationStepRunning(since)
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
                room = if (opens) diffRoom(tool) else 0.dp,
                rest = actions.rememberRest(item)
            )
        } else if (previews && !unapproved) {
            ConversationEditPreview(item, tool.path, actions, Modifier.padding(start = 14.dp))
        }
    }
}

/**
 * A run of calls on one line, opening to each of them: reads and searches ("Read 3 files,
 * searched twice"), or commands that are over, the way the terminal shows them ("Ran 6
 * commands · 1 failed · 1 retried": in red only when nothing worked after a failure, those
 * a later run of the same command put right in tertiary). [aside] ends the line, a control
 * of its own.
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
    val asked = askedStep(live && steps.any { it.isRunning }).step
    val waits = asked != null && run.items.any { it.id == asked }
    val (failed, retried, stuck) = ConversationFailures.of(steps)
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
                waits -> MarkTone.Waiting
                allFailed -> MarkTone.Failed
                running == null -> MarkTone.Done
                live -> MarkTone.Running
                else -> MarkTone.Stopped
            },
            aside = aside
        ) {
            Text(
                text = stepWords(label, note = note, stuck = stuck, tried = tried),
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                maxLines = stepLineLimit(),
                overflow = TextOverflow.Ellipsis
            )
            if (waits) ConversationStepsWaiting()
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
private fun words(tool: ConversationTool, tone: MarkTone): AnnotatedString = stepWords(
    verb(tool, tone),
    note = note(tool, tone),
    subject = tool.subject,
    code = tool.code,
    retried = tool.retried,
    waits = tone == MarkTone.Waiting
)

/**
 * A step line's words: what was done, what on, and how it went, in red only when it's
 * [stuck] on a failure nothing worked after, then [tried], how many failures were put
 * right. A [retried] line, a failure a later run of the same step put right, recedes: all
 * but its subject tertiary. One that [waits] on the reader's yes says so in amber. The line
 * sits right among the agent's words, so all of it is quieter than they are.
 */
@Composable
internal fun stepWords(
    lead: String,
    note: String,
    subject: String = "",
    code: Boolean = false,
    stuck: Boolean = false,
    retried: Boolean = false,
    tried: String = "",
    waits: Boolean = false
): AnnotatedString {
    val colors = LpmTheme.colors
    val muted = if (retried) colors.tertiaryLabel else colors.secondaryLabel
    return buildAnnotatedString {
        withStyle(SpanStyle(color = if (waits) colors.orange else muted)) { append(lead) }
        if (subject.isNotEmpty()) {
            append(" ")
            withStyle(
                SpanStyle(
                    color = colors.secondaryLabel,
                    fontFamily = if (code) FontFamily.Monospace else null
                )
            ) { append(subject) }
        }
        if (note.isNotEmpty()) {
            withStyle(SpanStyle(color = if (stuck) colors.red else muted)) {
                append(" · $note")
            }
        }
        if (tried.isNotEmpty()) {
            withStyle(SpanStyle(color = colors.tertiaryLabel)) { append(" · $tried") }
        }
    }
}

/** "app/blog/": the folder of an edit whose turn edited another file of its name. */
private fun sharedFolder(tool: ConversationTool, projectPath: (String) -> String?): String {
    val path = projectPath(tool.path) ?: tool.path
    return path.dropLast(path.substringAfterLast('/').length)
}

/** Left running by an agent no longer at it, a call reads as over. */
@Composable
private fun verb(tool: ConversationTool, tone: MarkTone): String = when {
    tone == MarkTone.Waiting -> stringResource(tone.word)
    tone == MarkTone.Stopped && tool.past.isNotEmpty() -> tool.past
    else -> tool.verb
}

@Composable
private fun note(tool: ConversationTool, tone: MarkTone): String {
    if (tone != MarkTone.Stopped) return tool.note
    return listOf(tool.note, stringResource(R.string.conversation_step_stopped))
        .filter { it.isNotEmpty() }
        .joinToString(" · ")
}

@Composable
private fun said(tool: ConversationTool, tone: MarkTone, folder: String): String {
    val added = tool.added
    val removed = tool.removed
    val changes = if (added != null && removed != null) {
        stringResource(R.string.conversation_changes, "$added", "$removed")
    } else {
        null
    }
    // The mark says it already.
    val verb = if (tone == MarkTone.Waiting) "" else verb(tool, tone)
    return listOfNotNull(
        listOf(verb, tool.subject).filter { it.isNotEmpty() }.joinToString(" "),
        folder.ifEmpty { null }?.let { stringResource(R.string.conversation_in_folder, it) },
        note(tool, tone).ifEmpty { null },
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
