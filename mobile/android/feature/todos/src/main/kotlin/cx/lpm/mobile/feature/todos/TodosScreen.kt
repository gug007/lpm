package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBars
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.material3.pulltorefresh.PullToRefreshBox
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.hilt.lifecycle.viewmodel.compose.hiltViewModel
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.AlertButton
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.LocalTabBarRoom
import cx.lpm.mobile.core.designsystem.component.LpmAlert
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.underTabBar
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoScope
import cx.lpm.mobile.core.navigation.TodosKey
import cx.lpm.mobile.core.ui.HapticEffect
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.tickingNow
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

@Composable
fun TodosRoute(
    key: TodosKey,
    onBack: (() -> Unit)?,
    onOpenTab: (project: String, terminalId: String) -> Unit,
    onOpenFile: (path: String) -> Unit,
    onOpenChanges: (project: String) -> Unit,
    modifier: Modifier = Modifier,
    leading: (@Composable () -> Unit)? = null,
    windowInsets: WindowInsets = WindowInsets.statusBars,
    viewModel: TodosViewModel = hiltViewModel<TodosViewModel, TodosViewModel.Factory>(
        creationCallback = { it.create(key) }
    )
) {
    val state by viewModel.uiState.collectAsStateWithLifecycle()
    DisposableEffect(viewModel) {
        viewModel.open()
        onDispose {}
    }
    HapticEffect(state.feedback)
    val media = rememberTodoMedia(viewModel, onOpenFile)
    TodosScreen(
        state = state,
        onBack = onBack,
        actions = todosActions(viewModel, onOpenTab, onOpenChanges, media),
        modifier = modifier,
        leading = leading,
        windowInsets = windowInsets
    )
}

/** What the screen's controls do. */
class TodosActions(
    val refresh: () -> Unit = {},
    val setScope: (TodoScope) -> Unit = {},
    val add: (project: String, text: String, nextOn: String) -> Unit = { _, _, _ -> },
    val setDone: (Todo, Boolean) -> Unit = { _, _ -> },
    val setNextOn: (Todo, day: String) -> Unit = { _, _ -> },
    val setProject: (Todo, project: String) -> Unit = { _, _ -> },
    val remove: (Todo) -> Unit = {},
    val undoRemove: () -> Unit = {},
    val moveToTop: (Todo) -> Unit = {},
    val run: (Todo, agent: String, place: String) -> Unit = { _, _, _ -> },
    val runInOpenTab: (Todo, tab: String, send: Boolean) -> Unit = { _, _, _ -> },
    val loadTabs: (project: String) -> Unit = {},
    val openTab: (project: String, terminalId: String) -> Unit = { _, _ -> },
    val loadResult: (Todo) -> Unit = {},
    val openChanges: (project: String) -> Unit = {},
    val clearError: () -> Unit = {},
    val media: ConversationMediaActions = ConversationMediaActions()
)

internal fun todosActions(
    viewModel: TodosViewModel,
    openTab: (project: String, terminalId: String) -> Unit,
    openChanges: (project: String) -> Unit,
    media: ConversationMediaActions
) = TodosActions(
    refresh = viewModel::refresh,
    setScope = viewModel::setScope,
    add = viewModel::add,
    setDone = viewModel::setDone,
    setNextOn = viewModel::setNextOn,
    setProject = viewModel::setProject,
    remove = viewModel::remove,
    undoRemove = viewModel::undoRemove,
    moveToTop = viewModel::moveToTop,
    run = viewModel::run,
    runInOpenTab = viewModel::runInOpenTab,
    loadTabs = viewModel::loadTabs,
    openTab = openTab,
    loadResult = viewModel::loadResult,
    openChanges = openChanges,
    clearError = viewModel::clearError,
    media = media
)

/**
 * The Mac's to-dos (iOS `TodosScreen`), the desktop's To-dos page: what needs your
 * answer or your review, what's running, then what's next and later, each with its project, and one
 * project's at a tap of its chip. Pick one to run it with an agent on the Mac. The To-dos
 * tab's own has no [onBack], and a sheet's has its own button there, [leading].
 */
@Composable
fun TodosScreen(
    state: TodosUiState,
    onBack: (() -> Unit)?,
    actions: TodosActions,
    modifier: Modifier = Modifier,
    leading: (@Composable () -> Unit)? = null,
    windowInsets: WindowInsets = WindowInsets.statusBars
) {
    var adding by remember { mutableStateOf(false) }
    var opened by remember { mutableStateOf<String?>(null) }
    var showDone by remember { mutableStateOf(false) }
    var refreshing by remember { mutableStateOf(false) }
    val now = tickingNow(periodMs = MINUTE_MS)
    val scope = rememberCoroutineScope()
    val rowActions = TodoRowActions(
        open = { opened = it.id },
        tick = { actions.setDone(it, it.status != Todo.Status.Done) },
        remove = actions.remove,
        moveToTop = actions.moveToTop
    )
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemGroupedBackground)
    ) {
        LpmTopBar(
            title = stringResource(R.string.todos_title),
            leading = onBack?.let { back ->
                {
                    GlassIconButton(
                        icon = painterResource(DesignR.drawable.ic_arrow_back_ios_new),
                        contentDescription = stringResource(R.string.todos_back),
                        onClick = back
                    )
                }
            } ?: leading?.let { button -> { button() } },
            trailing = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_add),
                    contentDescription = stringResource(R.string.todos_new),
                    onClick = { adding = true }
                )
            },
            windowInsets = windowInsets
        )
        PullToRefreshBox(
            isRefreshing = refreshing,
            onRefresh = {
                scope.launch {
                    refreshing = true
                    actions.refresh()
                    delay(REFRESH_MS)
                    refreshing = false
                }
            },
            modifier = Modifier.weight(1f)
        ) {
            when {
                !state.loaded -> Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    ActivityIndicator()
                }

                state.sections.isEmpty() && state.done.isEmpty() -> Column(Modifier.fillMaxSize()) {
                    Chips(state, actions.setScope)
                    EmptyState(
                        title = stringResource(
                            if (state.scope ==
                                TodoScope.All
                            ) {
                                R.string.todos_empty_all
                            } else {
                                R.string.todos_empty_here
                            }
                        ),
                        icon = painterResource(DesignR.drawable.ic_checklist),
                        description = stringResource(R.string.todos_empty_body),
                        action = stringResource(R.string.todos_new),
                        onAction = { adding = true },
                        modifier = Modifier.weight(1f)
                    )
                }

                else -> Column(
                    Modifier
                        .underTabBar()
                        .fillMaxSize()
                        .verticalScroll(rememberScrollState())
                        .padding(bottom = 24.dp + LocalTabBarRoom.current)
                ) {
                    Chips(state, actions.setScope)
                    state.sections.forEach { section ->
                        ListSection(header = section.label, headerStyle = ListHeaderStyle.Title) {
                            section.items.forEach { TodoRow(it, state, now, rowActions) }
                        }
                    }
                    if (state.done.isNotEmpty()) {
                        ListSection {
                            DoneToggle(state.done.size, showDone) { showDone = !showDone }
                            if (showDone) state.done.forEach { TodoRow(it, state, now, rowActions) }
                        }
                    }
                }
            }
            TodoUndoBar(
                state.removing,
                actions.undoRemove,
                Modifier
                    .align(Alignment.BottomCenter)
                    .padding(bottom = LocalTabBarRoom.current)
            )
        }
    }
    if (adding) {
        TodoNewSheet(
            state = state,
            project = (state.scope as? TodoScope.Project)?.name.orEmpty(),
            today = localDay(now),
            onSave = actions.add,
            onDismiss = { adding = false }
        )
    }
    OpenTodoSheet(opened, state, now, actions) { opened = null }
    state.error?.let { error ->
        LpmAlert(
            title = stringResource(R.string.todos_error_title),
            message = error,
            buttons = listOf(
                AlertButton(stringResource(R.string.todos_ok), onClick = actions.clearError)
            ),
            onDismissRequest = actions.clearError
        )
    }
}

@Composable
private fun Chips(state: TodosUiState, onScope: (TodoScope) -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(7.dp)
    ) {
        state.chips.forEach { chip ->
            val on = chip.scope == state.scope
            val colors = LpmTheme.colors
            val label = when (chip.scope) {
                TodoScope.All -> stringResource(R.string.todos_all)
                else -> chip.label
            }
            Row(
                Modifier
                    .height(30.dp)
                    .background(
                        if (on) colors.label else colors.secondarySystemGroupedBackground,
                        CircleShape
                    )
                    .semantics { selected = on }
                    .clickable(role = Role.Tab) { onScope(chip.scope) }
                    .padding(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(5.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    label,
                    style = LpmTheme.typography.subheadline,
                    color = if (on) colors.systemBackground else colors.label
                )
                Text(
                    "${chip.count}",
                    style = LpmTheme.typography.subheadline,
                    color = if (on) {
                        colors.systemBackground.copy(
                            alpha = 0.6f
                        )
                    } else {
                        colors.secondaryLabel
                    }
                )
            }
        }
    }
}

@Composable
private fun DoneToggle(count: Int, open: Boolean, onToggle: () -> Unit) {
    ListRow(
        onClick = onToggle,
        trailing = {
            DisclosureChevron(Modifier.rotate(if (open) 90f else 0f))
        }
    ) {
        Text(stringResource(R.string.todos_done_week, count), style = LpmTheme.typography.body)
    }
}

private const val REFRESH_MS = 600L
private const val MINUTE_MS = 60_000L
