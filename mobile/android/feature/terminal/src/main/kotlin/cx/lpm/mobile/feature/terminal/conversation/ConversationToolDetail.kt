package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.diff.extension
import cx.lpm.mobile.feature.terminal.R

/** What an opened call shows: what it was given, what came back, and its file. */
@Composable
internal fun ConversationToolDetail(
    detail: ConversationDetail?,
    path: String,
    onOpenPath: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        when (detail) {
            ConversationDetail.Loading, null ->
                ActivityIndicator(Modifier.waitIn(), size = ActivityIndicatorSize.Small)

            is ConversationDetail.Failed -> Text(
                text = detail.error,
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.red
            )

            is ConversationDetail.Parts -> {
                val ext = remember(path) { extension(path) }
                detail.parts.forEach { ConversationPartView(it, ext) }
                if (detail.parts.isEmpty() && path.isEmpty()) {
                    Text(
                        text = stringResource(R.string.conversation_nothing_more),
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }
        }
        if (path.isNotEmpty()) {
            CapsuleButton(
                text = stringResource(R.string.conversation_open_file),
                onClick = { onOpenPath(path) },
                color = LpmTheme.colors.label,
                leading = {
                    Icon(
                        painter = painterResource(DesignR.drawable.ic_description),
                        contentDescription = null,
                        tint = LpmTheme.colors.label,
                        modifier = Modifier.size(16.dp)
                    )
                }
            )
        }
    }
}
