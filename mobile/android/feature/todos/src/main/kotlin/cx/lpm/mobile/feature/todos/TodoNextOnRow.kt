package cx.lpm.mobile.feature.todos

import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.PickerRow
import cx.lpm.mobile.core.designsystem.component.PickerSection
import cx.lpm.mobile.core.model.TodoDay
import cx.lpm.mobile.core.model.TodoDayChoice
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

private val sections = listOf<PickerSection<TodoDayChoice?>>(
    PickerSection(null, listOf(TodoDayChoice.AnyDay)),
    PickerSection(
        null,
        listOf(
            TodoDayChoice.Tomorrow,
            TodoDayChoice.Monday,
            TodoDayChoice.TwoWeeks,
            TodoDayChoice.Month
        )
    ),
    PickerSection(null, listOf(TodoDayChoice.Pick))
)

/**
 * The day a to-do waits for (iOS `TodoNextOnRow`): [day] is its `nextOn`, and [onPick]
 * takes the new one, "" for any day. [cameToday] is for one whose day was today, which
 * the Mac has already moved to the top.
 */
@Composable
internal fun TodoNextOnRow(
    day: String,
    today: LocalDate,
    onPick: (String) -> Unit,
    cameToday: Boolean = false
) {
    var picking by remember { mutableStateOf(false) }
    PickerRow(
        title = stringResource(R.string.todo_next_on),
        sections = sections,
        selected = TodoDayChoice.of(day, today).takeUnless { cameToday },
        onSelect = { choice ->
            if (choice == TodoDayChoice.Pick) {
                picking = true
            } else {
                onPick(choice?.day(today)?.toString().orEmpty())
            }
        },
        optionLabel = { it?.title.orEmpty() },
        optionDetail = { choice ->
            choice?.day(today)?.let { TodoDay.withWeekday(it.toString(), today) }
        },
        valueLabel = when {
            cameToday -> stringResource(R.string.todos_today)
            day.isEmpty() -> TodoDayChoice.AnyDay.title
            else -> TodoDay.withWeekday(day, today)
        }
    )
    if (picking) {
        TodoDayDialog(
            day = TodoDay.parse(day),
            today = today,
            onPick = {
                picking = false
                onPick(it.toString())
            },
            onDismiss = { picking = false }
        )
    }
}

/** The phone's calendar day at [millis]. */
internal fun localDay(millis: Long): LocalDate =
    Instant.ofEpochMilli(millis).atZone(ZoneId.systemDefault()).toLocalDate()
