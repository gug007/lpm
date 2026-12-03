package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationItem
import cx.lpm.mobile.core.model.ConversationPart
import cx.lpm.mobile.feature.terminal.R

private const val PREVIEW_LINES = 6

/**
 * The diff of the newest edit in the turn the agent is working on, under its line: its
 * first lines, the rest on asking, and the way to the whole diff. The desktop's
 * ConversationEditPreview.
 */
@Composable
internal fun ConversationEditPreview(
    item: ConversationItem,
    path: String,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    LaunchedEffect(item.id, item.tool?.state) { actions.onLoadDetail(item) }
    val parts = (actions.detail(item) as? ConversationDetail.Parts)?.parts ?: return
    // Unlabelled: the line above says what it is.
    val part = (
        parts.firstOrNull { it.style == ConversationPart.Style.Diff }
            ?: parts.firstOrNull { it.label == "Contents" }
        )?.copy(label = "") ?: return
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        ConversationPartView(part, path.substringAfterLast('.', ""), fold = PREVIEW_LINES)
        LinkButton(
            text = stringResource(R.string.conversation_open_diff),
            onClick = { actions.onReview(actions.projectPath(path)) },
            textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
        )
    }
}
