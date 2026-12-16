package cx.lpm.mobile.feature.git.review

import android.content.ClipData
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.designsystem.theme.isLargeText
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.feature.git.R
import kotlinx.coroutines.launch

/**
 * Over the changes while there are comments on them (iOS `ReviewCommentsBar`): how many,
 * and the way to send them all to one of the project's agents as one message.
 */
@Composable
internal fun ReviewCommentsBar(
    bar: CommentsBar,
    onSend: (TerminalInfo) -> Unit,
    prompt: () -> String,
    onDiscard: () -> Unit,
    modifier: Modifier = Modifier
) {
    val large = isLargeText()
    Box(
        modifier
            .fillMaxWidth()
            .barBackground()
            .padding(start = 16.dp, end = 16.dp, top = 8.dp, bottom = 4.dp)
    ) {
        val panel = Modifier
            .fillMaxWidth()
            .background(LpmTheme.colors.secondarySystemGroupedBackground, RoundedCornerShape(12.dp))
            .padding(start = 12.dp, top = 4.dp, bottom = 4.dp)
        val ways = @Composable {
            Row(verticalAlignment = Alignment.CenterVertically) {
                bar.target?.let {
                    CapsuleButton(
                        text = stringResource(R.string.git_comments_send_to, bar.name(it)),
                        onClick = { onSend(it) },
                        modifier = Modifier.weight(1f, false).heightIn(min = 30.dp),
                        prominent = true,
                        textStyle = LpmTheme.typography.subheadline
                            .copy(fontWeight = FontWeight.SemiBold),
                        overflow = TextOverflow.Ellipsis
                    )
                }
                MoreWays(bar, onSend, prompt, onDiscard)
            }
        }
        if (large) {
            Column(panel, verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Count(bar)
                ways()
            }
        } else {
            Row(
                panel,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Count(bar, Modifier.weight(1f))
                ways()
            }
        }
    }
}

@Composable
private fun Count(bar: CommentsBar, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_chat_bubble_fill),
            contentDescription = null,
            tint = colors.orange,
            modifier = Modifier.size(15.dp)
        )
        Column(verticalArrangement = Arrangement.spacedBy(1.dp)) {
            Text(
                text = pluralStringResource(R.plurals.git_comments, bar.count, bar.count),
                style = LpmTheme.typography.subheadline.copy(
                    fontWeight = FontWeight.Medium,
                    fontFeatureSettings = "tnum"
                ),
                color = colors.label
            )
            if (bar.target == null) {
                Text(
                    text = pluralStringResource(R.plurals.git_comments_no_agent, bar.count),
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel
                )
            }
        }
    }
}

/** "…": the other agents, the message to paste somewhere else, and starting over. */
@Composable
private fun MoreWays(
    bar: CommentsBar,
    onSend: (TerminalInfo) -> Unit,
    prompt: () -> String,
    onDiscard: () -> Unit
) {
    var open by remember { mutableStateOf(false) }
    val clipboard = LocalClipboard.current
    val haptics = LocalHapticFeedback.current
    val scope = rememberCoroutineScope()
    Box(
        modifier = Modifier
            .size(width = 44.dp, height = 36.dp)
            .clickableNoIndication(onClick = { open = true }),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_more_horiz),
            contentDescription = stringResource(R.string.git_comments_more),
            tint = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.size(20.dp)
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            if (bar.agents.size > 1) {
                ContextMenuSectionHeader(stringResource(R.string.git_comments_send_section))
                bar.agents.forEach { agent ->
                    ContextMenuItem(
                        title = if (agent.emoji.isEmpty()) {
                            agent.label
                        } else {
                            "${agent.emoji} ${agent.label}"
                        },
                        onClick = { onSend(agent) }
                    )
                }
                ContextMenuDivider()
            }
            ContextMenuItem(
                title = stringResource(R.string.git_comments_copy),
                onClick = {
                    val clip = ClipEntry(ClipData.newPlainText(null, prompt()))
                    haptics.performHapticFeedback(HapticFeedbackType.Confirm)
                    scope.launch { clipboard.setClipEntry(clip) }
                },
                icon = painterResource(DesignR.drawable.ic_content_copy)
            )
            ContextMenuItem(
                title = stringResource(R.string.git_comments_discard),
                onClick = onDiscard,
                icon = painterResource(DesignR.drawable.ic_delete),
                destructive = true
            )
        }
    }
}
