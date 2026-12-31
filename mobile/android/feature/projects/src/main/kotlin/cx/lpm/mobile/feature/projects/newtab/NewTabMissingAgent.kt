package cx.lpm.mobile.feature.projects.newtab

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.repeatOnLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ButtonRow
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentOption
import cx.lpm.mobile.feature.projects.R
import kotlinx.coroutines.delay

private const val CHECK_MS = 3_000L

/**
 * In the New Tab sheet (iOS `NewTabMissingAgent`): the picked [agent] isn't on [computer],
 * and the command that puts it there. Asks again while it's in sight, so Open turns on once
 * the agent is there.
 */
@Composable
internal fun NewTabMissingAgent(
    agent: AgentOption,
    computer: String,
    onInstall: () -> Unit,
    onCheck: () -> Unit
) {
    val lifecycle = LocalLifecycleOwner.current.lifecycle
    val check by rememberUpdatedState(onCheck)
    LaunchedEffect(lifecycle) {
        lifecycle.repeatOnLifecycle(Lifecycle.State.RESUMED) {
            while (true) {
                delay(CHECK_MS)
                check()
            }
        }
    }
    val command = agent.missing?.install
    ListSection {
        ListRow(
            leading = {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_warning),
                    contentDescription = null,
                    tint = LpmTheme.colors.orange
                )
            }
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    text = stringResource(
                        if (command == null) {
                            R.string.new_tab_missing_agent_node
                        } else {
                            R.string.new_tab_missing_agent
                        },
                        agent.label,
                        computer
                    ),
                    style = LpmTheme.typography.body,
                    color = LpmTheme.colors.label
                )
                if (command != null) {
                    Text(
                        text = command,
                        style = LpmTheme.typography.caption1.copy(
                            fontFamily = FontFamily.Monospace
                        ),
                        color = LpmTheme.colors.secondaryLabel
                    )
                }
            }
        }
        if (command != null) {
            ButtonRow(text = stringResource(R.string.new_tab_install), onClick = onInstall)
        }
    }
}
