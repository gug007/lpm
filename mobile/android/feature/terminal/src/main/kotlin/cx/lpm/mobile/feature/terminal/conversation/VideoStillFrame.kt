package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.MediaFile
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaPictureView

/**
 * A video with nothing to play, the size of the player: its newest picture, dimmed by [dim]
 * under [content].
 */
@Composable
internal fun VideoStillFrame(
    still: String?,
    dim: Float,
    media: ConversationMediaActions,
    modifier: Modifier = Modifier,
    content: @Composable BoxScope.() -> Unit
) {
    Box(
        modifier
            .fillMaxWidth()
            .aspectRatio(16f / 9f)
            .clip(RoundedCornerShape(14.dp))
            .background(Color(0xFF161616))
            .semantics(mergeDescendants = true) {},
        contentAlignment = Alignment.Center
    ) {
        still?.let {
            ConversationMediaPictureView(MediaFile(it), media, Modifier.fillMaxSize(), small = true)
            Box(Modifier.fillMaxSize().background(Color.Black.copy(alpha = dim)))
        }
        content()
    }
}
