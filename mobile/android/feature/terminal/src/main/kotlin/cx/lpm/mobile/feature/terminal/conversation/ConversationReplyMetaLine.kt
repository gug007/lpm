package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationReplyMeta
import cx.lpm.mobile.core.model.ReplyFooterItem
import cx.lpm.mobile.core.ui.R as UiR
import cx.lpm.mobile.core.ui.diff.DiffStat
import cx.lpm.mobile.feature.terminal.R

/**
 * Beside a finished turn's reply actions, on one line: how long the turn took, the files
 * it changed, which open their list under the reply ([filesOpen], [onFiles]), the model
 * and level that wrote it, the tokens it took and what they'd cost at API prices, and when
 * it came, as the reply footer chooses them ([parts] of [meta]). A tap on the line shows it
 * all: [details], every part. [undo], told whether the files are right before it, comes
 * after them, the ones it takes back, and stays when every detail is turned off.
 */
@Composable
internal fun ConversationReplyMetaLine(
    meta: ConversationReplyMeta,
    parts: List<ConversationReplyMeta.Part>,
    details: List<ConversationReplyMeta.Part>,
    modifier: Modifier = Modifier,
    filesOpen: Boolean = false,
    onFiles: () -> Unit = {},
    undo: (@Composable (afterFiles: Boolean) -> Unit)? = null
) {
    if (parts.isEmpty() && undo == null) return
    var showsDetails by remember { mutableStateOf(false) }
    val changes = meta.changes
    val files = parts.firstOrNull { it.item == ReplyFooterItem.FILES }?.takeIf { changes != null }
    val canUndo = undo != null
    val runs = remember(parts, files, canUndo) { runsOf(parts, files, canUndo) }
    Box(modifier) {
        Row(
            Modifier
                .heightIn(min = 28.dp)
                .clickable(
                    interactionSource = null,
                    indication = null,
                    onClickLabel = stringResource(R.string.conversation_details)
                ) { showsDetails = true },
            horizontalArrangement = Arrangement.spacedBy(4.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            runs.forEachIndexed { at, run ->
                if (at > 0 && run != Run.Undo) Words("·", Modifier.clearAndSetSemantics {})
                when (run) {
                    // Only the last words give way, so the line cuts off at its end.
                    is Run.Said -> Words(
                        run.text,
                        if (at == runs.lastIndex) Modifier.weight(1f, fill = false) else Modifier
                    )

                    Run.Files -> if (files != null && changes != null) {
                        FilesButton(files.text, changes.added, changes.removed, filesOpen, onFiles)
                    }

                    Run.Undo -> undo?.invoke(files != null)
                }
            }
        }
        if (showsDetails) {
            ConversationReplyDetailsPopup(meta, details) { showsDetails = false }
        }
    }
}

private sealed interface Run {
    data class Said(val text: String) : Run
    data object Files : Run
    data object Undo : Run
}

/** Runs of words, with the files' button and Undo between them where they show. */
private fun runsOf(
    parts: List<ConversationReplyMeta.Part>,
    files: ConversationReplyMeta.Part?,
    canUndo: Boolean
): List<Run> = buildList {
    fun say(said: List<ConversationReplyMeta.Part>) {
        if (said.isNotEmpty()) add(Run.Said(said.joinToString(" · ") { it.text }))
    }
    val (before, after) = parts.filter { it != files }
        .partition { it.item == ReplyFooterItem.WORKED }
    say(before)
    if (files != null) add(Run.Files)
    if (canUndo) add(Run.Undo)
    say(after)
}

@Composable
private fun Words(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        modifier = modifier,
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.tertiaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
}

private val ChevronUp = DesignR.drawable.ic_keyboard_arrow_up
private val ChevronDown = DesignR.drawable.ic_keyboard_arrow_down

/** "3 files", their counts, and a chevron: opens the files under the reply. */
@Composable
private fun FilesButton(
    text: String,
    added: Int,
    removed: Int,
    open: Boolean,
    onClick: () -> Unit
) {
    val state = stringResource(
        if (open) R.string.conversation_expanded else R.string.conversation_collapsed
    )
    // What it shows, as iOS reads its button: "4 files, +143, −21".
    val said = listOfNotNull(
        text,
        stringResource(UiR.string.ui_diff_added, added).takeIf { added > 0 },
        stringResource(UiR.string.ui_diff_removed, removed).takeIf { removed > 0 }
    ).joinToString(", ")
    val toggle = rememberReaderToggle()
    val tap = {
        toggle(opens = !open)
        onClick()
    }
    Row(
        toggle.place
            .heightIn(min = 28.dp)
            .clickable(interactionSource = null, indication = null, role = Role.Button) { tap() }
            .clearAndSetSemantics {
                contentDescription = said
                stateDescription = state
                role = Role.Button
                onClick {
                    tap()
                    true
                }
            },
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Words(text)
        DiffStat(added, removed)
        Icon(
            painter = painterResource(if (open) ChevronUp else ChevronDown),
            contentDescription = null,
            tint = LpmTheme.colors.tertiaryLabel,
            modifier = Modifier.size(13.dp)
        )
    }
}
