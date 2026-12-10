package cx.lpm.mobile.feature.commands.mcp

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSectionFooter
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.ToggleRow
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.McpAgent
import cx.lpm.mobile.core.model.McpDraft
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.feature.commands.R

/**
 * Where the server is kept: with this project (shared through its files, or just for
 * this person in Claude Code), or for every project (iOS `McpPlaceSection`, the
 * desktop's McpPlaceField).
 */
@Composable
internal fun McpPlaceSection(
    draft: McpDraft,
    hasProject: Boolean,
    onEdit: ((McpDraft) -> McpDraft) -> Unit
) {
    val footer = when {
        draft.group == McpGroup.Project && draft.private -> R.string.mcp_kept_private
        draft.group == McpGroup.Project -> R.string.mcp_kept_shared
        !hasProject -> R.string.mcp_open_a_project
        else -> null
    }
    McpFormSection(
        label = stringResource(R.string.mcp_where),
        invalid = false,
        footer = footer?.let { id -> { ListSectionFooter(stringResource(id)) } }
    ) {
        val groups = listOf(McpGroup.Project, McpGroup.Global)
        val describe = stringResource(R.string.mcp_where_switch)
        ListRow {
            SegmentedControl(
                options = listOf(
                    stringResource(R.string.mcp_this_project),
                    stringResource(R.string.mcp_all_projects)
                ),
                selectedIndex = groups.indexOf(draft.group),
                onSelect = { i -> if (hasProject) onEdit { it.copy(group = groups[i]) } },
                modifier = Modifier
                    .weight(1f)
                    .alpha(if (hasProject) 1f else 0.5f)
                    .semantics { contentDescription = describe }
            )
        }
        if (draft.group == McpGroup.Project) {
            ToggleRow(
                title = stringResource(R.string.mcp_just_for_me),
                checked = draft.private,
                onCheckedChange = { on -> onEdit { it.copy(private = on) } }
            )
        }
    }
}

/**
 * Which agents get the server. One that can't run what the form holds says why, and can
 * only be taken off (iOS `McpAgentsSection`, the desktop's McpAgentChips).
 */
@Composable
internal fun McpAgentsSection(
    draft: McpDraft,
    invalid: Boolean,
    onEdit: ((McpDraft) -> McpDraft) -> Unit
) {
    val block = McpAgent.entries.firstNotNullOfOrNull(draft::agentBlock)
    McpFormSection(
        label = stringResource(R.string.mcp_works_in),
        invalid = invalid,
        footer = block?.let { { ListSectionFooter(blockText(it)) } }
    ) {
        ListRow {
            Row(
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.weight(1f)
            ) {
                McpAgent.entries.forEach { AgentChip(draft, it, invalid, onEdit) }
            }
        }
    }
}

@Composable
private fun AgentChip(
    draft: McpDraft,
    agent: McpAgent,
    invalid: Boolean,
    onEdit: ((McpDraft) -> McpDraft) -> Unit
) {
    val colors = LpmTheme.colors
    val picked = agent in draft.agents
    val block = draft.agentBlock(agent)
    val warn = picked && (block != null || invalid)
    val blocked = block != null && !picked
    val accent = if (warn) colors.orange else colors.tint
    val hint = block?.let { blockText(it) }
    val shape = RoundedCornerShape(7.dp)
    val dashed = colors.secondaryLabel.copy(alpha = 0.4f)
    val chip = Modifier
        .alpha(if (blocked) 0.5f else 1f)
        .clickableNoIndication(
            enabled = !blocked,
            onClick = {
                onEdit { d -> d.copy(agents = if (picked) d.agents - agent else d.agents + agent) }
            }
        )
        .semantics {
            selected = picked
            if (hint != null) stateDescription = hint
        }
    val framed = if (picked) {
        chip
            .background(accent.copy(alpha = 0.1f), shape)
            .border(
                BorderStroke(1.dp, if (warn) colors.orange else colors.tint.copy(alpha = 0.5f)),
                shape
            )
    } else {
        chip.drawBehind {
            drawRoundRect(
                color = dashed,
                cornerRadius = CornerRadius(7.dp.toPx()),
                style = Stroke(
                    width = 1.dp.toPx(),
                    pathEffect = PathEffect.dashPathEffect(floatArrayOf(3.dp.toPx(), 3.dp.toPx()))
                )
            )
        }
    }
    Row(
        modifier = framed.padding(horizontal = 10.dp, vertical = 5.dp),
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (picked) {
            Icon(
                painterResource(DesignR.drawable.ic_check),
                contentDescription = null,
                tint = colors.green,
                modifier = Modifier.size(14.dp)
            )
        }
        Text(
            text = agentLabel(agent),
            style = LpmTheme.typography.subheadline,
            color = if (picked) colors.label else colors.secondaryLabel
        )
    }
}
