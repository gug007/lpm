package cx.lpm.mobile.feature.automations.detail

import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.relocation.BringIntoViewRequester
import androidx.compose.foundation.relocation.bringIntoViewRequester
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.key
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.MinTouchTarget
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R

/** One of a shared automation's projects, with how many of its runs are new. */
@Immutable
data class ProjectChoiceUi(val name: String, val label: String, val unread: Int)

/**
 * The projects a shared automation runs in, each with its own runs, and a dot on the ones
 * that hold something new.
 */
@Composable
internal fun AutomationProjectSwitch(
    choices: List<ProjectChoiceUi>,
    project: String,
    onPick: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Row(
        modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .selectableGroup()
            .padding(horizontal = 16.dp, vertical = 3.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        for (choice in choices) {
            key(choice.name) {
                ProjectChip(choice, on = choice.name == project) { onPick(choice.name) }
            }
        }
    }
}

@Composable
private fun ProjectChip(choice: ProjectChoiceUi, on: Boolean, onPick: () -> Unit) {
    val colors = LpmTheme.colors
    val bring = remember { BringIntoViewRequester() }
    LaunchedEffect(Unit) { if (on) bring.bringIntoView() }
    val name = if (choice.unread > 0) {
        pluralStringResource(
            R.plurals.detail_project_new,
            choice.unread,
            choice.label,
            choice.unread
        )
    } else {
        choice.label
    }
    Box(
        Modifier
            .bringIntoViewRequester(bring)
            .selectable(
                selected = on,
                interactionSource = null,
                indication = null,
                role = Role.Tab,
                onClick = { if (!on) onPick() }
            )
            .semantics { contentDescription = name }
            .heightIn(min = MinTouchTarget),
        contentAlignment = Alignment.Center
    ) {
        Row(
            Modifier
                .clearAndSetSemantics {}
                .background(if (on) colors.tint else colors.tertiarySystemFill, CircleShape)
                .padding(horizontal = 13.dp, vertical = 7.dp),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = choice.label,
                style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
                color = if (on) Color.White else colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (choice.unread > 0) {
                StatusDot(color = if (on) Color.White else colors.tint, size = 7.dp)
            }
        }
    }
}
