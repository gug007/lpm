package cx.lpm.mobile.feature.todos

import androidx.annotation.StringRes
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoListing
import cx.lpm.mobile.core.model.todoRanFor
import cx.lpm.mobile.core.ui.providerMeta

/** How a run ended, after its agent's name in a row: "Claude hit a problem". */
@get:StringRes
internal val Todo.End.said: Int
    get() = when (this) {
        Todo.End.Finished -> R.string.todos_finished
        Todo.End.Stopped -> R.string.todos_stopped
        Todo.End.Error -> R.string.todos_problem
    }

internal val Todo.End.tint: Color
    @Composable @ReadOnlyComposable
    get() = when (this) {
        Todo.End.Finished -> LpmTheme.colors.tint
        Todo.End.Stopped -> LpmTheme.colors.orange
        Todo.End.Error -> LpmTheme.colors.red
    }

/**
 * What an agent did with a to-do: how its run ended, or which one did it, and when (iOS
 * `TodoRunLine`, the top of the desktop's TodoResultCard and TodoDoneCard).
 */
@Composable
internal fun TodoRunLine(todo: Todo, now: Long) {
    val colors = LpmTheme.colors
    val done = todo.status == Todo.Status.Done
    val well = done || todo.ended == Todo.End.Finished
    val icon = when {
        done -> DesignR.drawable.ic_check
        todo.ended == Todo.End.Finished -> DesignR.drawable.ic_check_circle_fill
        todo.ended == Todo.End.Stopped -> DesignR.drawable.ic_stop_circle
        else -> DesignR.drawable.ic_warning_fill
    }
    val words = when {
        done -> R.string.todo_did_it
        todo.ended == Todo.End.Stopped -> R.string.todo_was_stopped
        else -> todo.ended.said
    }
    val at = if (todo.endedAt > 0) todo.endedAt else todo.updatedAt
    val whenItWas = listOf(TodoListing.age(at, now), todoRanFor(todo.workedMs))
        .filter { it.isNotEmpty() }
        .joinToString(" · ")
    ListSection {
        Row(
            Modifier
                .fillMaxWidth()
                .semantics(mergeDescendants = true) {}
                .padding(16.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Icon(
                painter = painterResource(icon),
                contentDescription = null,
                tint = if (well) colors.green else todo.ended.tint,
                modifier = Modifier.size(18.dp)
            )
            Text(
                text = stringResource(words, providerMeta(todo.agent).short),
                style = LpmTheme.typography.subheadline,
                color = if (well) colors.label else todo.ended.tint,
                modifier = Modifier.weight(1f)
            )
            Text(
                text = whenItWas,
                style = LpmTheme.typography.subheadline,
                color = colors.secondaryLabel,
                maxLines = 1
            )
        }
    }
}
