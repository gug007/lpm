package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

private val DuplicateCopies = 2..10

/**
 * Send, with a long-press menu: hold the prompt until the agent at work is done
 * ([onQueue]), send it with the chat left where it's being read ([onStay]), save it as a draft, or run it in several
 * duplicates of the project at once (this terminal being the first copy). A prompt
 * that asks for an [answer] other than text goes out on that answer's mark in the
 * answer accent. With [videoSubjects], video is on and nothing is typed: Send asks
 * for a recap, and the menu lists what else a video can be about.
 */
@OptIn(ExperimentalFoundationApi::class)
@Composable
internal fun ComposerSendButton(
    canSend: Boolean,
    menuUseful: Boolean,
    onSend: () -> Unit,
    onSaveDraft: () -> Unit,
    onRunInDuplicates: ((copies: Int) -> Unit)?,
    modifier: Modifier = Modifier,
    onTerminal: Boolean = true,
    answer: AnswerKind? = null,
    videoSubjects: VideoSubjects? = null,
    onVideo: (VideoSubject) -> Unit = {},
    onQueue: (() -> Unit)? = null,
    onStay: (() -> Unit)? = null
) {
    var open by remember { mutableStateOf(false) }
    val colors = LpmTheme.colors
    // The label's color on a terminal or conversation; the tint on a reply box, as iOS
    // draws each.
    val (ground, glyph) = when {
        onTerminal && canSend ->
            (if (answer != null) answerAccent else colors.label) to colors.systemBackground

        onTerminal -> colors.label.copy(alpha = 0.12f) to colors.label.copy(alpha = 0.35f)

        canSend -> colors.tint to Color.White

        else ->
            colors.tertiarySystemFill to
                colors.secondaryLabel.copy(alpha = colors.secondaryLabel.alpha * 0.55f)
    }
    Box(modifier) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .combinedClickable(
                    enabled = canSend || menuUseful,
                    role = Role.Button,
                    onLongClick = { open = true },
                    onClick = onSend
                ),
            contentAlignment = Alignment.Center
        ) {
            Box(
                modifier = Modifier
                    .size(32.dp)
                    .clip(CircleShape)
                    .background(ground),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    painterResource(answer?.sendIcon ?: DesignR.drawable.ic_arrow_upward),
                    contentDescription = stringResource(
                        when {
                            videoSubjects != null -> R.string.video_recap_send
                            else -> answer?.sendLabel ?: R.string.composer_send
                        }
                    ),
                    tint = glyph,
                    modifier = Modifier.size(if (answer == AnswerKind.Video) 23.dp else 22.dp)
                )
            }
        }
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            if (videoSubjects != null) {
                ContextMenuSectionHeader(stringResource(R.string.video_subjects))
                videoSubjects.list.forEach { subject ->
                    ContextMenuItem(
                        title = stringResource(subject.label),
                        subtitle =
                            subject.about?.let { stringResource(it) } ?: pluralStringResource(
                                R.plurals.video_subject_changes_about,
                                videoSubjects.changed,
                                videoSubjects.changed
                            ),
                        icon = painterResource(subject.icon),
                        onClick = { onVideo(subject) }
                    )
                }
            } else {
                if (onStay != null) {
                    ContextMenuItem(
                        title = stringResource(R.string.composer_send_without_scrolling),
                        icon = painterResource(DesignR.drawable.ic_menu_book),
                        onClick = onStay,
                        enabled = canSend
                    )
                }
                if (onQueue != null) {
                    ContextMenuItem(
                        title = stringResource(R.string.composer_send_when_done),
                        icon = painterResource(DesignR.drawable.ic_playlist_add),
                        onClick = onQueue,
                        enabled = canSend
                    )
                }
                ContextMenuItem(
                    title = stringResource(R.string.composer_save_draft),
                    icon = painterResource(DesignR.drawable.ic_move_to_inbox),
                    onClick = onSaveDraft
                )
                if (onRunInDuplicates != null) {
                    ContextMenuSubmenu(
                        title = stringResource(R.string.composer_run_in_duplicates),
                        icon = painterResource(DesignR.drawable.ic_library_add)
                    ) {
                        DuplicateCopies.forEach { copies ->
                            ContextMenuItem(
                                title = pluralStringResource(
                                    R.plurals.composer_copies,
                                    copies - 1,
                                    copies - 1
                                ),
                                onClick = { onRunInDuplicates(copies) },
                                enabled = menuUseful
                            )
                        }
                    }
                }
            }
        }
    }
}
