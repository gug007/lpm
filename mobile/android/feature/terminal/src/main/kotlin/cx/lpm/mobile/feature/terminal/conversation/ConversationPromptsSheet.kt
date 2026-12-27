package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SearchField
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.VideoRequest
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.composer.SheetHeader

/** More prompts than this get a field to filter them. */
private const val UNFILTERED = 10

/** The rows left over the prompt being read, so it opens among the others. */
private const val ROWS_BEFORE = 3

/**
 * The chat's loaded [prompts] in their order, a line each, opened at the one being read
 * ([reading], its row); a tap goes to it (the desktop's ConversationPromptsMenu).
 */
@Composable
internal fun ConversationPromptsSheet(
    prompts: List<ConversationPromptLine.Prompt>,
    reading: String?,
    onGo: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState(medium = true)
    val haptics = LocalHapticFeedback.current
    var query by remember { mutableStateOf("") }
    val filters = prompts.size > UNFILTERED
    val shown = remember(prompts, query, filters) {
        if (filters) ConversationPromptLine.having(query, prompts) else prompts
    }
    val list = rememberLazyListState(
        initialFirstVisibleItemIndex = remember {
            (prompts.indexOfFirst { it.row == reading } - ROWS_BEFORE).coerceAtLeast(0)
        }
    )
    LaunchedEffect(query) { if (query.isNotEmpty()) list.scrollToItem(0) }
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        SheetHeader(
            title = stringResource(R.string.conversation_prompts),
            trailing = stringResource(R.string.conversation_done) to { sheet.dismiss(onDismiss) }
        )
        if (filters) {
            SearchField(
                query = query,
                onQueryChange = { query = it },
                placeholder = stringResource(R.string.conversation_filter_prompts),
                modifier = Modifier.padding(start = 16.dp, end = 16.dp, top = 12.dp, bottom = 8.dp)
            )
        }
        if (shown.isEmpty()) {
            Box(Modifier.fillMaxWidth().padding(top = 48.dp)) {
                EmptyState(
                    title = stringResource(R.string.conversation_no_matches),
                    icon = painterResource(DesignR.drawable.ic_search),
                    description = stringResource(R.string.conversation_no_prompt_matches)
                )
            }
        }
        LazyColumn(
            Modifier.weight(1f).fillMaxWidth(),
            state = list,
            contentPadding = PaddingValues(vertical = 8.dp)
        ) {
            itemsIndexed(shown, key = { _, prompt -> prompt.row }) { index, prompt ->
                if (index > 0) {
                    HorizontalDivider(
                        Modifier.padding(start = 16.dp),
                        color = LpmTheme.colors.separator
                    )
                }
                PromptRow(prompt, reading = prompt.row == reading) {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    sheet.dismiss(onDismiss)
                    onGo(prompt.row)
                }
            }
        }
    }
}

@Composable
private fun PromptRow(
    prompt: ConversationPromptLine.Prompt,
    reading: Boolean,
    onClick: () -> Unit
) {
    val colors = LpmTheme.colors
    val said = remember(prompt.text) { PinnedPrompt.said(prompt.text) }
    val video = remember(prompt.text) { VideoRequest.read(prompt.text) != null }
    Row(
        Modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = if (reading) 0.09f else 0f))
            .clickable(role = Role.Button, onClick = onClick)
            .semantics(mergeDescendants = true) { selected = reading }
            .heightIn(min = 44.dp)
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (video) {
            Icon(
                painterResource(DesignR.drawable.ic_videocam),
                contentDescription = stringResource(R.string.conversation_prompt_video),
                modifier = Modifier.size(16.dp),
                tint = agentPausedTint
            )
        }
        Text(
            text = said,
            modifier = Modifier.weight(1f),
            style = LpmTheme.typography.subheadline,
            color = colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        prompt.at?.let {
            Text(
                text = chatMoment(it),
                style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                color = colors.secondaryLabel,
                maxLines = 1
            )
        }
    }
}
