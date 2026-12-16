package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.TouchTarget
import cx.lpm.mobile.core.designsystem.component.clickableTarget
import cx.lpm.mobile.core.designsystem.component.glass
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/**
 * Back to the end of a list the reader scrolled up from, with how many entries came in
 * since they left it and the [newest] of them in a few words, or what became of a prompt
 * [sent] from up there.
 */
@Composable
internal fun JumpToEndButton(
    count: Int,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    newest: String? = null,
    sent: SentNote? = null
) {
    val colors = LpmTheme.colors
    val target = remember { TouchTarget() }
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    val label = stringResource(R.string.conversation_jump)
    val new = if (count > 0) {
        pluralStringResource(R.plurals.conversation_new_count, count, count)
    } else {
        ""
    }
    val note = newest?.takeIf { it.isNotEmpty() }
    val sentWords = sent?.let {
        stringResource(
            if (it ==
                SentNote.Sent
            ) {
                R.string.conversation_sent
            } else {
                R.string.conversation_not_reached
            }
        )
    }
    Row(
        modifier = modifier
            .padding(4.dp)
            .clickableTarget(
                target,
                interaction,
                enabled = true,
                role = Role.Button,
                onClick = onClick
            )
            .clearAndSetSemantics {
                contentDescription = label
                stateDescription =
                    sentWords ?: listOfNotNull(new.ifEmpty { null }, note).joinToString(": ")
            }
            .glass(CircleShape, colors, pressed = pressed)
            .border(1.dp, colors.label.copy(alpha = 0.08f), CircleShape)
            .defaultMinSize(minWidth = 36.dp, minHeight = 36.dp)
            .padding(horizontal = if (count > 0 || sent != null) 13.dp else 0.dp),
        horizontalArrangement = Arrangement.spacedBy(5.dp, Alignment.CenterHorizontally),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_arrow_downward),
            contentDescription = null,
            tint = colors.label,
            modifier = Modifier.size(16.dp)
        )
        if (sentWords != null) {
            val failed = sent == SentNote.Failed
            Icon(
                painter = painterResource(
                    if (failed) DesignR.drawable.ic_error else DesignR.drawable.ic_check
                ),
                contentDescription = null,
                tint = if (failed) colors.red else colors.green,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = sentWords,
                style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = if (failed) colors.red else colors.label,
                maxLines = 1
            )
        } else if (new.isNotEmpty()) {
            Text(
                text = buildAnnotatedString {
                    append(new)
                    if (note != null) {
                        withStyle(
                            SpanStyle(
                                fontWeight = FontWeight.Normal,
                                color = colors.secondaryLabel
                            )
                        ) { append(" · $note") }
                    }
                },
                style = LpmTheme.typography.footnote.copy(
                    fontWeight = FontWeight.SemiBold,
                    fontFeatureSettings = "tnum"
                ),
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
