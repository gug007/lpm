package cx.lpm.mobile.feature.projects.detail

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TabCommand
import cx.lpm.mobile.core.model.shortDuration
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * The end of a shell's row: a dot while its command runs, a check or a cross once it
 * ended, and the time.
 */
@Composable
internal fun TabCommandTrail(command: TabCommand, style: TextStyle) {
    val colors = LpmTheme.colors
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        when (command.end) {
            null -> Box(Modifier.size(7.dp).background(colors.cyan, CircleShape))

            TabCommand.End.Passed -> Icon(
                painter = painterResource(R.drawable.ic_check),
                contentDescription = null,
                tint = colors.green,
                modifier = Modifier.size(14.dp)
            )

            TabCommand.End.Failed -> Icon(
                painter = painterResource(R.drawable.ic_close),
                contentDescription = null,
                tint = colors.red,
                modifier = Modifier.size(14.dp)
            )

            TabCommand.End.Stopped -> Unit
        }
        command.countsFrom?.let {
            ElapsedText(since = it, until = null, color = colors.secondaryLabel, style = style)
        }
    }
}

/** What a screen reader says of it: "Passed 5m ago". */
@Composable
internal fun TabCommand.reading(now: Long): String {
    val took = countsFrom?.let { shortDuration(now - it) }
    val (plain, timed) = when (end) {
        null -> ProjectsR.string.tab_command_running to ProjectsR.string.tab_command_running_for

        TabCommand.End.Passed ->
            ProjectsR.string.tab_command_passed to ProjectsR.string.tab_command_passed_ago

        TabCommand.End.Failed ->
            ProjectsR.string.tab_command_failed to ProjectsR.string.tab_command_failed_ago

        TabCommand.End.Stopped ->
            ProjectsR.string.tab_command_stopped to ProjectsR.string.tab_command_stopped_ago
    }
    return if (took == null) stringResource(plain) else stringResource(timed, took)
}
