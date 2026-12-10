package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.feature.projects.R

/** "Open Tab in <project>", which marks the reply read too while it isn't. */
@Composable
internal fun ReplyOpenTabRow(
    reply: AgentReply,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    ListRow(
        onClick = onClick,
        verticalPadding = 8.dp,
        modifier = modifier
            .clip(RoundedCornerShape(14.dp))
            .background(colors.secondarySystemGroupedBackground),
        trailing = {
            Spacer(Modifier.width(10.dp))
            DisclosureChevron()
        }
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = stringResource(R.string.reply_open_tab, reply.project),
                style = LpmTheme.typography.body.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            if (reply.unread) {
                Text(
                    text = stringResource(R.string.reply_open_tab_detail),
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel
                )
            }
        }
    }
}
