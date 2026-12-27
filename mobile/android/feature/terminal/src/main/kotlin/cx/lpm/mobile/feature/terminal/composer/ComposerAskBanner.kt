package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.input.key.KeyEventType
import androidx.compose.ui.input.key.key
import androidx.compose.ui.input.key.onPreviewKeyEvent
import androidx.compose.ui.input.key.type
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.ui.answerName
import cx.lpm.mobile.feature.terminal.R

internal val BannerShape = RoundedCornerShape(10.dp)

/**
 * Over the message box while it writes the answer to the agent's question (the desktop's
 * ComposerAskBanner): which question, a plan's other way to send it (with a yes), and a way
 * out that keeps what's written.
 */
@Composable
internal fun ComposerAskBanner(
    target: AskAnswerTarget,
    canSend: Boolean,
    onApprove: () -> Unit,
    onCancel: () -> Unit,
    modifier: Modifier = Modifier
) {
    ComposerAskLine(
        what = target.option.answerName(),
        about = target.about,
        close = stringResource(R.string.composer_ask_put_away),
        onClose = onCancel,
        modifier = modifier,
        buttons = if (target.plan) {
            {
                ComposerAskLineButton(
                    stringResource(R.string.composer_ask_approve),
                    enabled = canSend,
                    onClick = onApprove
                )
            }
        } else {
            null
        }
    )
}

/** A button on a banner over the message box: dimmed while pressed or off. */
@Composable
internal fun BannerButton(
    enabled: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    content: @Composable () -> Unit
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    Box(
        modifier = modifier
            .clickableTarget(remember { TouchTarget() }, interaction, enabled, Role.Button, onClick)
            .alpha(
                when {
                    !enabled -> 0.45f
                    pressed -> 0.6f
                    else -> 1f
                }
            ),
        contentAlignment = Alignment.Center
    ) {
        content()
    }
}

/** While the field writes an answer to the agent's question, a keyboard's Esc puts it away. */
internal fun Modifier.escapePutsAnswerAway(answering: Boolean, onEscape: () -> Unit): Modifier =
    onPreviewKeyEvent { event ->
        if (!answering || event.key != Key.Escape) return@onPreviewKeyEvent false
        if (event.type == KeyEventType.KeyUp) onEscape()
        true
    }
