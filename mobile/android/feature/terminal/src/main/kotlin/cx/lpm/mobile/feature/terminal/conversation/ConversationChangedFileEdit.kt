package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.feature.terminal.R

/**
 * What one edit of a turn did to a file, read when its row in the files list opens: iOS
 * `ConversationChangedFileEdit`.
 */
@Composable
internal fun ConversationChangedFileEdit(
    item: ConversationItem,
    path: String,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    LaunchedEffect(item.id) { actions.onLoadDetail(item) }
    when (val detail = actions.detail(item)) {
        is ConversationDetail.Parts -> {
            val part = (
                detail.parts.firstOrNull { it.style == ConversationPart.Style.Diff }
                    ?: detail.parts.firstOrNull { it.label == "Contents" }
                )?.copy(label = "")
            if (part != null) {
                ConversationPartView(part, path.substringAfterLast('.', ""), modifier)
            } else {
                Note(stringResource(R.string.conversation_edit_no_diff), modifier)
            }
        }

        is ConversationDetail.Failed -> Note(
            stringResource(R.string.conversation_edit_failed),
            modifier
        )

        ConversationDetail.Loading, null -> Note(
            stringResource(R.string.conversation_edit_loading),
            modifier
        )
    }
}

@Composable
private fun Note(text: String, modifier: Modifier = Modifier) {
    Text(
        text = text,
        modifier = modifier,
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.secondaryLabel
    )
}
