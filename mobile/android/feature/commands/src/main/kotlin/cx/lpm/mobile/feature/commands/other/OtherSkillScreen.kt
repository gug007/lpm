package cx.lpm.mobile.feature.commands.other

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.ListCard
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.ToggleRow
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.OtherSkill
import cx.lpm.mobile.core.model.OtherSpot
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.SkillSource
import cx.lpm.mobile.core.navigation.OtherSkillKey
import cx.lpm.mobile.core.navigation.SkillChangesKey
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.feature.commands.R
import cx.lpm.mobile.feature.commands.ui.BackButton
import cx.lpm.mobile.feature.commands.ui.CommandsScaffold
import cx.lpm.mobile.feature.commands.ui.commandsListPadding
import cx.lpm.mobile.feature.commands.ui.rememberCommandsPage

/** One other skill pushed over its list. */
@Composable
fun OtherSkillRoute(
    key: OtherSkillKey,
    onOpenChanges: (SkillChangesKey) -> Unit,
    onBack: () -> Unit,
    modifier: Modifier = Modifier
) {
    OtherSkillHost(
        project = key.project,
        scope = key.scope,
        name = key.name,
        session = key.session,
        onOpenChanges = { onOpenChanges(SkillChangesKey(key.project, key.name, key.session)) },
        onClose = onBack,
        leading = { BackButton(onBack) },
        modifier = modifier
    )
}

/**
 * A skill not made in lpm: what it does and which agents can use it, to read only. A
 * global one also shows where it came from, what an update changes, can be updated from
 * there, and can be shared with the person's other computers.
 */
@Composable
internal fun OtherSkillHost(
    project: String,
    scope: CommandScope,
    name: String,
    session: SessionKey,
    onOpenChanges: () -> Unit,
    onClose: () -> Unit,
    leading: @Composable RowScope.() -> Unit,
    modifier: Modifier = Modifier,
    inSheet: Boolean = false,
    viewModel: OtherSkillsViewModel =
        hiltViewModel<OtherSkillsViewModel, OtherSkillsViewModel.Factory>(
            key = "other-skills:$project:${scope.wire}",
            creationCallback = { it.create(project, scope, session) }
        )
) {
    val list by viewModel.list.collectAsStateWithLifecycle()
    val sources by viewModel.sources.collectAsStateWithLifecycle()
    val error by viewModel.error.collectAsStateWithLifecycle()
    val haptic by viewModel.haptic.collectAsStateWithLifecycle()
    val page = rememberCommandsPage(viewModel.watch)
    // Shows the new value until the Mac's list comes back with it.
    var sharing by remember(name) { mutableStateOf<Boolean?>(null) }
    CommandsScaffold(
        title = "/$name",
        leading = leading,
        onNewCommand = null,
        refreshing = page.refreshing,
        onRefresh = page::refresh,
        modifier = modifier,
        inSheet = inSheet
    ) {
        list.others.firstOrNull { it.name == name }?.let { skill ->
            OtherSkillDetail(
                skill = skill,
                folders = list.folders,
                canChange = viewModel.canChange,
                global = if (viewModel.canShare) {
                    GlobalSkillUi(
                        sources.source(name),
                        name in sources.updating,
                        sharing ?: skill.shared
                    )
                } else {
                    null
                },
                actions = OtherSkillActions(
                    move = { viewModel.move(name, it) },
                    convert = { viewModel.convert(name, onClose) },
                    share = { on ->
                        sharing = on
                        viewModel.share(name, on) { sharing = null }
                    },
                    changes = onOpenChanges.takeIf { viewModel.canSeeChanges },
                    update = { viewModel.update(listOf(name)) }
                )
            )
        }
    }
    HapticEffect(haptic)
    error?.let { message ->
        LpmAlert(
            title = stringResource(R.string.commands_change_failed),
            message = message,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = viewModel::dismissError
        )
    }
}

/** What a global skill adds when the Mac shares and updates them: its [source], if any, and its sharing. */
internal class GlobalSkillUi(val source: SkillSource?, val updating: Boolean, val shared: Boolean)

/** What the other-skill page's controls do. */
internal class OtherSkillActions(
    val move: (OtherSpot) -> Unit,
    val convert: () -> Unit,
    val share: (Boolean) -> Unit,
    /** Null when the Mac can't say what an update changes. */
    val changes: (() -> Unit)?,
    val update: () -> Unit
)

@Composable
internal fun OtherSkillDetail(
    skill: OtherSkill,
    folders: List<String>,
    canChange: Boolean,
    global: GlobalSkillUi?,
    actions: OtherSkillActions
) {
    LazyColumn(
        Modifier.underTabBar().fillMaxSize(),
        contentPadding = commandsListPadding(),
        verticalArrangement = Arrangement.spacedBy(20.dp)
    ) {
        if (skill.description.isNotEmpty()) {
            item(key = "description") {
                ListCard { ListRow { Text(skill.description, style = LpmTheme.typography.body) } }
            }
        }
        if (canChange) {
            item(key = "folder") { ListCard { FolderRow(skill, folders, actions.move) } }
        }
        item(key = "agents") { Agents(skill) }
        global?.source?.let { source ->
            item(key = "source") {
                OtherSkillSourceSection(source, global.updating, actions.changes, actions.update)
            }
        }
        if (global != null) {
            item(key = "share") {
                Footed(stringResource(R.string.commands_share_footer)) {
                    ListCard {
                        ToggleRow(
                            title = stringResource(R.string.commands_share),
                            checked = global.shared,
                            onCheckedChange = actions.share
                        )
                    }
                }
            }
        }
        if (skill.preview.isNotEmpty()) {
            item(key = "instructions") {
                Labeled(stringResource(R.string.commands_other_instructions)) {
                    Mono(skill.preview, LpmTheme.typography.footnote)
                }
            }
        }
        item(key = "path") {
            Footed(stringResource(R.string.commands_other_read_only)) {
                ListCard { Mono(skill.path, LpmTheme.typography.caption1) }
            }
        }
        if (canChange && skill.linked) {
            item(key = "linked") { FootNote(stringResource(R.string.commands_other_linked)) }
        } else if (canChange) {
            item(key = "convert") {
                ListCard {
                    ListRow(onClick = actions.convert) {
                        Text(
                            text = stringResource(R.string.commands_other_convert),
                            style = LpmTheme.typography.body,
                            color = LpmTheme.colors.tint
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun Footed(footer: String, content: @Composable () -> Unit) {
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        content()
        FootNote(footer)
    }
}

@Composable
internal fun FootNote(text: String) {
    Text(
        text = text,
        style = LpmTheme.typography.footnote,
        color = LpmTheme.colors.secondaryLabel,
        modifier = Modifier.padding(horizontal = 16.dp)
    )
}

@Composable
private fun FolderRow(skill: OtherSkill, folders: List<String>, onMove: (OtherSpot) -> Unit) {
    val noFolder = stringResource(R.string.commands_no_folder)
    val otherSkills = stringResource(R.string.commands_other_skills)
    PickerRow(
        title = stringResource(R.string.command_editor_folder),
        options = folders.map { OtherSpot(it) } + OtherSpot(root = true) + OtherSpot(),
        selected = skill.spot,
        onSelect = onMove,
        optionLabel = { it.folder ?: if (it.root) noFolder else otherSkills }
    )
}

@Composable
private fun Agents(skill: OtherSkill) {
    val colors = LpmTheme.colors
    Labeled(stringResource(R.string.commands_other_works_in)) {
        skill.reach.forEach { agent ->
            ListRow(
                trailing = {
                    if (agent.reads) {
                        Icon(
                            painterResource(DesignR.drawable.ic_check),
                            contentDescription = stringResource(R.string.commands_other_works),
                            tint = colors.green,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            ) {
                Text(
                    text = agent.label,
                    style = LpmTheme.typography.body,
                    color = if (agent.reads) colors.label else colors.secondaryLabel
                )
            }
        }
    }
}

@Composable
internal fun Labeled(label: String, content: @Composable () -> Unit) {
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = label,
            style = LpmTheme.typography.footnote,
            color = LpmTheme.colors.secondaryLabel,
            modifier = Modifier.padding(horizontal = 16.dp)
        )
        ListCard { content() }
    }
}

@Composable
private fun Mono(text: String, style: androidx.compose.ui.text.TextStyle) {
    ListRow {
        SelectionContainer {
            Text(
                text = text,
                style = style.copy(fontFamily = FontFamily.Monospace),
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
