package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.projects.R

/** Where the strip's cards and its See All lead. */
@Immutable
class RepliesStripActions(val open: (AgentReply) -> Unit = {}, val seeAll: () -> Unit = {})

/**
 * Above the projects (iOS `RepliesStrip`): the replies not read yet, a card each and
 * newest first, to read without opening a project. Gone once everything's read;
 * Messages keeps them all.
 */
@Composable
fun RepliesStrip(
    replies: List<AgentReply>,
    actions: RepliesStripActions,
    modifier: Modifier = Modifier
) {
    val now = tickingNow()
    Column(modifier.fillMaxWidth()) {
        Row(
            Modifier
                .fillMaxWidth()
                .padding(
                    start = ListDefaults.Margin + ListDefaults.RowPadding,
                    end = ListDefaults.Margin + ListDefaults.RowPadding,
                    top = 2.dp,
                    bottom = 8.8.dp
                )
        ) {
            Text(
                text = stringResource(R.string.replies_title),
                style = LpmTheme.typography.title3.copy(fontWeight = FontWeight.Bold),
                color = LpmTheme.colors.label,
                modifier = Modifier
                    .weight(1f)
                    .alignByBaseline()
            )
            SeeAllButton(onClick = actions.seeAll, modifier = Modifier.alignByBaseline())
        }
        LazyRow(
            contentPadding = PaddingValues(horizontal = ListDefaults.Margin, vertical = 2.dp),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            items(replies, key = { it.id }) { reply ->
                ReplyCard(reply = reply, now = now, onClick = { actions.open(reply) })
            }
        }
        Spacer(Modifier.height(25.6.dp))
    }
}

/** "See All ›" in the app's tint, dimming while pressed. */
@Composable
private fun SeeAllButton(onClick: () -> Unit, modifier: Modifier = Modifier) {
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val tint = LpmTheme.colors.tint
    Row(
        modifier
            .clickableTarget(
                target,
                interaction,
                enabled = true,
                role = Role.Button,
                onClick = onClick
            )
            .alpha(if (pressed) 0.3f else 1f),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = stringResource(R.string.replies_see_all),
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = tint
        )
        Icon(
            painter = painterResource(DesignR.drawable.ic_chevron_right),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(15.dp)
        )
    }
}
