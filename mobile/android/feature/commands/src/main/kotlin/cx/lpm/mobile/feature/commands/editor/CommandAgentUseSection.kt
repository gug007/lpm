package cx.lpm.mobile.feature.commands.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.promptVariables
import cx.lpm.mobile.feature.commands.R
import cx.lpm.mobile.feature.commands.mcp.andList

/**
 * Whether agents may start the skill themselves, or only its name does (the desktop's
 * CommandAgentUseSwitch).
 */
@Composable
internal fun CommandAgentUseSection(draft: CommandDraft, onChange: (Boolean) -> Unit) {
    ListSection(
        footerContent = {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) { AgentUseHints(draft) }
        }
    ) {
        EditorSwitchRow(
            stringResource(R.string.command_editor_agents_can_use),
            draft.agentsCanUse,
            onChange
        )
    }
}

@Composable
private fun AgentUseHints(draft: CommandDraft) {
    if (!draft.agentsCanUse) {
        val name = draft.name.ifEmpty { "name" }
        Hint(stringResource(R.string.command_editor_agents_can_use_off, name))
        return
    }
    Hint(stringResource(R.string.command_editor_agents_can_use_on))
    if (draft.description.isBlank()) {
        Hint(
            stringResource(R.string.command_editor_agents_can_use_describe),
            LpmTheme.colors.orange
        )
    }
    val asks = promptVariables(draft.body).asks
    if (asks.isNotEmpty()) {
        val names = andList(asks)
        Hint(stringResource(R.string.command_editor_agents_can_use_fills, names))
    }
}

@Composable
private fun Hint(text: String, color: Color = LpmTheme.colors.secondaryLabel) {
    Text(text, style = LpmTheme.typography.footnote.copy(lineHeight = 16.sp), color = color)
}
