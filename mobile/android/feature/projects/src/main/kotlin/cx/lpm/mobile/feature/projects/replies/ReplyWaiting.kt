package cx.lpm.mobile.feature.projects.replies

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.projects.R

/** Where a reply will show, while its agent is still at work or asks something. */
@Composable
internal fun ReplyWaiting(reply: AgentReply, onOpenTab: () -> Unit, modifier: Modifier = Modifier) {
    val agent = providerMeta(reply.row.provider).short
    val asks = reply.row.state == AgentState.NeedsYou
    val title = if (asks) R.string.reply_waiting_asks else R.string.reply_waiting_works
    val hint = if (asks) R.string.reply_waiting_asks_hint else R.string.reply_waiting_works_hint
    EmptyState(
        title = stringResource(title, agent),
        icon = painterResource(
            if (asks) DesignR.drawable.ic_contact_support else DesignR.drawable.ic_more_horiz
        ),
        modifier = modifier,
        description = {
            Text(
                text = stringResource(hint),
                style = LpmTheme.typography.body,
                color = LpmTheme.colors.secondaryLabel,
                textAlign = TextAlign.Center
            )
        },
        actions = {
            CapsuleButton(
                text = stringResource(R.string.reply_waiting_open),
                onClick = onOpenTab,
                textStyle = LpmTheme.typography.body
            )
        }
    )
}
