package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.feature.terminal.R

/** An agent's video that came to nothing: why, over the last there was to see of it. */
@Composable
internal fun AgentVideoFailed(
    video: AgentVideo,
    media: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    VideoStillFrame(video.still, dim = 0.75f, media, modifier) {
        Column(
            Modifier.padding(horizontal = 20.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                painterResource(DesignR.drawable.ic_warning),
                contentDescription = null,
                tint = Color(0xFFFCA5A5),
                modifier = Modifier.padding(bottom = 4.dp).size(24.dp)
            )
            Text(
                text = stringResource(R.string.conversation_video_failed),
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = Color.White
            )
            Text(
                text = video.failedLabel,
                style = LpmTheme.typography.caption1.copy(textAlign = TextAlign.Center),
                color = Color.White.copy(alpha = 0.75f),
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
