package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ListHeaderStyle
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.SheetScaffold
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.ConversationMedia
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.ui.media.ConversationMediaActions
import cx.lpm.mobile.core.ui.media.ConversationMediaShots
import java.time.LocalDate

/** What the to-do's sheet does; [media] shows its images and opens one. */
internal class TodoSheetActions(
    val run: (agent: String, place: String) -> Unit,
    val setDone: (Boolean) -> Unit,
    val setNextOn: (day: String) -> Unit,
    val openTab: (project: String, terminalId: String) -> Unit,
    val media: ConversationMediaActions = ConversationMediaActions()
)

private val places = listOf("here", "copy", "worktree")

/**
 * One to-do, opened from the list (iOS `TodoSheet`): its prompt, and Run with the
 * agent and place picked — or, once it has run, its tab and Done.
 */
@Composable
internal fun TodoSheet(
    todo: Todo,
    state: TodosUiState,
    today: LocalDate,
    actions: TodoSheetActions,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState()
    val close: () -> Unit = { sheet.dismiss(onDismiss) }
    val agents = state.agents.orEmpty()
    var agent by remember { mutableStateOf("") }
    var place by remember { mutableStateOf(places.first()) }
    LaunchedEffect(agents.map { it.id }) {
        if (agents.none { it.id == agent }) agent = agents.firstOrNull()?.id ?: "claude"
    }
    val macName = state.macLabel
    val runnable = todo.status == Todo.Status.Todo && todo.project.isNotEmpty()
    ModalSheet(onDismissRequest = onDismiss, state = sheet) {
        SheetScaffold(
            title = stringResource(R.string.todo_title),
            onDone = close,
            doneLabel = stringResource(R.string.todo_done)
        ) {
            Column(
                Modifier
                    .weight(1f)
                    .verticalScroll(rememberScrollState())
            ) {
                ListSection {
                    Column(
                        Modifier
                            .fillMaxWidth()
                            .padding(16.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(todo.title, style = LpmTheme.typography.headline)
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                Modifier
                                    .size(7.dp)
                                    .background(
                                        if (state.ready) {
                                            LpmTheme.colors.green
                                        } else {
                                            LpmTheme.colors.secondaryLabel
                                        },
                                        CircleShape
                                    )
                            )
                            Text(
                                stringResource(
                                    R.string.todo_where_mac,
                                    state.projectTitle(todo.project),
                                    macName
                                ),
                                style = LpmTheme.typography.subheadline,
                                color = LpmTheme.colors.secondaryLabel
                            )
                        }
                        if (todo.detail.isNotEmpty()) {
                            Text(
                                todo.detail,
                                style = LpmTheme.typography.subheadline,
                                modifier = Modifier.padding(top = 4.dp)
                            )
                        }
                        val images = todo.images.distinct()
                            .map { ConversationMedia(it, ConversationMedia.Kind.Image) }
                        if (images.isNotEmpty()) {
                            ConversationMediaShots(
                                images,
                                actions.media,
                                Modifier.padding(top = 6.dp)
                            )
                        }
                    }
                }
                if (state.takesDay && todo.status == Todo.Status.Todo) {
                    ListSection {
                        TodoNextOnRow(
                            day = todo.nextOn,
                            today = today,
                            onPick = actions.setNextOn,
                            cameToday = todo.cameUpOn(today)
                        )
                    }
                }
                when {
                    runnable -> {
                        ListSection(
                            header = stringResource(R.string.todo_run_with),
                            headerStyle = ListHeaderStyle.Title
                        ) {
                            if (agents.isEmpty()) {
                                Box(
                                    Modifier
                                        .fillMaxWidth()
                                        .padding(16.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    ActivityIndicator()
                                }
                            } else {
                                PickerRow(
                                    title = stringResource(R.string.todo_agent),
                                    options = agents.map { it.id },
                                    selected = agent,
                                    onSelect = { agent = it },
                                    optionLabel = { id ->
                                        agents.firstOrNull { it.id == id }?.label ?: id
                                    }
                                )
                            }
                        }
                        ListSection(
                            header = stringResource(R.string.todo_where),
                            headerStyle = ListHeaderStyle.Title
                        ) {
                            SegmentedControl(
                                options = listOf(
                                    stringResource(R.string.todo_here),
                                    stringResource(R.string.todo_copy),
                                    stringResource(R.string.todo_worktree)
                                ),
                                selectedIndex = places.indexOf(place),
                                onSelect = { place = places[it] },
                                modifier = Modifier.padding(8.dp)
                            )
                        }
                    }

                    todo.status == Todo.Status.Todo -> ListSection {
                        Text(
                            stringResource(R.string.todo_no_project),
                            color = LpmTheme.colors.secondaryLabel,
                            modifier = Modifier.padding(16.dp)
                        )
                    }

                    else -> ListSection {
                        val ref = todo.tabRef
                        val ran = todo.status == Todo.Status.Running ||
                            todo.status == Todo.Status.Review
                        if (ref != null && ran) {
                            ListRow(onClick = { actions.openTab(ref.first, ref.second) }) {
                                Text(
                                    stringResource(R.string.todo_open_tab),
                                    color = LpmTheme.colors.tint
                                )
                            }
                        }
                        val done = todo.status == Todo.Status.Done
                        ListRow(onClick = {
                            actions.setDone(!done)
                            close()
                        }) {
                            Text(
                                stringResource(
                                    if (done) R.string.todos_not_done else R.string.todos_mark_done
                                ),
                                color = LpmTheme.colors.tint
                            )
                        }
                    }
                }
            }
            if (runnable) {
                ProminentButton(
                    text = stringResource(R.string.todo_run_on, macName),
                    onClick = {
                        actions.run(agent, place)
                        close()
                    },
                    icon = painterResource(DesignR.drawable.ic_play_arrow_fill),
                    enabled = agent.isNotEmpty() && state.ready,
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 10.dp)
                )
            }
        }
    }
}
