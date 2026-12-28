package cx.lpm.mobile.core.ui.media

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.ui.R

/**
 * A video an answer made: the still explaincast kept, a Play button and its length, or how
 * much is left of one that was left partway. A tap plays it full screen. Its file's name
 * goes under it, but for one with a [title], which whoever draws it says.
 */
@Composable
fun ConversationMediaVideo(
    media: ConversationMedia,
    actions: ConversationMediaActions,
    modifier: Modifier = Modifier,
    title: String? = null
) {
    val label = stringResource(R.string.ui_media_play, title ?: media.name)
    val length = media.duration?.takeIf { it.isFinite() && it > 0 } ?: 0.0
    val place = videoPlace(media.path).takeIf { it > 0 && length > it }
    val left = place?.let {
        stringResource(R.string.ui_media_left, AnswerVideo.clock(length - it))
    }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Box(
            Modifier
                .fillMaxWidth()
                .aspectRatio(16f / 9f)
                .clip(RoundedCornerShape(14.dp))
                .background(Color.Black)
                .clickableNoIndication({ actions.onOpenPath(media.path) })
                .clearAndSetSemantics {
                    contentDescription = label
                    left?.let { stateDescription = it }
                },
            contentAlignment = Alignment.Center
        ) {
            media.posterFile?.let { poster ->
                ConversationMediaPictureView(poster, actions, Modifier.fillMaxSize(), small = true)
            }
            Box(
                Modifier
                    .size(54.dp)
                    .background(Color(0xFF141414).copy(alpha = 0.82f), CircleShape),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_play_arrow_fill),
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(26.dp).offset(x = 1.dp)
                )
            }
            if (length > 0) {
                Text(
                    text = left ?: AnswerVideo.clock(length),
                    color = Color.White,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium,
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(10.dp)
                        .background(Color.Black.copy(alpha = 0.55f), RoundedCornerShape(6.dp))
                        .padding(horizontal = 7.dp, vertical = 2.dp)
                )
            }
            place?.let {
                Box(
                    Modifier
                        .align(Alignment.BottomStart)
                        .fillMaxWidth()
                        .height(3.dp)
                        .background(Color.White.copy(alpha = 0.3f))
                ) {
                    Box(
                        Modifier
                            .fillMaxHeight()
                            .fillMaxWidth((it / length).toFloat())
                            .background(Color(0xFFA78BFA))
                    )
                }
            }
        }
        if (title == null) MediaCaption(media.name)
    }
}
