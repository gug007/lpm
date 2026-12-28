package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.conversation.ConversationDetail
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.OpenedIsHere
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.reporting
import cx.lpm.mobile.core.ui.diff.extension
import cx.lpm.mobile.feature.terminal.R

/**
 * What an opened call shows: what it was given, what came back, and its file. An edit's
 * change goes under a header that names its [file], which then needs no part or button
 * of its own. A [command]'s output shows its end first. [room] is held for it while it
 * loads. [rest] is the way to all of a part that came cut, by its place.
 */
@Composable
internal fun ConversationToolDetail(
    detail: ConversationDetail?,
    path: String,
    onOpenPath: (String) -> Unit,
    modifier: Modifier = Modifier,
    file: ConversationDiffFile? = null,
    report: String = "",
    command: Boolean = false,
    room: Dp = 0.dp,
    rest: (Int) -> ConversationPartRest? = { null }
) {
    val change = (detail as? ConversationDetail.Parts)?.parts?.takeIf { file != null }
        ?.changeIndex()
    OpenedIsHere(detail != null && detail != ConversationDetail.Loading)
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        when (detail) {
            ConversationDetail.Loading, null ->
                Box(Modifier.heightIn(min = room)) {
                    ActivityIndicator(Modifier.waitIn(), size = ActivityIndicatorSize.Small)
                }

            is ConversationDetail.Failed -> Text(
                text = detail.error,
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.red
            )

            is ConversationDetail.Parts -> {
                val ext = remember(path) { extension(path) }
                val parts = remember(detail.parts, report) { detail.parts.reporting(report) }
                parts.forEachIndexed { index, part ->
                    if (index == change) {
                        ConversationPartView(
                            part.copy(label = ""),
                            ext,
                            file = file,
                            onOpenPath = onOpenPath,
                            rest = rest(index)
                        )
                    } else if (change == null || part.label != "File") {
                        ConversationPartView(
                            part,
                            ext,
                            tail = command && (part.label == "Output" || part.label == "Error"),
                            rest = rest(index)
                        )
                    }
                }
                if (parts.isEmpty() && path.isEmpty()) {
                    Text(
                        text = stringResource(R.string.conversation_nothing_more),
                        style = LpmTheme.typography.footnote,
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }
        }
        if (path.isNotEmpty() && change == null) {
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
