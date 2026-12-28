package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.PickerSection
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AIRetry
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RunMode
import cx.lpm.mobile.core.model.agentName
import cx.lpm.mobile.core.model.agentTakesPrompt
import cx.lpm.mobile.core.model.copyActions
import cx.lpm.mobile.core.model.standIn
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.ui.PlainKeyboard

/**
 * What starts in each new copy: an action or a command, and what its agent is asked
 * ([CopyTaskFields]).
 */
@Composable
internal fun RunSection(
    project: Project,
    options: DuplicateOptions,
    run: DuplicateRun?,
    offersEach: Boolean,
    onChange: (DuplicateOptions) -> Unit
) {
    val modes = project.duplicateRunModes()
    val starts = run?.let { options.standIn(it, project) }?.let(AIRetry::agentName)
    val labels = mapOf(
        RunMode.None to stringResource(R.string.duplicate_run_nothing),
        RunMode.Action to stringResource(R.string.duplicate_run_action),
        RunMode.Command to stringResource(R.string.duplicate_run_command)
    )
    ListSection(
        header = stringResource(R.string.duplicate_run_header),
        headerStyle = ListHeaderStyle.Title,
        footer = when {
            options.runMode == RunMode.None -> null
            starts != null -> standInNote(project, options, starts)
            else -> startsNote(options, options.agentName(project))
        }
    ) {
        SegmentedControl(
            options = modes.map { labels.getValue(it) },
            selectedIndex = modes.indexOf(options.runMode).coerceAtLeast(0),
            onSelect = { onChange(options.withRunMode(modes[it], project)) },
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
        )
        if (options.runMode == RunMode.Action) {
            val actions = project.copyActions
            val label = { name: String ->
                val action = actions.firstOrNull { it.name == name }
                when {
                    action == null -> name
                    action.emoji.isEmpty() -> action.label
                    else -> "${action.emoji} ${action.label}"
                }
            }
            PickerRow(
                title = stringResource(R.string.duplicate_run_action),
                sections = listOf(PickerSection(null, actions.map { it.name })),
                selected = options.actionName,
                onSelect = { onChange(options.copy(actionName = it)) },
                optionLabel = label,
                valueLabel = starts ?: label(options.actionName)
            )
        }
        if (options.runMode == RunMode.Command) {
            TextFieldRow(
                value = options.command,
                onValueChange = { onChange(options.copy(command = it)) },
                placeholder = stringResource(R.string.duplicate_run_command),
                textStyle = LpmTheme.typography.body.copy(fontFamily = FontFamily.Monospace),
                keyboardOptions = PlainKeyboard,
                maxLines = 4
            )
        }
        if (run == null && options.agentTakesPrompt(project)) {
            CopyTaskFields(options, offersEach, onChange)
        }
    }
}

/** What starts, and where: [agent] by its name, when that's what it is. */
@Composable
private fun startsNote(options: DuplicateOptions, agent: String?): String {
    val single = options.count == 1
    return if (agent == null) {
        stringResource(
            if (single) R.string.duplicate_run_footer_one else R.string.duplicate_run_footer_each
        )
    } else {
        stringResource(
            if (single) R.string.duplicate_run_agent_one else R.string.duplicate_run_agent_each,
            agent
        )
    }
}

/** Why [agent] starts on the copies in place of what is picked. */
@Composable
private fun standInNote(project: Project, options: DuplicateOptions, agent: String): String {
    val action = project.copyActions.firstOrNull { it.name == options.actionName }
        ?.takeIf { options.runMode == RunMode.Action }
    return stringResource(
        if (options.count == 1) {
            R.string.duplicate_run_stand_in_one
        } else {
            R.string.duplicate_run_stand_in_each
        },
        action?.label ?: stringResource(R.string.duplicate_run_this_command),
        agent
    )
}
