package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.SwipeAction
import cx.lpm.mobile.core.designsystem.component.SwipeActionsBox
import cx.lpm.mobile.core.designsystem.component.listSeparator
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentReply
import cx.lpm.mobile.feature.projects.R

/**
 * A reply in Messages (iOS `MessageRow`): a dot and heavier title while unread, whose
 * it is, and its closing line. Swiping from the leading edge, or a long press, offers
 * Mark as Read or Mark as Unread where the Mac can mark it.
 */
@Composable
internal fun MessageRow(
    reply: AgentReply,
    now: Long,
    onOpen: () -> Unit,
    onMarkRead: (() -> Unit)?,
    onMarkUnread: (() -> Unit)?,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val type = LpmTheme.typography
    val mark = when {
        onMarkRead != null -> SwipeAction(
            stringResource(R.string.reply_mark_read),
            DesignR.drawable.ic_drafts,
            colors.blue,
            onMarkRead
        )

        onMarkUnread != null -> SwipeAction(
            stringResource(R.string.reply_mark_unread),
            DesignR.drawable.ic_mark_email_unread,
            colors.blue,
            onMarkUnread
        )

        else -> null
    }
    var menuOpen by remember { mutableStateOf(false) }
    val weight = if (reply.unread) FontWeight.SemiBold else FontWeight.Normal
    val unread = stringResource(R.string.replies_unread)
    SwipeActionsBox(modifier = modifier.listSeparator(), leading = listOfNotNull(mark)) {
        ListRow(
            onClick = onOpen,
            onLongClick = mark?.let { { menuOpen = true } },
            modifier = Modifier.semantics { if (reply.unread) stateDescription = unread },
            trailing = {
                Spacer(Modifier.width(8.dp))
                DisclosureChevron()
            }
        ) {
            Row(
                Modifier
                    .weight(1f)
                    .padding(vertical = 2.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    Modifier
                        .padding(top = 6.dp)
                        .size(9.dp)
                        .background(
                            if (reply.unread) colors.tint else Color.Transparent,
                            CircleShape
                        )
                )
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row {
                        Text(
                            text = reply.row.title,
                            style = type.body.copy(fontWeight = weight),
                            color = colors.label,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier
                                .weight(1f)
                                .alignByBaseline()
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = AgentReply.age(now - reply.at),
                            style = type.footnote,
                            color = colors.secondaryLabel,
                            modifier = Modifier.alignByBaseline()
                        )
                    }
                    Text(
                        text = stringResource(
                            R.string.replies_meta,
                            reply.project,
                            reply.row.provider
                        ),
                        style = type.footnote,
                        color = colors.secondaryLabel,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = reply.preview,
                        style = type.subheadline,
                        color = colors.secondaryLabel,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.padding(top = 2.dp)
                    )
                }
            }
        }
        if (mark != null) {
            Box {
                ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                    ContextMenuItem(
                        title = mark.label,
                        onClick = mark.onClick,
                        icon = painterResource(mark.icon)
                    )
                }
            }
        }
    }
}
