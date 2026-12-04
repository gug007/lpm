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
 * all: [details], every part.
 */
@Composable
internal fun ConversationReplyMetaLine(
    meta: ConversationReplyMeta,
    parts: List<ConversationReplyMeta.Part>,
    details: List<ConversationReplyMeta.Part>,
    modifier: Modifier = Modifier,
    filesOpen: Boolean = false,
    onFiles: () -> Unit = {}
) {
    if (parts.isEmpty()) return
    var showsDetails by remember { mutableStateOf(false) }
    val changes = meta.changes
    val files = parts.firstOrNull { it.item == ReplyFooterItem.FILES }?.takeIf { changes != null }
    // Runs of words, and null for the files' button between them where it shows.
    val runs = remember(parts, files) {
        buildList {
            val words = mutableListOf<String>()
            parts.forEach { part ->
                if (part == files) {
                    if (words.isNotEmpty()) add(words.joinToString(" · "))
                    words.clear()
                    add(null)
                } else {
                    words += part.text
                }
            }
            if (words.isNotEmpty()) add(words.joinToString(" · "))
        }
    }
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
                if (at > 0) Words("·", Modifier.clearAndSetSemantics {})
                if (run != null) {
                    // Only the last words give way, so the line cuts off at its end.
                    val last = at == runs.lastIndex
                    Words(run, if (last) Modifier.weight(1f, fill = false) else Modifier)
                } else if (files != null && changes != null) {
                    FilesButton(files.text, changes.added, changes.removed, filesOpen, onFiles)
                }
            }
        }
        if (showsDetails) {
            ConversationReplyDetailsPopup(meta, details) { showsDetails = false }
        }
    }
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
    Row(
        Modifier
            .heightIn(min = 28.dp)
            .clickable(interactionSource = null, indication = null, role = Role.Button) {
                onClick()
            }
            .clearAndSetSemantics {
                contentDescription = said
                stateDescription = state
                role = Role.Button
                onClick {
                    onClick()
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
