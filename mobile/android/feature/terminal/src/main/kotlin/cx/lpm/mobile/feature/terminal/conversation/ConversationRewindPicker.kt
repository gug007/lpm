package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationRewind
import cx.lpm.mobile.core.model.relativeAgo
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.SheetHeader

/**
 * /rewind sent from the chat: Claude's list of prompts to go back to, newest first,
 * here rather than in the terminal under the chat (iOS `ConversationRewindPicker`).
 */
@Composable
internal fun ConversationRewindPicker(
    items: List<ConversationItem>,
    more: Boolean,
    loadingEarlier: Boolean,
    onEarlier: () -> Unit,
    onPick: (ConversationItem) -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState()
    var query by remember { mutableStateOf("") }
    val all = remember(items) { ConversationRewind.choices(items) }
    val lowered = remember(all) { all.map { it.item.prompt.orEmpty().lowercase() } }
    val words = query.trim().lowercase()
    val choices = remember(all, words) {
        if (words.isEmpty()) all else all.filterIndexed { i, _ -> lowered[i].contains(words) }
    }
    val (emptyTitle, emptyText) = if (words.isEmpty()) {
        R.string.conversation_rewind_none_title to R.string.conversation_rewind_none
    } else {
        R.string.conversation_rewind_no_match_title to R.string.conversation_rewind_no_match
    }
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        SheetHeader(
            title = stringResource(R.string.conversation_rewind),
            leading = stringResource(R.string.conversation_cancel) to { sheet.dismiss(onDismiss) }
        )
        SearchField(
            query = query,
            onQueryChange = { query = it },
            placeholder = stringResource(R.string.conversation_rewind_search),
            modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 8.dp)
        )
        if (choices.isEmpty()) {
            Box(Modifier.fillMaxWidth().padding(top = 48.dp)) {
                EmptyState(
                    title = stringResource(emptyTitle),
                    icon = painterResource(DesignR.drawable.ic_history),
                    description = stringResource(emptyText)
                )
            }
        }
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding)
        ) {
            if (choices.isNotEmpty()) {
                ListSection(footer = stringResource(R.string.conversation_rewind_footer)) {
                    choices.forEach { choice -> ChoiceRow(choice) { onPick(choice.item) } }
                }
            }
            if (more) {
                ListSection {
                    ButtonRow(
                        text = stringResource(
                            if (loadingEarlier) {
                                R.string.conversation_edit_loading
                            } else {
                                R.string.conversation_rewind_earlier
                            }
                        ),
                        onClick = onEarlier,
                        enabled = !loadingEarlier
                    )
                }
            }
        }
    }
}

@Composable
private fun ChoiceRow(choice: ConversationRewind.Choice, onClick: () -> Unit) {
    val files = if (choice.changed == 0) {
        stringResource(R.string.conversation_rewind_no_changes)
    } else {
        pluralStringResource(
            R.plurals.conversation_rewind_changed_since,
            choice.changed,
            choice.changed
        )
    }
    val detail = choice.item.at?.let { at ->
        val ago = relativeAgo(at / 1_000, System.currentTimeMillis() / 1_000)
        stringResource(R.string.conversation_rewind_when, ago, files)
    } ?: files
    ListRow(onClick = onClick) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                ConversationRewind.firstLine(choice.item.prompt.orEmpty()),
                style = LpmTheme.typography.body,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                detail,
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
