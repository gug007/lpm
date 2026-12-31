package cx.lpm.mobile.feature.projects.talk

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.style.TextOverflow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkStep
import cx.lpm.mobile.feature.projects.R

/**
 * Under an action's name, what approving it does (iOS `TalkStepCommand`): the command it
 * runs, on one line, or that it opens a page.
 */
@Composable
internal fun TalkStepCommand(step: TalkStep) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote
    if (step.opensPage) {
        Text(
            stringResource(R.string.talk_opens_page),
            style = style,
            color = colors.secondaryLabel
        )
        return
    }
    val command = step.cmd.lines().filter { it.isNotEmpty() }.joinToString(" ")
    if (command.isEmpty()) return
    Text(
        command,
        style = style.copy(fontFamily = FontFamily.Monospace),
        color = colors.secondaryLabel,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis
    )
}
