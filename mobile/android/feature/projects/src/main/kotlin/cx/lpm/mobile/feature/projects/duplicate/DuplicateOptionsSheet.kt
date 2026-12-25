package cx.lpm.mobile.feature.projects.duplicate

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.GlassCapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.PickerSection
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.StepperRow
import cx.lpm.mobile.core.designsystem.component.TextFieldRow
import cx.lpm.mobile.core.designsystem.component.ToggleRow
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CopyScripts
import cx.lpm.mobile.core.model.CopyScriptsDraft
import cx.lpm.mobile.core.model.DuplicateOptions
import cx.lpm.mobile.core.model.DuplicateRun
import cx.lpm.mobile.core.model.HandoffAgent
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.RunMode
import cx.lpm.mobile.core.model.agentTakesPrompt
import cx.lpm.mobile.core.model.copyActions
import cx.lpm.mobile.core.model.originalIn
import cx.lpm.mobile.core.model.promptsCopies
import cx.lpm.mobile.core.model.standIn
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.about.AboutField
import cx.lpm.mobile.feature.projects.about.AboutFieldRow
import cx.lpm.mobile.feature.projects.ui.PlainKeyboard

/**
 * The desktop's "Duplicate project" modal: how many copies, a label for each, a
 * sidebar folder for a batch, a task to run in every copy, and the three git
 * toggles. Confirming hands the options back; the copies stream in through the
 * projects-changed push. With [onCopyPorts] (a Mac that takes it) the Options also
 * give each copy its own ports, read from [projects] and saved when flipped; with
 * [scriptActions], Advanced holds the [scripts] copies run. A [seedPrompt] comes from
 * a composer's "Run in duplicates", whose terminal runs the prompt too. [again] is what
 * was typed for copies the Mac didn't make.
 */
@Composable
fun DuplicateOptionsSheet(
    project: Project,
    defaults: DuplicateOptions,
    onConfirm: (DuplicateOptions) -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier,
    run: DuplicateRun? = null,
    again: DuplicateOptions? = null,
    canEditAbout: Boolean = false,
    projects: List<Project> = emptyList(),
    onCopyPorts: ((Project, Boolean) -> Unit)? = null,
    scripts: CopyScripts? = null,
    scriptActions: CopyScriptsActions? = null
) {
    var options by remember(project.name) {
        mutableStateOf(again ?: duplicateSeed(project, defaults, run))
    }
    var scriptsDraft by remember(project.name) { mutableStateOf(CopyScriptsDraft()) }
    val single = options.count == 1
    val runsHere = run != null
    // Run in duplicates runs here too, and its title needs the room: iOS says only "Run".
    val confirm = if (runsHere) {
        stringResource(R.string.duplicate_run_confirm)
    } else if (options.runMode != RunMode.None) {
        if (single) {
            stringResource(R.string.duplicate_run_one)
        } else {
            pluralStringResource(R.plurals.duplicate_run_many, options.count, options.count)
        }
    } else {
        pluralStringResource(R.plurals.duplicate_create, options.count, options.count)
    }
    val sheet = rememberModalSheetState()
    ModalSheet(onDismissRequest = onDismiss, modifier = modifier, state = sheet) {
        // The bar's title gives way to the buttons rather than running under them:
        // "Create 12 copies" is wider than a sheet's usual Done.
        LpmTopBar(
            title = if (runsHere) {
                stringResource(R.string.duplicate_run_title)
            } else {
                stringResource(R.string.duplicate_title, project.label)
            },
            modifier = Modifier.padding(top = 16.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassCapsuleButton(
                    text = stringResource(R.string.cancel),
                    onClick = { sheet.dismiss(onDismiss) },
                    textStyle = LpmTheme.typography.body
                )
            },
            trailing = {
                GlassCapsuleButton(
                    text = confirm,
                    onClick = {
                        scriptActions?.save?.invoke(project, scriptsDraft)
                        onConfirm(options)
                        sheet.dismiss(onDismiss)
                    },
                    textStyle = LpmTheme.typography.headline
                )
            }
        )
        Column(
            Modifier
                .fillMaxWidth()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(top = ListDefaults.ContentTopPadding)
        ) {
            if (run != null) {
                RunPromptSection(
                    name = project.label,
                    copies = options.count,
                    copiesPrompted = options.promptsCopies(run, project),
                    files = run.files.size,
                    prompt = options.prompt,
                    onPrompt = { options = options.copy(prompt = it) }
                )
            }
            CopiesSection(options, single, canEditAbout) { options = it }
            if (!single) LabelsSections(options, canEditAbout) { options = it }
            RunSection(project, options, run) { options = it }
            ListSection(
                header = stringResource(R.string.duplicate_options),
                headerStyle = ListHeaderStyle.Title
            ) {
                ToggleRow(
                    title = stringResource(R.string.duplicate_committed_only),
                    checked = options.excludeUncommitted,
                    onCheckedChange = { options = options.copy(excludeUncommitted = it) }
                )
                ToggleRow(
                    title = stringResource(R.string.duplicate_pull_latest),
                    checked = options.pullLatest,
                    onCheckedChange = { options = options.copy(pullLatest = it) }
                )
                ToggleRow(
                    title = stringResource(R.string.duplicate_reinstall),
                    checked = options.reinstallDeps,
                    onCheckedChange = { options = options.copy(reinstallDeps = it) }
                )
                if (onCopyPorts != null) {
                    CopyPortsRow(
                        project = project,
                        projects = projects,
                        count = options.count,
                        onChange = { onCopyPorts(project, it) }
                    )
                }
            }
            if (scriptActions != null) {
                CopyScriptsSection(
                    project = project,
                    originalLabel = project.originalIn(projects).label,
                    scripts = scripts,
                    draft = scriptsDraft,
                    onDraft = { scriptsDraft = it },
                    actions = scriptActions
                )
            }
        }
    }
}

@Composable
private fun CopiesSection(
    options: DuplicateOptions,
    single: Boolean,
    canEditAbout: Boolean,
    onChange: (DuplicateOptions) -> Unit
) {
    val footer = when {
        !single -> null
        canEditAbout -> stringResource(R.string.duplicate_single_footer_about)
        else -> stringResource(R.string.duplicate_single_footer)
    }
    ListSection(
        header = stringResource(R.string.duplicate_copies),
        headerStyle = ListHeaderStyle.Title,
        footer = footer
    ) {
        StepperRow(
            title = stringResource(R.string.duplicate_copies),
            value = options.count,
            onValueChange = { onChange(options.withCount(it)) },
            range = 1..MAX_COPIES
        )
        if (single) {
            TextFieldRow(
                value = options.labels.firstOrNull().orEmpty(),
                onValueChange = { onChange(options.withLabel(0, it)) },
                placeholder = stringResource(R.string.duplicate_auto_named),
                keyboardOptions = PlainKeyboard
            )
            if (canEditAbout) {
                AboutFieldRow(
                    value = options.abouts.firstOrNull().orEmpty(),
                    onValueChange = { onChange(options.withAbout(0, it)) }
                )
            }
        }
    }
}

@Composable
private fun LabelsSections(
    options: DuplicateOptions,
    canEditAbout: Boolean,
    onChange: (DuplicateOptions) -> Unit
) {
    ListSection(
        header = stringResource(R.string.duplicate_labels),
        headerStyle = ListHeaderStyle.Title,
        footer = stringResource(R.string.duplicate_labels_footer)
    ) {
        options.labels.forEachIndexed { i, label ->
            ListRow {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    PlainTextField(
                        value = label,
                        onValueChange = { onChange(options.withLabel(i, it)) },
                        placeholder = stringResource(R.string.duplicate_copy_auto_named, i + 1),
                        modifier = Modifier.fillMaxWidth(),
                        keyboardOptions = PlainKeyboard
                    )
                    if (canEditAbout) {
                        AboutField(
                            value = options.abouts.getOrElse(i) { "" },
                            onValueChange = { onChange(options.withAbout(i, it)) },
                            maxLines = 4,
                            textStyle = LpmTheme.typography.subheadline
                        )
                    }
                }
            }
        }
    }
    ListSection(footer = stringResource(R.string.duplicate_folder_footer)) {
        TextFieldRow(
            value = options.groupName,
            onValueChange = { onChange(options.copy(groupName = it)) },
            placeholder = stringResource(R.string.duplicate_folder_name),
            keyboardOptions = KeyboardOptions(autoCorrectEnabled = false)
        )
    }
}

@Composable
private fun RunSection(
    project: Project,
    options: DuplicateOptions,
    run: DuplicateRun?,
    onChange: (DuplicateOptions) -> Unit
) {
    val modes = project.duplicateRunModes()
    val starts = run?.let { options.standIn(it, project) }?.let { agent ->
        HandoffAgent.ALL.firstOrNull { it.cli == agent }?.name ?: agent
    }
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
            else -> stringResource(R.string.duplicate_run_footer)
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
            TextFieldRow(
                value = options.prompt,
                onValueChange = { onChange(options.copy(prompt = it)) },
                placeholder = stringResource(R.string.duplicate_prompt),
                maxLines = 4
            )
        }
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
