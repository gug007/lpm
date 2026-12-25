package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.background
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.defaultMinSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.link.QueuedAction
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.crashedServices
import cx.lpm.mobile.core.model.isUp
import cx.lpm.mobile.core.model.restartingServices
import cx.lpm.mobile.core.navigation.LocalOpenProject
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.about.ProjectLinkIcons
import cx.lpm.mobile.feature.projects.detail.crashSummaryText
import cx.lpm.mobile.feature.projects.detail.restartingSummaryText
import cx.lpm.mobile.feature.projects.sync.UnfinishedSyncLine

/**
 * A project in the list: its running dot (a spinner while a Start/Stop is out, red
 * for a config error), the status a person gave it, its name with the status's note
 * and any action waiting on the Mac under it, and how many terminals it has going.
 * A copy's name is gray, and so is a machine's project that can't be opened from
 * here ([enabled]).
 */
@Composable
fun ProjectRow(
    project: Project,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    pending: Boolean = false,
    stale: Boolean = false,
    agentCount: Int = 0,
    indent: Dp = 0.dp,
    queued: List<QueuedAction> = emptyList(),
    onCancelAction: (String) -> Unit = {},
    onRetryAction: (String) -> Unit = {},
    onLongPress: (() -> Unit)? = null,
    enabled: Boolean = true,
    onOpenLinks: (() -> Unit)? = null
) {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    // Open beside the list, in two panes: picked, as iOS's sidebar shows it.
    val picked = enabled && LocalOpenProject.current == project.name
    ListRow(
        modifier = modifier
            .combinedClickable(
                interactionSource = interaction,
                indication = null,
                enabled = enabled,
                role = Role.Button,
                onLongClick = onLongPress,
                onClick = onOpen
            )
            .background(
                when {
                    picked -> LpmTheme.colors.tint
                    pressed -> LpmTheme.colors.gray4
                    else -> Color.Transparent
                }
            ),
        leading = { ProjectStateDot(project, pending, stale) },
        leadingSlot = ListDefaults.DotSlot,
        indent = indent,
        trailing = {
            if (agentCount > 0) TerminalCount(agentCount)
            Spacer(Modifier.width(8.dp))
            DisclosureChevron()
        }
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = project.label,
                    style = LpmTheme.typography.body,
                    color = when {
                        picked -> Color.White

                        project.configError == null && !project.isDuplicate && enabled ->
                            LpmTheme.colors.label

                        else -> LpmTheme.colors.secondaryLabel
                    },
                    modifier = Modifier.weight(1f, fill = false)
                )
                ProjectLinkIcons(project.about, onOpenLinks)
            }
            project.workStatus?.let { WorkStatusLine(it) }
            project.unfinishedSync?.let { UnfinishedSyncLine(it) }
            queued.forEach { action ->
                QueuedActionLine(
                    action = action,
                    onCancel = { onCancelAction(action.id) },
                    onRetry = { onRetryAction(action.id) }
                )
            }
        }
    }
}

/** The 14 dp column in front of a project's name. */
@Composable
private fun ProjectStateDot(project: Project, pending: Boolean, stale: Boolean) {
    when {
        pending -> ActivityIndicator(size = ActivityIndicatorSize.Mini)

        project.configError != null -> {
            val label = stringResource(R.string.row_config_error)
            StatusDot(
                color = LpmTheme.colors.red,
                modifier = Modifier.semantics { contentDescription = label }
            )
        }

        else -> {
            val crashed = project.crashedServices
            val restarting = project.restartingServices
            RunningDot(
                running = project.isUp,
                stale = stale,
                crashed = if (crashed.isEmpty()) null else crashSummaryText(crashed),
                restarting = if (restarting.isEmpty()) null else restartingSummaryText(restarting)
            )
        }
    }
}

/**
 * The green (running) / gray (stopped) status dot; red when a service it started
 * crashed, labelled with which ([crashed], "web exited with code 1"), and an orange ring
 * while the Mac starts one again ([restarting], "Starting again: web"). Last known
 * rather than live, a running project shows as a ring.
 */
@Composable
fun RunningDot(
    running: Boolean,
    modifier: Modifier = Modifier,
    size: Dp = 8.dp,
    stale: Boolean = false,
    crashed: String? = null,
    restarting: String? = null
) {
    val colors = LpmTheme.colors
    val label = (crashed ?: restarting).takeIf { !stale }
    StatusDot(
        color = when {
            stale -> colors.secondaryLabel
            crashed != null -> colors.red
            restarting != null -> colors.orange
            running -> colors.green
            else -> colors.secondaryLabel
        },
        modifier = if (label == null) {
            modifier
        } else {
            modifier.semantics { contentDescription = label }
        },
        size = size,
        hollow = if (stale) running else crashed == null && restarting != null
    )
}

@Composable
private fun TerminalCount(count: Int, modifier: Modifier = Modifier) {
    val label = pluralStringResource(R.plurals.row_terminals, count, count)
    Box(
        modifier = modifier
            .defaultMinSize(minWidth = 20.dp, minHeight = 20.dp)
            .background(LpmTheme.colors.tertiarySystemFill, CircleShape)
            .padding(horizontal = 6.dp)
            .semantics { contentDescription = label },
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = count.toString(),
            style = LpmTheme.typography.caption1.copy(
                fontWeight = FontWeight.SemiBold,
                fontFeatureSettings = "tnum"
            ),
            color = LpmTheme.colors.secondaryLabel
        )
    }
}
