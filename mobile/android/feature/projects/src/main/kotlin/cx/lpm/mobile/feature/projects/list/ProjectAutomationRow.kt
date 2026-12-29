package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.projects.R as ProjectsR

/**
 * An automation at work in a project, on a line like an agent's: its name, a clock and how
 * long it has been going, or a bell while it waits on you.
 */
@Composable
internal fun ProjectAutomationRow(
    line: AutomationAtWork,
    onOpen: () -> Unit,
    onStop: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val tint = when {
        line.needsYou -> AgentState.NeedsYou.tint
        line.stopping -> colors.secondaryLabel
        else -> ActionTint.of("cyan")?.text(colors.isDark) ?: colors.cyan
    }
    val description =
        stringResource(ProjectsR.string.automation_line, line.name, line.stateLabel)
    var menuOpen by remember { mutableStateOf(false) }
    Box(modifier) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .deckLine(onLongClick = { menuOpen = true }, onClick = onOpen)
                .clearAndSetSemantics {
                    contentDescription = description
                    role = Role.Button
                },
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = line.name,
                style = LpmTheme.typography.subheadline,
                color = tint,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Row(
                horizontalArrangement = Arrangement.spacedBy(4.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Box(Modifier.width(18.dp), contentAlignment = Alignment.Center) {
                    Icon(
                        painter = painterResource(
                            if (line.needsYou) {
                                R.drawable.ic_notifications_fill
                            } else {
                                R.drawable.ic_schedule
                            }
                        ),
                        contentDescription = null,
                        tint = tint,
                        modifier = Modifier.size(15.dp)
                    )
                }
                line.since?.let {
                    ElapsedText(
                        since = it * MS_IN_SECOND,
                        until = null,
                        color = colors.secondaryLabel,
                        style = LpmTheme.typography.footnote
                    )
                }
            }
            DisclosureChevron()
        }
        ContextMenu(expanded = menuOpen, onDismissRequest = { menuOpen = false }) {
            ContextMenuItem(
                title = stringResource(ProjectsR.string.agent_open),
                icon = painterResource(R.drawable.ic_history),
                onClick = onOpen
            )
            if (line.running) {
                ContextMenuItem(
                    title = stringResource(ProjectsR.string.agent_stop),
                    icon = painterResource(R.drawable.ic_stop_fill),
                    onClick = onStop,
                    enabled = !line.stopping
                )
            }
        }
    }
}

private const val MS_IN_SECOND = 1_000L
