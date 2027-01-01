package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R
import cx.lpm.mobile.feature.automations.format.AGENT_LABELS

/** Changes the form, the way [AutomationEditorViewModel.edit] does. */
typealias DraftEdit = ((JobEditorDraft) -> JobEditorDraft) -> Unit

/** Keys a code or a model name is typed with: no autocorrect, no capitals. */
internal val PlainKeyboard = KeyboardOptions(
    capitalization = KeyboardCapitalization.None,
    autoCorrectEnabled = false
)

/** The editor's form, section by section as the iOS sheet lays it out. */
@Composable
fun EditorForm(
    state: AutomationEditorUiState,
    onEdit: DraftEdit,
    deleteCopies: Boolean,
    onDeleteCopiesChange: (Boolean) -> Unit,
    onDelete: () -> Unit
) {
    NameSection(state.draft, onEdit)
    if (state.showsMachines) MachinesSection(state, onEdit)
    ScopeSection(state, onEdit)
    RunSection(state, onEdit)
    FrequencySection(state, onEdit)
    AdvancedSections(state.draft, onEdit)
    if (state.deletable) DeleteSection(state, deleteCopies, onDeleteCopiesChange, onDelete)
}

@Composable
private fun NameSection(draft: JobEditorDraft, onEdit: DraftEdit) {
    ListSection {
        TextFieldRow(
            value = draft.label,
            onValueChange = { v -> onEdit { it.copy(label = v) } },
            placeholder = stringResource(R.string.editor_name)
        )
        TextFieldRow(
            value = draft.emoji,
            onValueChange = { v -> onEdit { it.withEmoji(v) } },
            placeholder = stringResource(R.string.editor_emoji),
            keyboardOptions = PlainKeyboard
        )
    }
}

@Composable
private fun RunSection(state: AutomationEditorUiState, onEdit: DraftEdit) {
    val draft = state.draft
    val modeLabels = mapOf(
        RunMode.Prompt to stringResource(R.string.editor_mode_prompt),
        RunMode.Cmd to stringResource(R.string.editor_mode_cmd),
        RunMode.Action to stringResource(R.string.editor_mode_action)
    )
    ListSection(
        header = stringResource(R.string.editor_does),
        headerStyle = ListHeaderStyle.Title,
        footerContent = if (draft.runMode == RunMode.Prompt) {
            { PromptFooter(state.missingAgentNote) }
        } else {
            null
        }
    ) {
        PickerRow(
            title = stringResource(R.string.editor_does),
            options = listOf(RunMode.Prompt, RunMode.Cmd, RunMode.Action),
            selected = draft.runMode,
            onSelect = { mode -> onEdit { it.copy(runMode = mode) } },
            optionLabel = { modeLabels.getValue(it) }
        )
        when (draft.runMode) {
            RunMode.Cmd -> TextFieldRow(
                value = draft.cmd,
                onValueChange = { v -> onEdit { it.copy(cmd = v) } },
                placeholder = "npm run refresh-fixtures",
                textStyle = LpmTheme.typography.body.copy(fontFamily = FontFamily.Monospace),
                keyboardOptions = PlainKeyboard,
                maxLines = FIELD_MAX_LINES
            )

            RunMode.Action -> ActionRows(state, onEdit)

            RunMode.Prompt -> PromptRows(state, onEdit)
        }
    }
}

/** What the agent may do, under why its runs can't start when it isn't there. */
@Composable
private fun PromptFooter(missingAgentNote: String?) {
    val colors = LpmTheme.colors
    val style = LpmTheme.typography.footnote.copy(lineHeight = 16.sp)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (missingAgentNote != null) {
            Text(missingAgentNote, style = style, color = colors.orange)
        }
        Text(
            stringResource(R.string.editor_access_footer),
            style = style,
            color = colors.secondaryLabel
        )
    }
}

@Composable
private fun PromptRows(state: AutomationEditorUiState, onEdit: DraftEdit) {
    val draft = state.draft
    val macAgents = state.agents
    TextFieldRow(
        value = draft.prompt,
        onValueChange = { v -> onEdit { it.copy(prompt = v) } },
        placeholder = stringResource(R.string.editor_prompt),
        fieldModifier = Modifier.heightIn(min = 44.dp),
        maxLines = PROMPT_MAX_LINES
    )
    PromptSkills(draft.prompt, state.skills) { v -> onEdit { it.copy(prompt = v) } }
    val defaultLabel = state.defaultAgent
        ?.let { stringResource(R.string.editor_agent_default_named, agentLabel(it)) }
        ?: stringResource(R.string.editor_agent_default)
    val agents = mapOf("" to defaultLabel) + AGENT_LABELS.mapValues { (id, label) ->
        if (id in state.missingAgents) {
            stringResource(R.string.editor_agent_missing, label)
        } else {
            label
        }
    }
    PickerRow(
        title = stringResource(R.string.editor_agent),
        options = agents.keys.toList(),
        selected = draft.agent,
        onSelect = { agent -> onEdit { it.copy(agent = agent) } },
        optionLabel = { agents[it] ?: it }
    )
    TextFieldRow(
        value = draft.model,
        onValueChange = { v -> onEdit { it.copy(model = v) } },
        placeholder = stringResource(R.string.editor_model),
        keyboardOptions = PlainKeyboard
    )
    if (draft.effortAvailable) {
        val efforts = mapOf(
            "" to stringResource(R.string.editor_agent_default),
            "low" to stringResource(R.string.editor_effort_low),
            "medium" to stringResource(R.string.editor_effort_medium),
            "high" to stringResource(R.string.editor_effort_high),
            "xhigh" to stringResource(R.string.editor_effort_xhigh),
            "max" to stringResource(R.string.editor_effort_max),
            "ultra" to stringResource(R.string.editor_effort_ultra)
        )
        PickerRow(
            title = stringResource(R.string.editor_effort),
            options = draft.effortOptions(macAgents),
            selected = draft.effort,
            onSelect = { effort -> onEdit { it.copy(effort = effort) } },
            optionLabel = { value ->
                efforts[value]
                    ?: draft.macEfforts(macAgents)?.firstOrNull { it.value == value }?.label
                    ?: value
            }
        )
    }
    AccessRows(draft.readOnly, state.ignoresReadOnly, onEdit)
}

private const val FIELD_MAX_LINES = 6
private const val PROMPT_MAX_LINES = 8
