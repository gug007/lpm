package cx.lpm.mobile.feature.commands.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.commands.LpmCommandsState
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.feature.commands.R

/** Whether a project's skills have been read, and why they couldn't be. */
data class SkillsReading(val read: Boolean = false, val failure: String? = null)

internal fun LpmCommandsState.reading(project: String) =
    SkillsReading(read = project in lists, failure = loadError[project])

/**
 * What stands in for a project's skills until they're read (iOS `SkillsUnread`): a
 * spinner, or why they couldn't be and another go at it.
 */
@Composable
internal fun SkillsUnread(failure: String?, onRetry: () -> Unit) {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        if (failure == null) {
            ActivityIndicator()
        } else {
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                EmptyState(
                    title = stringResource(R.string.commands_read_failed),
                    icon = painterResource(DesignR.drawable.ic_warning),
                    description = failure,
                    action = stringResource(R.string.commands_try_again),
                    onAction = onRetry
                )
                Spacer(Modifier.height(40.dp))
            }
        }
    }
}
