package cx.lpm.mobile.feature.commands.mcp

import android.content.ClipData
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.ClipEntry
import androidx.compose.ui.platform.LocalClipboard
import androidx.compose.ui.platform.LocalResources
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.AlertRole
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.model.McpGroup
import cx.lpm.mobile.core.model.McpProblem
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.feature.commands.R
import cx.lpm.mobile.feature.commands.ui.CommandsScaffold
import kotlinx.coroutines.launch

/** What the Skills screen shows: its skills, or its MCP servers. */
internal enum class SkillsView { Skills, Mcp }

/** The Skills screen's title once the Mac keeps MCP servers: "Skills | MCP servers". */
@Composable
internal fun SkillsViewSwitch(shown: SkillsView, onShow: (SkillsView) -> Unit) {
    val describe = stringResource(R.string.skills_switch)
    SegmentedControl(
        options = listOf(
            stringResource(R.string.skills_switch_skills),
            stringResource(R.string.skills_switch_mcp)
        ),
        selectedIndex = shown.ordinal,
        onSelect = { onShow(SkillsView.entries[it]) },
        modifier = Modifier
            .width(SwitchWidth)
            .semantics { contentDescription = describe }
    )
}

/** The MCP servers view of the Skills screen, wired to its ViewModel, edit sheet and alerts. */
@Composable
internal fun McpServersHost(
    project: String,
    session: SessionKey,
    title: @Composable () -> Unit,
    leading: @Composable RowScope.() -> Unit,
    modifier: Modifier = Modifier,
    inSheet: Boolean = false,
    viewModel: McpServersViewModel =
        hiltViewModel<McpServersViewModel, McpServersViewModel.Factory>(
            key = "mcp:$project",
            creationCallback = { it.create(project, session) }
        )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    var editing by remember { mutableStateOf<McpEditing?>(null) }
    var confirm by remember { mutableStateOf<McpConfirm?>(null) }
    var problem by remember { mutableStateOf<McpProblem?>(null) }
    var refreshing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()
    val resources = LocalResources.current
    val clipboard = LocalClipboard.current
    DisposableEffect(viewModel) {
        viewModel.open()
        onDispose { viewModel.close() }
    }
    val list = state.list
    val actions = McpListActions(
        search = viewModel::search,
        new = { editing = McpEditing.New(it) },
        retry = viewModel::load,
        row = McpRowActions(
            open = { row ->
                if (row.editable) {
                    editing = McpEditing.Server(row.key)
                } else {
                    viewModel.show(row.problem?.text ?: resources.getString(R.string.mcp_cant_edit))
                }
            },
            setOn = { row, on, agent ->
                val everywhere = agent != null || row.everywhere
                val id = when {
                    on && everywhere -> R.string.mcp_on_everywhere_toast
                    everywhere -> R.string.mcp_off_everywhere_toast
                    on -> R.string.mcp_on_here_toast
                    else -> R.string.mcp_off_here_toast
                }
                viewModel.setOn(row, on, agent, resources.getString(id, row.name))
            },
            copyJson = { row ->
                viewModel.copyJson(row, resources.getString(R.string.mcp_copied)) { json ->
                    scope.launch {
                        clipboard.setClipEntry(ClipEntry(ClipData.newPlainText("JSON", json)))
                    }
                }
            },
            remove = { confirm = McpConfirm.Remove(it) },
            problem = { problem = it }
        )
    )
    CommandsScaffold(
        title = stringResource(R.string.skills_switch_mcp),
        titleContent = title,
        leading = leading,
        onNewCommand = null,
        refreshing = refreshing,
        onRefresh = {
            scope.launch {
                refreshing = true
                viewModel.refresh()
                refreshing = false
            }
        },
        modifier = modifier,
        inSheet = inSheet,
        action = {
            GlassIconButton(
                icon = painterResource(DesignR.drawable.ic_add),
                contentDescription = stringResource(R.string.mcp_new),
                onClick = {
                    val group = if (list?.hasProject == true) McpGroup.Project else McpGroup.Global
                    editing = McpEditing.New(group)
                },
                enabled = list != null && list.unsupported == null,
                iconSize = 30.dp
            )
        }
    ) {
        McpToastHost(state.toast, viewModel::dismissToast) {
            McpServersContent(state, actions)
        }
    }
    editing?.let { McpServerFormSheet(project, session, it, onDismiss = { editing = null }) }
    McpConfirmAlert(
        confirm = confirm,
        onConfirm = { c ->
            if (c is McpConfirm.Remove) {
                viewModel.remove(
                    c.row,
                    resources.getString(R.string.mcp_removed, c.row.name)
                )
            }
        },
        onDismiss = { confirm = null }
    )
    problem?.let { p ->
        LpmAlert(
            title = problemShort(p),
            message = p.text,
            buttons = listOf(AlertButton(stringResource(R.string.ok), AlertRole.Cancel)),
            onDismissRequest = { problem = null }
        )
    }
}

private val SwitchWidth = 230.dp
