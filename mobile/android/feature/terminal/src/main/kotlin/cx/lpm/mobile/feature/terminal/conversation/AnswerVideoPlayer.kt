package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.derivedStateOf
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaPictureView
import cx.lpm.mobile.core.ui.media.LocalVideoPlaces
import cx.lpm.mobile.core.ui.media.VideoPlayback

/**
 * An answer's video in [screen], with what it says under it and its chapters to go to.
 * [onAsk] hears a question started about the moment it's at.
 */
@Composable
internal fun AnswerVideoPlayer(
    video: AnswerVideo,
    media: ConversationMediaActions,
    onAsk: (String) -> Unit,
    onAgain: () -> Unit,
    onRemake: (VideoQuality) -> Unit,
    onRemove: () -> Unit,
    onDismiss: () -> Unit,
    screen: @Composable (
        path: String,
        playback: VideoPlayback,
        modifier: Modifier,
        still: @Composable () -> Unit
    ) -> Unit
) {
    val sheet = rememberModalSheetState()
    val places = LocalVideoPlaces.current
    val playback = rememberSaveable(video.id, saver = VideoPlayback.Saver) {
        VideoPlayback(video.media?.path?.let { places?.place(it) } ?: 0.0)
    }
    val leave = { then: () -> Unit ->
        sheet.dismiss {
            onDismiss()
            then()
        }
    }
    ModalSheet(onDismissRequest = onDismiss, state = sheet, plain = true) {
        AnswerVideoPlayerHeader(
            video = video,
            onClose = { leave {} },
            onAsk = {
                val question = video.ask(playback.second)
                leave { onAsk(question) }
            },
            onAgain = { leave(onAgain) },
            onRemake = { leave { onRemake(it) } },
            onRemove = { leave(onRemove) }
        )
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            screen(
                video.media?.path.orEmpty(),
                playback,
                Modifier
                    .fillMaxWidth()
                    .aspectRatio(video.media?.aspect ?: (16f / 9f))
                    .clip(RoundedCornerShape(14.dp))
            ) {
                video.media?.posterFile?.let {
                    ConversationMediaPictureView(it, media, Modifier.fillMaxSize())
                }
            }
            if (video.lines.isNotEmpty()) Said(video, playback)
            if (video.chapters.size > 1) Chapters(video, playback)
        }
    }
}

@Composable
private fun Said(video: AnswerVideo, playback: VideoPlayback) {
    val line by remember(video) { derivedStateOf { video.line(playback.second) } }
    Box(Modifier.fillMaxWidth()) {
        // Room for the longest, so the chapters under it stay put.
        Text(
            text = video.longestLine,
            style = LpmTheme.typography.body,
            modifier = Modifier.alpha(0f).clearAndSetSemantics {}
        )
        Text(text = line.orEmpty(), style = LpmTheme.typography.body)
    }
}

@Composable
private fun Chapters(video: AnswerVideo, playback: VideoPlayback) {
    val colors = LpmTheme.colors
    val current by remember(video) {
        derivedStateOf { video.chapters.indexOfLast { it.at <= playback.second } }
    }
    Column(
        Modifier
            .clip(RoundedCornerShape(14.dp))
            .background(colors.label.copy(alpha = 0.06f))
    ) {
        video.chapters.forEachIndexed { i, chapter ->
            if (i > 0) {
                HorizontalDivider(Modifier.padding(start = 14.dp), 0.5.dp, colors.separator)
            }
            Row(
                Modifier
                    .fillMaxWidth()
                    .clickable(role = Role.Button) { playback.seek(chapter.at) }
                    .semantics { selected = i == current }
                    .heightIn(min = 44.dp)
                    .padding(horizontal = 14.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = chapter.text,
                    style = LpmTheme.typography.subheadline.copy(
                        fontWeight = if (i == current) FontWeight.SemiBold else FontWeight.Normal
                    ),
                    modifier = Modifier.weight(1f)
                )
                Text(
                    text = AnswerVideo.clock(chapter.at),
                    style = LpmTheme.typography.subheadline.copy(fontFeatureSettings = "tnum"),
                    color = colors.secondaryLabel
                )
            }
        }
    }
}
