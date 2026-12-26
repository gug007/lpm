package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.feature.terminal.R

/** Over a prompt that asks for a video, in place of the command that does. */
@Composable
internal fun VideoRequestLabel(quality: VideoQuality?, modifier: Modifier = Modifier) {
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_videocam),
            contentDescription = null,
            tint = agentPausedTint,
            modifier = Modifier.size(15.dp)
        )
        Text(
            text = if (quality == null || quality == VideoQuality.NORMAL) {
                stringResource(R.string.conversation_video_request)
            } else {
                stringResource(R.string.conversation_video_request_quality, quality.label)
            },
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium),
            color = agentPausedTint
        )
    }
}
