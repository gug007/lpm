package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.onLongClick
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideo
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaPictureView
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.terminal.R

private const val LEFT_TICK_MS = 15_000L

/**
 * The video of the answer in entry [item], under it: which step it's on with Stop, its
 * still with Watch, or why it stopped with another go. Each is the same height, so what's
 * being read doesn't move as one turns into the next.
 */
@Composable
internal fun AnswerVideoStrip(
    item: String,
    media: ConversationMediaActions,
    modifier: Modifier = Modifier
) {
    val videos = LocalVideos.current ?: return
    val video = videos.made?.get(item) ?: return
    val colors = LpmTheme.colors
    var menuOpen by remember { mutableStateOf(false) }
    val settled = video.stage != AnswerVideo.Stage.Making
    Box(modifier) {
        Row(
            Modifier
                .widthIn(max = 460.dp)
                .fillMaxWidth()
                .heightIn(min = 66.dp)
                .clip(RoundedCornerShape(16.dp))
                .background(colors.label.copy(alpha = 0.05f))
                .then(if (settled) Modifier.holdFor { menuOpen = true } else Modifier)
                .padding(10.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Mark(video, media)
            Column(
                Modifier.weight(1f).semantics(mergeDescendants = true) {},
                verticalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Text(
                    text = title(video),
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (!settled) AnswerVideoSteps(video)
                Text(
                    text = when (video.stage) {
                        AnswerVideo.Stage.Making -> doing(video)
                        AnswerVideo.Stage.Ready -> video.lengthLabel
                        AnswerVideo.Stage.Failed -> video.failedLabel
                    },
                    style = LpmTheme.typography.caption1,
                    color = colors.secondaryLabel,
                    maxLines = if (video.stage == AnswerVideo.Stage.Failed) 2 else 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            when (video.stage) {
                AnswerVideo.Stage.Making ->
                    AnswerVideoPill(stringResource(R.string.conversation_video_stop)) {
                        videos.remove(video)
                    }

                AnswerVideo.Stage.Ready ->
                    AnswerVideoPill(
                        stringResource(R.string.conversation_video_watch),
                        filled = true
                    ) { videos.watch(video) }

                AnswerVideo.Stage.Failed ->
                    AnswerVideoPill(stringResource(R.string.conversation_try_again)) {
                        videos.start(video.item, video.depth, video.quality)
                    }
            }
        }
        ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            AnswerVideoMakeItems(
                video,
                onAgain = { videos.start(video.item, video.depth, video.quality) },
                onRemake = { videos.remake(video, it) }
            )
            ContextMenuItem(
                title = stringResource(R.string.conversation_video_remove),
                onClick = { videos.remove(video) },
                icon = painterResource(DesignR.drawable.ic_delete),
                destructive = true
            )
        }
    }
}

private fun Modifier.holdFor(onHold: () -> Unit) = this
    .pointerInput(Unit) { detectTapGestures(onLongPress = { onHold() }) }
    .semantics {
        onLongClick {
            onHold()
            true
        }
    }

/** What it's doing, its time left counting down between two frames. */
@Composable
private fun doing(video: AnswerVideo): String {
    val now = tickingNow(enabled = video.now?.endsAt != null, periodMs = LEFT_TICK_MS)
    return video.progressLabel(now)
}

@Composable
private fun title(video: AnswerVideo): String = when (video.stage) {
    AnswerVideo.Stage.Making -> stringResource(R.string.conversation_video_making)
    AnswerVideo.Stage.Ready -> video.name
    AnswerVideo.Stage.Failed -> stringResource(R.string.conversation_video_failed)
}

/** The strip's picture: what stage it's at, or the video's still. */
@Composable
private fun Mark(video: AnswerVideo, media: ConversationMediaActions) {
    val red = LpmTheme.colors.red
    val (back, icon, tint) = when (video.stage) {
        AnswerVideo.Stage.Making -> Triple(
            agentPausedTint.copy(alpha = 0.14f),
            DesignR.drawable.ic_videocam,
            agentPausedTint
        )

        AnswerVideo.Stage.Failed ->
            Triple(red.copy(alpha = 0.12f), DesignR.drawable.ic_warning, red)

        AnswerVideo.Stage.Ready ->
            Triple(Color(0xFFEBE5D9), DesignR.drawable.ic_play_arrow_fill, Color.White)
    }
    val ready = video.stage == AnswerVideo.Stage.Ready
    Box(
        Modifier
            .size(width = 80.dp, height = 45.dp)
            .clip(RoundedCornerShape(8.dp))
            .background(back)
            .clearAndSetSemantics {},
        contentAlignment = Alignment.Center
    ) {
        video.media?.poster?.takeIf { ready }?.let {
            ConversationMediaPictureView(it, media, Modifier.fillMaxSize(), small = true)
        }
        Box(
            Modifier
                .size(26.dp)
                .background(
                    if (ready) Color(0xFF141414).copy(alpha = 0.82f) else Color.Transparent,
                    CircleShape
                ),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = tint,
                modifier = Modifier
                    .size(if (ready) 15.dp else 20.dp)
                    .offset(x = if (ready) 0.5.dp else 0.dp)
            )
        }
    }
}
