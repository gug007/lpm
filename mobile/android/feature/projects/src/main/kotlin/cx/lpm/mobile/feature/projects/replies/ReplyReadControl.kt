package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/**
 * Under a reply (iOS `ReplyReadControl`): Mark as Read while it's new, then that it's
 * read with Mark as Unread. Either one is the agent's seen state, which the project and
 * the Mac show too. Nothing shows where the Mac can't mark it.
 */
@Composable
internal fun ReplyReadControl(
    state: ReplyUiState,
    onMarkRead: () -> Unit,
    onMarkUnread: () -> Unit,
    modifier: Modifier = Modifier
) {
    val project = state.reply?.project ?: return
    when {
        state.canMarkRead -> MarkReadButton(project, state.macNoun, onMarkRead, modifier)
        state.canMarkUnread -> ReadCard(project, state.macNoun, onMarkUnread, modifier)
    }
}

@Composable
private fun MarkReadButton(
    project: String,
    macNoun: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Row(
        modifier
            .fillMaxWidth()
            .clip(Shape)
            .clickable(
                interactionSource = interaction,
                indication = null,
                role = Role.Button,
                onClick = onClick
            )
            .background(LpmTheme.colors.tint)
            .alpha(if (pressed) 0.7f else 1f)
            .heightIn(min = 48.dp)
            .padding(horizontal = 14.dp, vertical = 13.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_check_circle),
            contentDescription = null,
            tint = Color.White,
            modifier = Modifier.size(26.dp)
        )
        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = stringResource(R.string.reply_mark_read),
                style = LpmTheme.typography.headline,
                color = Color.White
            )
            Text(
                text = stringResource(R.string.reply_mark_read_detail, project, macNoun),
                style = LpmTheme.typography.footnote,
                color = Color.White
            )
        }
    }
}

@Composable
private fun ReadCard(
    project: String,
    macNoun: String,
    onMarkUnread: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    Row(
        modifier
            .fillMaxWidth()
            .background(colors.secondarySystemGroupedBackground, Shape)
            .padding(start = 16.dp, end = 10.dp, top = 6.dp, bottom = 6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_check_circle),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(22.dp)
        )
        Spacer(Modifier.width(10.dp))
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = stringResource(R.string.reply_read),
                style = LpmTheme.typography.body,
                color = colors.label
            )
            Text(
                text = stringResource(R.string.reply_read_detail, project, macNoun),
                style = LpmTheme.typography.caption1,
                color = colors.secondaryLabel
            )
        }
        Spacer(Modifier.width(4.dp))
        MarkUnreadButton(onMarkUnread)
    }
}

@Composable
private fun MarkUnreadButton(onClick: () -> Unit) {
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Text(
        text = stringResource(R.string.reply_mark_unread),
        style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
        color = LpmTheme.colors.tint,
        modifier = Modifier
            .clickableTarget(
                target,
                interaction,
                enabled = true,
                role = Role.Button,
                onClick = onClick
            )
            .alpha(if (pressed) 0.3f else 1f)
            .heightIn(min = 44.dp)
            .padding(horizontal = 6.dp, vertical = 12.dp)
    )
}

private val Shape = RoundedCornerShape(14.dp)
