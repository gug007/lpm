package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentVideo
import cx.lpm.mobile.core.model.AnswerVideo.Stage
import cx.lpm.mobile.core.ui.media.ConversationMediaVideo
import cx.lpm.mobile.feature.terminal.R

/**
 * One video the agent makes, asked for at [since]: the player it will be, the same size from
 * the start, with how far it is where Play will be. [several] when it's one of two or more.
 * The desktop's AgentVideoFigure.
 */
@Composable
internal fun AgentVideoFigure(
    id: String,
    since: Long,
    several: Boolean,
    actions: ConversationActions,
    modifier: Modifier = Modifier
) {
    val video = LocalVideos.current?.agent?.get(id) ?: return
    // The run it was asked to stop, or try again: a later one can be asked again.
    var askedOf by rememberSaveable(id) { mutableStateOf<Long?>(null) }
    val ask = { words: String -> if (actions.onSend(words)) askedOf = video.runAt }
    Column(modifier, verticalArrangement = Arrangement.spacedBy(4.dp)) {
        val media = video.media
        if (media != null) {
            ConversationMediaVideo(media, actions.media, title = video.title)
        } else {
            AgentVideoFrame(video, since, actions.media)
        }
        Row(
            Modifier.heightIn(min = 40.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = video.caption(several),
                style = LpmTheme.typography.caption1,
                color = LpmTheme.colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Action(video, several, asked = askedOf == video.runAt, ask)
        }
    }
}

/** Its agent makes it, so stopping it, or another go at it, is asked of the agent. */
@Composable
private fun Action(video: AgentVideo, several: Boolean, asked: Boolean, ask: (String) -> Unit) {
    when (video.stage) {
        Stage.Ready -> Unit

        Stage.Making -> Pill(
            stringResource(
                if (asked) {
                    R.string.conversation_video_stopping
                } else {
                    R.string.conversation_video_stop
                }
            ),
            asked
        ) { ask(video.stopAsk(several)) }

        Stage.Failed -> Pill(stringResource(R.string.conversation_try_again), asked) {
            ask(video.againAsk(several))
        }
    }
}

@Composable
private fun Pill(text: String, asked: Boolean, onClick: () -> Unit) {
    val haptics = LocalHapticFeedback.current
    Box(
        Modifier
            .alpha(if (asked) 0.6f else 1f)
            .clip(CircleShape)
            .background(LpmTheme.colors.label.copy(alpha = 0.1f))
            .clickable(enabled = !asked, role = Role.Button) {
                haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                onClick()
            }
            .heightIn(min = 32.dp)
            .padding(horizontal = 13.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
            maxLines = 1
        )
    }
}
