package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.SwipeAction
import cx.lpm.mobile.core.designsystem.component.SwipeActionsBox
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.model.TodoScope
import cx.lpm.mobile.core.model.needsYou
import cx.lpm.mobile.core.model.waitingTab
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint

/** What a row's controls do. */
internal class TodoRowActions(
    val open: (Todo) -> Unit,
    val tick: (Todo) -> Unit,
    val remove: (Todo) -> Unit,
    val moveToTop: (Todo) -> Unit
)

/**
 * One to-do in the list (iOS `TodoRowView`): its box, its title, its project, how it
 * stands or the day it waits for, and Run while it waits in a project. Swiping ticks or
 * deletes it; a long press offers Move to Top, unless it waits for its day, and Delete.
 */
@Composable
internal fun TodoRow(todo: Todo, state: TodosUiState, now: Long, actions: TodoRowActions) {
    var menu by remember { mutableStateOf(false) }
    val done = todo.status == Todo.Status.Done
    val asks = todo.needsYou(state.asking)
    val swipeDone = SwipeAction(
        label = stringResource(if (done) R.string.todos_not_done else R.string.todos_swipe_done),
        icon = DesignR.drawable.ic_check,
        color = LpmTheme.colors.green
    ) { actions.tick(todo) }
    val swipeDelete = SwipeAction(
        label = stringResource(R.string.todos_delete),
        icon = DesignR.drawable.ic_delete,
        color = LpmTheme.colors.red
    ) { actions.remove(todo) }
    Box {
        SwipeActionsBox(
            leading = if (todo.status == Todo.Status.Running) emptyList() else listOf(swipeDone),
            trailing = listOf(swipeDelete)
        ) {
            ListRow(
                onClick = { actions.open(todo) },
                onLongClick = { menu = true },
                leading = {
                    if (asks) NeedsYouMark() else TodoMark(todo) { actions.tick(todo) }
                },
                trailing = if (todo.status == Todo.Status.Todo && todo.project.isNotEmpty()) {
                    { RunCircle { actions.open(todo) } }
                } else {
                    null
                }
            ) {
                Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    Text(
                        text = todo.title,
                        style = LpmTheme.typography.body,
                        color = if (done) LpmTheme.colors.secondaryLabel else LpmTheme.colors.label,
                        textDecoration = if (done) TextDecoration.LineThrough else null,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    MetaLine(todo, state, asks, now)
                }
            }
        }
        ContextMenu(expanded = menu, onDismissRequest = { menu = false }) {
            if (todo.status == Todo.Status.Todo && !todo.held) {
                ContextMenuItem(
                    title = stringResource(R.string.todos_move_top),
                    onClick = {
                        menu = false
                        actions.moveToTop(todo)
                    },
                    icon = painterResource(DesignR.drawable.ic_vertical_align_top)
                )
            }
            ContextMenuItem(
                title = stringResource(R.string.todos_delete),
                onClick = {
                    menu = false
                    actions.remove(todo)
                },
                icon = painterResource(DesignR.drawable.ic_delete),
                destructive = true
            )
        }
    }
}

@Composable
private fun MetaLine(todo: Todo, state: TodosUiState, asks: Boolean, now: Long) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (state.scope == TodoScope.All) {
            ProjectTag(todo, state, Modifier.weight(1f, fill = false))
        }
        val day = todoDayText(todo, localDay(now))
        if (day != null) TodoDayLabel(day) else StandingText(todo, asks, now)
    }
}

/** Who finished it, runs it or waits for an answer, or its age. */
@Composable
private fun StandingText(todo: Todo, asks: Boolean, now: Long) {
    val colors = LpmTheme.colors
    val agent = providerMeta(todo.agent).short
    val text = when (todo.status) {
        Todo.Status.Review -> stringResource(R.string.todos_finished, agent)

        Todo.Status.Running -> if (asks) {
            stringResource(R.string.todos_needs_you, agent)
        } else {
            stringResource(R.string.todos_agent_age, agent, TodoListing.age(todo.runAt, now))
        }

        Todo.Status.Done -> TodoListing.age(todo.doneAt, now)

        Todo.Status.Todo -> if (todo.waitingTab == null) {
            TodoListing.age(todo.createdAt, now)
        } else {
            stringResource(R.string.todos_waiting_in_tab)
        }
    }
    Text(
        text = text,
        style = LpmTheme.typography.footnote.let {
            if (asks) it.copy(fontWeight = FontWeight.SemiBold) else it
        },
        color = when {
            asks -> AgentState.NeedsYou.tint
            todo.status == Todo.Status.Review -> colors.tint
            else -> colors.secondaryLabel
        },
        maxLines = 1
    )
}

@Composable
private fun ProjectTag(todo: Todo, state: TodosUiState, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val shape = RoundedCornerShape(5.dp)
    val inbox = todo.project.isEmpty()
    Text(
        text = state.projectTitle(todo.project),
        style = LpmTheme.typography.caption1,
        maxLines = 1,
        overflow = TextOverflow.Ellipsis,
        modifier = modifier
            .then(
                if (inbox) {
                    Modifier.border(
                        BorderStroke(1.dp, colors.secondaryLabel.copy(alpha = 0.5f)),
                        shape
                    )
                } else {
                    Modifier.background(colors.tertiarySystemFill, shape)
                }
            )
            .padding(horizontal = 6.dp, vertical = 2.dp)
    )
}

/** In place of the box while the to-do's agent waits for an answer. */
@Composable
private fun NeedsYouMark() {
    Icon(
        painter = painterResource(DesignR.drawable.ic_notifications_fill),
        contentDescription = null,
        tint = AgentState.NeedsYou.tint,
        modifier = Modifier.size(22.dp)
    )
}

/** The to-do's box: ticked, waiting for review, or a spinner while it runs. */
@Composable
private fun TodoMark(todo: Todo, onTick: () -> Unit) {
    if (todo.status == Todo.Status.Running) {
        val running = stringResource(R.string.todos_running)
        Box(
            Modifier
                .size(22.dp)
                .semantics { contentDescription = running },
            contentAlignment = Alignment.Center
        ) {
            ActivityIndicator()
        }
        return
    }
    val done = todo.status == Todo.Status.Done
    val icon = when (todo.status) {
        Todo.Status.Done -> DesignR.drawable.ic_check_box_fill
        Todo.Status.Review -> DesignR.drawable.ic_select_check_box
        else -> DesignR.drawable.ic_check_box_outline_blank
    }
    Box(
        Modifier
            .minimumInteractiveComponentSize()
            .clickable(role = Role.Checkbox, onClick = onTick),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = stringResource(
                if (done) R.string.todos_not_done else R.string.todos_mark_done
            ),
            tint = if (todo.status == Todo.Status.Review) {
                LpmTheme.colors.tint
            } else {
                LpmTheme.colors.secondaryLabel
            },
            modifier = Modifier.size(22.dp)
        )
    }
}

@Composable
private fun RunCircle(onClick: () -> Unit) {
    Box(
        Modifier
            .minimumInteractiveComponentSize()
            .size(32.dp)
            .background(LpmTheme.colors.tertiarySystemFill, CircleShape)
            .clickable(role = Role.Button, onClick = onClick),
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_play_arrow_fill),
            contentDescription = stringResource(R.string.todos_run),
            tint = LpmTheme.colors.label,
            modifier = Modifier.size(14.dp)
        )
    }
}
