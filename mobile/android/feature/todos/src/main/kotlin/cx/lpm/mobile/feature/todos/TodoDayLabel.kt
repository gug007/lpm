package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Todo
import cx.lpm.mobile.core.model.TodoDay
import java.time.LocalDate

/** A to-do's day where its age would be; [spoken] is what TalkBack reads for it. */
internal data class TodoDayText(val text: String, val spoken: String)

/** The day [todo] waits for, "Today" once the Mac brought it up today, null for one that shows its age. */
@Composable
internal fun todoDayText(todo: Todo, today: LocalDate): TodoDayText? = when {
    todo.held -> TodoDayText(
        text = TodoDay.short(todo.nextOn, today),
        spoken = stringResource(R.string.todos_next_on, TodoDay.spoken(todo.nextOn, today))
    )

    todo.cameUpOn(today) -> TodoDayText(
        text = stringResource(R.string.todos_today),
        spoken = stringResource(R.string.todos_next_on_today)
    )

    else -> null
}

@Composable
internal fun TodoDayLabel(day: TodoDayText) {
    val color = LpmTheme.colors.secondaryLabel
    Row(
        Modifier.clearAndSetSemantics { contentDescription = day.spoken },
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_calendar_month),
            contentDescription = null,
            tint = color,
            modifier = Modifier.size(14.dp)
        )
        Text(day.text, style = LpmTheme.typography.footnote, color = color, maxLines = 1)
    }
}
