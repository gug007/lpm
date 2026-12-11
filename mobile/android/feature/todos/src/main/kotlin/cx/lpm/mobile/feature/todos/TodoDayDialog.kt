package cx.lpm.mobile.feature.todos

import androidx.compose.foundation.layout.padding
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.SelectableDates
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneOffset

/** "Pick a day…": a calendar of today and the days after it, opened on [day]. */
@OptIn(ExperimentalMaterial3Api::class)
@Composable
internal fun TodoDayDialog(
    day: LocalDate?,
    today: LocalDate,
    onPick: (LocalDate) -> Unit,
    onDismiss: () -> Unit
) {
    val picker = rememberDatePickerState(
        initialSelectedDateMillis = day?.takeIf { it >= today }?.pickerMillis(),
        initialDisplayedMonthMillis = maxOf(day ?: today, today).pickerMillis(),
        yearRange = today.year..DatePickerDefaults.YearRange.last,
        selectableDates = FromDay(today)
    )
    val picked = picker.selectedDateMillis?.let(::pickerDay)
    DatePickerDialog(
        onDismissRequest = onDismiss,
        confirmButton = {
            TextButton(onClick = { picked?.let(onPick) }, enabled = picked != null) {
                Text(stringResource(R.string.todo_day_ok))
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text(stringResource(R.string.todo_day_cancel)) }
        }
    ) {
        DatePicker(
            state = picker,
            title = {
                Text(
                    stringResource(R.string.todo_next_on),
                    Modifier.padding(start = 24.dp, end = 12.dp, top = 16.dp)
                )
            }
        )
    }
}

/** Material's picker counts a day as its midnight in UTC, whatever the phone's zone. */
internal fun LocalDate.pickerMillis(): Long =
    atStartOfDay(ZoneOffset.UTC).toInstant().toEpochMilli()

internal fun pickerDay(millis: Long): LocalDate =
    Instant.ofEpochMilli(millis).atZone(ZoneOffset.UTC).toLocalDate()

@OptIn(ExperimentalMaterial3Api::class)
internal class FromDay(private val first: LocalDate) : SelectableDates {
    override fun isSelectableDate(utcTimeMillis: Long): Boolean = pickerDay(utcTimeMillis) >= first

    override fun isSelectableYear(year: Int): Boolean = year >= first.year
}
