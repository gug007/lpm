package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.background
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

private val BannerShape = RoundedCornerShape(10.dp)
private val ButtonShape = RoundedCornerShape(6.dp)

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
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val what = stringResource(
        when {
            target.plan -> R.string.composer_ask_what_to_change
            target.ticks -> R.string.composer_ask_own_choice
            else -> R.string.composer_ask_your_answer
        }
    )
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.orange.copy(alpha = 0.1f), BannerShape)
            .padding(start = 10.dp, end = 4.dp, top = 2.dp, bottom = 2.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_edit),
                contentDescription = null,
                tint = colors.orange,
                modifier = Modifier.size(15.dp)
            )
            Text(
                text = buildAnnotatedString {
                    withStyle(SpanStyle(color = colors.orange, fontWeight = FontWeight.Medium)) {
                        append(what)
                    }
                    if (target.about.isNotEmpty()) append(" · ${target.about}")
                },
                modifier = Modifier.weight(1f),
                style = typography.footnote,
                color = colors.secondaryLabel,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            val putAway = stringResource(R.string.composer_ask_put_away)
            BannerButton(
                enabled = true,
                onClick = onCancel,
                modifier = Modifier.semantics { contentDescription = putAway }
            ) {
                Box(Modifier.size(28.dp), contentAlignment = Alignment.Center) {
                    Icon(
                        painter = painterResource(DesignR.drawable.ic_close),
                        contentDescription = null,
                        tint = colors.secondaryLabel,
                        modifier = Modifier.size(15.dp)
                    )
                }
            }
        }
        if (target.plan) {
            BannerButton(
                enabled = canSend,
                onClick = onApprove,
                modifier = Modifier.padding(start = 22.dp, bottom = 4.dp)
            ) {
                Box(
                    Modifier
                        .background(colors.label.copy(alpha = 0.08f), ButtonShape)
                        .heightIn(min = 28.dp)
                        .padding(horizontal = 10.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        stringResource(R.string.composer_ask_approve),
                        color = colors.label,
                        style = typography.footnote.copy(fontWeight = FontWeight.Medium)
                    )
                }
            }
        }
    }
}

@Composable
private fun BannerButton(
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

/** What the message box says while it writes an answer to [target]'s box, [agent] asking. */
@Composable
internal fun askAnswerPlaceholder(target: AskAnswerTarget, agent: String): String = when {
    target.plan -> stringResource(R.string.composer_ask_tell_what_to_change, agent)
    target.ticks -> stringResource(R.string.composer_ask_add_own_choice)
    else -> stringResource(R.string.composer_ask_type_own_answer)
}

/** While the field writes an answer to the agent's question, a keyboard's Esc puts it away. */
internal fun Modifier.escapePutsAnswerAway(answering: Boolean, onEscape: () -> Unit): Modifier =
    onPreviewKeyEvent { event ->
        if (!answering || event.key != Key.Escape) return@onPreviewKeyEvent false
        if (event.type == KeyEventType.KeyUp) onEscape()
        true
    }
