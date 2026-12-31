package cx.lpm.mobile.core.ui.media

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.ui.R

/**
 * A sound an answer made: its name and length. A tap plays it, as a video's does. One
 * that's gone from the Mac says so instead.
 */
@Composable
fun ConversationMediaSound(
    media: ConversationMedia,
    actions: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    val length = media.duration?.takeIf { it.isFinite() && it > 0 }?.let(AnswerVideo::clock)
    val note = if (media.gone) stringResource(R.string.ui_media_gone) else length
    val label = if (media.gone) media.name else stringResource(R.string.ui_media_play, media.name)
    Row(
        modifier
            .fillMaxWidth()
            .heightIn(min = 52.dp)
            .clip(RoundedCornerShape(14.dp))
            .background(LpmTheme.colors.label.copy(alpha = 0.05f))
            .then(
                if (media.gone) {
                    Modifier.alpha(0.6f)
                } else {
                    Modifier.clickableNoIndication({ actions.onOpenPath(media.path) })
                }
            )
            .clearAndSetSemantics {
                contentDescription = label
                note?.let { stateDescription = it }
            }
            .padding(start = 10.dp, end = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier.size(32.dp).background(LpmTheme.colors.label, CircleShape),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_play_arrow_fill),
                contentDescription = null,
                tint = LpmTheme.colors.systemBackground,
                modifier = Modifier.size(18.dp)
            )
        }
        Text(
            text = media.name,
            style = LpmTheme.typography.subheadline,
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.MiddleEllipsis,
            modifier = Modifier.weight(1f)
        )
        note?.let {
            Text(it, style = LpmTheme.typography.footnote, color = LpmTheme.colors.secondaryLabel)
        }
    }
}
