package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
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
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.MarkdownText
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.markdownPlainText
import cx.lpm.mobile.core.designsystem.component.rememberReaderToggle
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationTeammateMessage
import cx.lpm.mobile.feature.terminal.R

/** Past about three lines of the desktop's column, what a teammate wrote folds to them. */
private const val FOLD_CHARS = 280
private const val FOLDED_LINES = 3

/**
 * What another Claude session on the team sent: who, how its turn went, and what it
 * wrote, folded to its first lines when long. It isn't the person's, so it sits with the
 * agent's entries, with nothing to edit or rewind to.
 */
@Composable
internal fun ConversationTeammateCard(
    message: ConversationTeammateMessage,
    time: String?,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val tint = checkNotNull(ActionTint.of(message.tint))
    val text = message.text
    val failed = message.state == ConversationTeammateMessage.State.Failed
    val long = !failed && (text.length > FOLD_CHARS || text.trim().any { it in "\n\r" })
    var expanded by rememberSaveable { mutableStateOf(false) }
    val toggle = rememberReaderToggle(foot = true)
    val shape = RoundedCornerShape(12.dp)
    val outline = if (failed) {
        Modifier.border(1.dp, colors.red.copy(alpha = 0.35f), shape)
    } else {
        Modifier
    }
    Column(
        modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.05f), shape)
            .then(outline)
            .padding(vertical = 10.dp, horizontal = 12.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        Row(
            horizontalArrangement = Arrangement.spacedBy(7.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                Modifier.weight(1f),
                horizontalArrangement = Arrangement.spacedBy(7.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_group),
                    contentDescription = null,
                    tint = tint.accent(colors.isDark),
                    modifier = Modifier.size(18.dp)
                )
                Text(
                    text = message.name,
                    modifier = Modifier.weight(1f, fill = false),
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = tint.text(colors.isDark),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                ConversationTeammateTag(message.state)
            }
            if (time != null) {
                Text(
                    text = time,
                    style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
                    color = colors.tertiaryLabel,
                    maxLines = 1
                )
            }
            if (text.isNotEmpty()) CopyButton(text)
        }
        if (message.summary.isNotEmpty()) {
            SelectionContainer {
                Text(
                    text = message.summary,
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
            }
        }
        if (failed) {
            if (text.isNotEmpty()) {
                SelectionContainer {
                    Text(text = text, style = LpmTheme.typography.subheadline, color = colors.red)
                }
            }
        } else if (text.isNotEmpty()) {
            if (long && !expanded) {
                Text(
                    text = remember(text) { markdownPlainText(text) },
                    style = LpmTheme.typography.body,
                    color = colors.label,
                    maxLines = FOLDED_LINES,
                    overflow = TextOverflow.Ellipsis
                )
            } else {
                MarkdownText(text)
            }
            if (long) {
                val (label, state) = if (expanded) {
                    R.string.conversation_show_less to R.string.conversation_expanded
                } else {
                    R.string.conversation_show_all to R.string.conversation_collapsed
                }
                val said = stringResource(state)
                Box(Modifier.heightIn(min = 24.dp), contentAlignment = Alignment.CenterStart) {
                    LinkButton(
                        text = stringResource(label),
                        onClick = { toggle.flip(expanded) { expanded = it } },
                        modifier = toggle.place.semantics { stateDescription = said },
                        color = colors.blue,
                        textStyle = LpmTheme.typography.caption1
                    )
                }
            }
        }
    }
}

/** Copy, which answers with a check for a moment. */
@Composable
private fun CopyButton(text: String) {
    val flash = rememberCopyFlash()
    val colors = LpmTheme.colors
    PlainIconButton(
        icon = painterResource(flash.icon),
        contentDescription = stringResource(
            if (flash.copied) R.string.conversation_copied else R.string.conversation_copy
        ),
        onClick = { flash.copy(text) },
        tint = if (flash.copied) colors.green else colors.secondaryLabel,
        frame = 20.dp
    )
}
