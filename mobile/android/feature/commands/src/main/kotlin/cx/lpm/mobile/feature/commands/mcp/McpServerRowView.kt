package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.component.PlainIconButton
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpAgentState
import cx.lpm.mobile.core.model.McpProblem
import cx.lpm.mobile.core.model.McpServerRow
import cx.lpm.mobile.feature.commands.R

/** What a server's row does: open it, flip a switch, copy its JSON, remove it, explain a problem. */
internal class McpRowActions(
    val open: (McpServerRow) -> Unit,
    val setOn: (McpServerRow, Boolean, McpAgent?) -> Unit,
    val copyJson: (McpServerRow) -> Unit,
    val remove: (McpServerRow) -> Unit,
    val problem: (McpProblem) -> Unit
)

/**
 * One MCP server in the list (iOS `McpServerRowView`): its name and how it's reached, the
 * agents it works in, the one thing wrong with it, its switch and its menu. A tap opens
 * it; a long press shows the menu too.
 */
@Composable
internal fun McpServerRowView(
    row: McpServerRow,
    hasProject: Boolean,
    flipped: Boolean?,
    actions: McpRowActions,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    var menuOpen by remember { mutableStateOf(false) }
    Box(modifier) {
        ListRow(
            onClick = { actions.open(row) },
            onLongClick = { menuOpen = true },
            trailing = {
                Column(
                    horizontalAlignment = Alignment.End,
                    verticalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    LpmSwitch(
                        checked = flipped ?: row.on,
                        onCheckedChange = { actions.setOn(row, it, null) },
                        enabled = row.switchable && flipped == null,
                        contentDescription = stringResource(
                            R.string.mcp_switch_label,
                            row.name,
                            switchTitle(row.switch(hasProject))
                        )
                    )
                    if (row.everywhere) {
                        Text(
                            text = stringResource(R.string.mcp_all_projects),
                            style = LpmTheme.typography.caption2,
                            color = colors.secondaryLabel
                        )
                    }
                }
                PlainIconButton(
                    icon = painterResource(DesignR.drawable.ic_more_horiz),
                    contentDescription = stringResource(R.string.mcp_more_for, row.name),
                    onClick = { menuOpen = true },
                    tint = colors.tint.copy(alpha = 0.5f)
                )
            }
        ) {
            Column(
                Modifier
                    .weight(1f)
                    .padding(end = 8.dp),
                verticalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Text(
                    text = row.name,
                    style = LpmTheme.typography.subheadline.copy(
                        fontFamily = FontFamily.Monospace,
                        fontWeight = FontWeight.Medium
                    ),
                    color = if (row.on) colors.label else colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = row.detail.ifEmpty { "—" },
                    style = LpmTheme.typography.caption1.copy(fontFamily = FontFamily.Monospace),
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Badges(row, actions.problem)
            }
        }
        RowMenu(row, menuOpen, onDismiss = { menuOpen = false }, actions)
    }
}

@Composable
private fun Badges(row: McpServerRow, onProblem: (McpProblem) -> Unit) {
    FlowRow(
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        row.agents.forEach { AgentBadge(it) }
        row.problem?.let { ProblemChip(it, onProblem) }
    }
}

@Composable
private fun AgentBadge(state: McpAgentState) {
    val colors = LpmTheme.colors
    val label = agentLabel(state.agent)
    val description = stringResource(
        if (state.on) R.string.mcp_badge_on else R.string.mcp_badge_off,
        label
    )
    Row(
        modifier = Modifier
            .background(colors.secondarySystemFill, BadgeShape)
            .padding(horizontal = 6.dp, vertical = 1.dp)
            .clearAndSetSemantics { contentDescription = description },
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        val tint = if (state.on) colors.label.copy(alpha = 0.75f) else colors.secondaryLabel
        if (state.everywhere) {
            Icon(
                painterResource(DesignR.drawable.ic_public),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(9.dp)
            )
        }
        Text(
            text = label,
            style = LpmTheme.typography.caption2.copy(
                textDecoration = if (state.on) null else TextDecoration.LineThrough
            ),
            color = tint
        )
    }
}

@Composable
private fun ProblemChip(problem: McpProblem, onProblem: (McpProblem) -> Unit) {
    val orange = LpmTheme.colors.orange
    val short = problemShort(problem)
    val description = stringResource(R.string.mcp_problem_label, short, problem.text)
    Row(
        modifier = Modifier
            .background(orange.copy(alpha = 0.12f), BadgeShape)
            .clickableNoIndication(onClick = { onProblem(problem) })
            .padding(horizontal = 6.dp, vertical = 1.dp)
            .semantics(mergeDescendants = true) { contentDescription = description },
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painterResource(DesignR.drawable.ic_warning_fill),
            contentDescription = null,
            tint = orange,
            modifier = Modifier.size(9.dp)
        )
        Text(text = short, style = LpmTheme.typography.caption2, color = orange)
    }
}

/** Edit, Codex's own switch where it covers every project, Copy JSON, and Remove. */
@Composable
private fun RowMenu(
    row: McpServerRow,
    expanded: Boolean,
    onDismiss: () -> Unit,
    actions: McpRowActions
) {
    ContextMenu(expanded = expanded, onDismissRequest = onDismiss) {
        ContextMenuItem(
            title = stringResource(R.string.mcp_edit),
            onClick = { actions.open(row) },
            icon = painterResource(DesignR.drawable.ic_edit),
            enabled = row.editable
        )
        row.everywhereAgents.forEach { a ->
            ContextMenuItem(
                title = stringResource(if (a.on) CodexOff else CodexOn),
                onClick = { actions.setOn(row, !a.on, a.agent) },
                icon = painterResource(DesignR.drawable.ic_public)
            )
        }
        ContextMenuDivider()
        ContextMenuItem(
            title = stringResource(R.string.mcp_copy_json),
            subtitle = stringResource(R.string.mcp_copy_json_detail),
            onClick = { actions.copyJson(row) },
            icon = painterResource(DesignR.drawable.ic_code),
            enabled = row.editable
        )
        ContextMenuDivider()
        ContextMenuItem(
            title = stringResource(R.string.mcp_remove),
            onClick = { actions.remove(row) },
            icon = painterResource(DesignR.drawable.ic_delete),
            destructive = true
        )
    }
}

private val BadgeShape = RoundedCornerShape(4.dp)
private val CodexOff = R.string.mcp_codex_off_everywhere
private val CodexOn = R.string.mcp_codex_on_everywhere
