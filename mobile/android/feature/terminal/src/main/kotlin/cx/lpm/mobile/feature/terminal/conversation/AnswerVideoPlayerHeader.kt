package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/** The answer video player's bar: Close, the video's name, and what else to do with it. */
@Composable
internal fun AnswerVideoPlayerHeader(
    title: String,
    onClose: () -> Unit,
    onAsk: () -> Unit,
    onAgain: () -> Unit,
    onRemove: () -> Unit
) {
    var menuOpen by remember { mutableStateOf(false) }
    Box(
        Modifier
            .fillMaxWidth()
            .padding(start = 16.dp, end = 16.dp, top = 16.dp)
            .height(44.dp)
    ) {
        GlassCapsuleButton(
            text = stringResource(R.string.conversation_video_close),
            onClick = onClose,
            modifier = Modifier.align(Alignment.CenterStart)
        )
        Text(
            text = title,
            style = LpmTheme.typography.headline,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis,
            modifier = Modifier.align(Alignment.Center).padding(horizontal = 88.dp)
        )
        Box(Modifier.align(Alignment.CenterEnd)) {
            GlassIconButton(
                icon = painterResource(DesignR.drawable.ic_more_horiz),
                contentDescription = stringResource(R.string.conversation_video_options),
                onClick = { menuOpen = true }
            )
            ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
                ContextMenuItem(
                    title = stringResource(R.string.conversation_video_ask),
                    onClick = onAsk,
                    icon = painterResource(DesignR.drawable.ic_chat_bubble)
                )
                ContextMenuDivider()
                ContextMenuItem(
                    title = stringResource(R.string.conversation_video_again),
                    onClick = onAgain,
                    icon = painterResource(DesignR.drawable.ic_refresh)
                )
                ContextMenuItem(
                    title = stringResource(R.string.conversation_video_remove),
                    onClick = onRemove,
                    icon = painterResource(DesignR.drawable.ic_delete),
                    destructive = true
                )
            }
        }
    }
}
