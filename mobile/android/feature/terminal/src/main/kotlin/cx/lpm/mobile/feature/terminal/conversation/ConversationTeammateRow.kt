package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTeammateMessage
import cx.lpm.mobile.core.model.ConversationTeammateMessage.State
import cx.lpm.mobile.feature.terminal.R

/**
 * One message among those delivered together: its sender, how its turn went and its
 * first words. It opens to the whole of it.
 */
@Composable
internal fun ConversationTeammateRow(
    message: ConversationTeammateMessage,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val tint = checkNotNull(ActionTint.of(message.tint))
    val text = message.text
    val failed = message.state == State.Failed
    var expanded by rememberSaveable { mutableStateOf(false) }
    val wentIdle = stringResource(R.string.conversation_teammate_went_idle)
    val gist = remember(message) { message.gist }
        .ifEmpty { if (message.state == State.Idle) wentIdle else "" }
    val stateWord = when (message.state) {
        State.Finished -> stringResource(R.string.conversation_teammate_finished)
        State.Failed -> stringResource(R.string.conversation_teammate_stopped)
        State.Idle, State.Message -> null
    }
    val said = listOfNotNull(message.name, stateWord, gist).joinToString(", ")
    StepBox(nested = false, failed = failed, modifier) {
        StepLine(
            expanded = expanded,
            spoken = said,
            onClick = { expanded = !expanded },
            onLongClick = null,
            enabled = text.isNotEmpty(),
            mark = {
                Box(
                    Modifier
                        .size(7.dp)
                        .background(tint.accent(colors.isDark), CircleShape)
                )
            }
        ) {
            Text(
                text = message.name,
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                color = tint.text(colors.isDark),
                maxLines = 1,
                softWrap = false
            )
            if (message.state == State.Finished) ConversationMark(MarkTone.Done)
            if (failed) ConversationMark(MarkTone.Failed)
            Text(
                text = gist,
                modifier = Modifier.weight(1f),
                style = LpmTheme.typography.subheadline,
                color = if (failed) colors.red else colors.secondaryLabel,
                maxLines = stepLineLimit(),
                overflow = TextOverflow.Ellipsis
            )
        }
        if (expanded) {
            if (failed) {
                SelectionContainer {
                    Text(text = text, style = LpmTheme.typography.subheadline, color = colors.red)
                }
            } else {
                MarkdownText(text)
            }
            val copy = rememberCopy()
            Box(Modifier.heightIn(min = 24.dp), contentAlignment = Alignment.CenterStart) {
                LinkButton(
                    text = stringResource(R.string.conversation_copy),
                    onClick = { copy(text) },
                    icon = painterResource(DesignR.drawable.ic_content_copy),
                    iconSize = 14.dp,
                    color = colors.secondaryLabel,
                    textStyle = LpmTheme.typography.caption1
                )
            }
        }
    }
}
