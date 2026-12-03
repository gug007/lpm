package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.feature.terminal.R

/**
 * What lpm made for an answer, under its words: each video, then the image alone at
 * its own shape or several in a grid, as on the Mac. A tap opens the file.
 */
@Composable
internal fun ConversationMediaMade(
    media: List<ConversationMedia>,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val images = media.filter { it.kind == ConversationMedia.Kind.Image }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        media.filter { it.kind == ConversationMedia.Kind.Video }.forEach { video ->
            ConversationMediaVideo(video, actions)
        }
        when {
            images.size == 1 -> Single(images.first(), actions)
            images.size > 1 -> Grid(images, actions)
        }
    }
}

@Composable
private fun Single(image: ConversationMedia, actions: ConversationActions) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        ConversationMediaPictureView(
            path = image.path,
            actions = actions,
            opens = image,
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(image.aspect ?: (3f / 2f))
                .clip(RoundedCornerShape(14.dp))
        )
        MediaCaption(image.name)
    }
}

@Composable
private fun Grid(images: List<ConversationMedia>, actions: ConversationActions) {
    val columns = minOf(images.size, 4)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
            images.chunked(columns).forEach { row ->
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    row.forEach { image ->
                        ConversationMediaPictureView(
                            path = image.path,
                            actions = actions,
                            small = true,
                            opens = image,
                            modifier = Modifier
                                .weight(1f)
                                .aspectRatio(1f)
                                .clip(RoundedCornerShape(12.dp))
                        )
                    }
                    repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
                }
            }
        }
        MediaCaption(
            pluralStringResource(R.plurals.conversation_media_images, images.size, images.size)
        )
    }
}

@Composable
internal fun MediaCaption(text: String) {
    Text(
        text = text,
        style = LpmTheme.typography.caption1,
        color = LpmTheme.colors.secondaryLabel,
        maxLines = 1,
        overflow = TextOverflow.MiddleEllipsis
    )
}
