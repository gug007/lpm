package cx.lpm.mobile.core.ui.media

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.model.ConversationMedia

/**
 * What lpm made for an answer, under its words: each video and sound, then the image alone at
 * its own shape or several in a grid, each named, as on the Mac. A tap opens the file,
 * which can be put in the message from there.
 */
@Composable
fun ConversationMediaMade(
    media: List<ConversationMedia>,
    actions: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    val images = media.filter { it.kind == ConversationMedia.Kind.Image }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(16.dp)) {
        media.filter { it.kind == ConversationMedia.Kind.Video }.forEach { video ->
            ConversationMediaVideo(video, actions)
        }
        media.filter { it.kind == ConversationMedia.Kind.Audio }.forEach { sound ->
            ConversationMediaSound(sound, actions)
        }
        when {
            images.size == 1 -> Single(images.first(), actions)
            images.size > 1 -> Grid(images, actions)
        }
    }
}

@Composable
private fun Single(image: ConversationMedia, actions: ConversationMediaActions) {
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        ConversationMediaPictureView(
            file = image.file,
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
private fun Grid(images: List<ConversationMedia>, actions: ConversationMediaActions) {
    val columns = minOf(images.size, 4)
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        images.chunked(columns).forEach { row ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                row.forEach { image ->
                    Column(
                        Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        ConversationMediaPictureView(
                            file = image.file,
                            actions = actions,
                            small = true,
                            opens = image,
                            modifier = Modifier
                                .fillMaxWidth()
                                .aspectRatio(1f)
                                .clip(RoundedCornerShape(12.dp))
                        )
                        MediaCaption(image.name, Modifier.clearAndSetSemantics {})
                    }
                }
                repeat(columns - row.size) { Spacer(Modifier.weight(1f)) }
            }
        }
    }
}
