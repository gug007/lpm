package cx.lpm.mobile.core.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AskSummary
import cx.lpm.mobile.core.ui.diff.ConversationDiffFrame
import cx.lpm.mobile.core.ui.diff.ConversationDiffLine

/** It asks about something besides the question itself. */
internal val AskSummary.hasSubject: Boolean
    get() = code != null || command != null || words != null

/**
 * What a question is about, read off its agent's screen: a command or an edit's lines in
 * the box the conversation has for them, or else the screen's words (the desktop's
 * ConversationAskCode).
 */
@Composable
internal fun AgentAskAbout(summary: AskSummary) {
    val colors = LpmTheme.colors
    val mono = LpmTheme.typography.footnote.copy(fontFamily = FontFamily.Monospace)
    val box = Modifier
        .fillMaxWidth()
        .clip(RoundedCornerShape(8.dp))
        .background(colors.codeGround)
    val code = summary.code
    val command = summary.command
    when {
        code != null -> ConversationDiffFrame(box) { wrap ->
            code.rows.forEachIndexed { at, row ->
                ConversationDiffLine(row, span = code.words[at], wrap = wrap)
            }
        }

        command != null -> SelectionContainer(box) {
            Text(
                rememberRiskTint(command),
                Modifier.padding(8.dp),
                color = colors.label,
                style = mono
            )
        }

        else -> summary.words?.let { Text(it, color = colors.secondaryLabel, style = mono) }
    }
}
