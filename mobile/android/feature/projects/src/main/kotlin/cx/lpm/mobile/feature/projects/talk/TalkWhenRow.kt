package cx.lpm.mobile.feature.projects.talk

import android.text.format.DateFormat
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TimePicker
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.material3.rememberTimePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TalkPlan
import cx.lpm.mobile.core.model.TalkWhen
import cx.lpm.mobile.core.model.TalkWhenChoice
import cx.lpm.mobile.core.model.whenChoice
import cx.lpm.mobile.core.model.whenTakesDate
import cx.lpm.mobile.core.model.whenText
import cx.lpm.mobile.feature.projects.R
import java.time.Instant
import java.time.ZoneId
import java.time.ZoneOffset
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle

/**
 * When a plan runs (iOS `TalkWhenRow`): what the menu says, and once a time is set, the
 * pickers for it. A daily or weekday plan picks its clock alone.
 */
@Composable
internal fun TalkWhenRow(plan: TalkPlan, part: Int?, running: Boolean, actions: TalkPlanActions) {
    val setAt = { at: Long -> actions.setAt(at, part) }
    val choices = TalkWhenChoice.choices(plan.kind).map { TalkChoice(it.name, it.title(plan.kind)) }
    TalkPlanRow(
        icon = painterResource(DesignR.drawable.ic_schedule),
        iconSize = 19.dp,
        title = stringResource(R.string.talk_when),
        change = {
            ChangeMenu(
                choices = choices,
                picked = plan.whenChoice.name,
                enabled = !running,
                onPick = { name -> actions.setWhen(TalkWhenChoice.valueOf(name), part) }
            )
        }
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Text(
                plan.whenText(System.currentTimeMillis()),
                style = TalkPlanValueStyle,
                color = LpmTheme.colors.label
            )
            if (plan.whenRun == TalkWhen.At && !running) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (plan.whenTakesDate) DateCapsule(plan.at, setAt)
                    TimeCapsule(plan.at, setAt)
                }
            }
        }
    }
}

/** A value in a gray capsule that opens its picker (iOS's compact `DatePicker`). */
@Composable
private fun Capsule(text: String, label: String, onClick: () -> Unit) {
    Text(
        text = text,
        style = LpmTheme.typography.body,
        color = LpmTheme.colors.label,
        modifier = Modifier
            .clip(CircleShape)
            .background(LpmTheme.colors.tertiarySystemFill)
            .clickableNoIndication(onClick = onClick, onClickLabel = label)
            .padding(horizontal = 12.dp, vertical = 7.dp)
    )
}

private fun local(at: Long): ZonedDateTime = Instant.ofEpochMilli(at).atZone(ZoneId.systemDefault())

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun DateCapsule(at: Long, onChange: (Long) -> Unit) {
    val time = local(at)
    var picking by remember { mutableStateOf(false) }
    Capsule(
        text = time.format(DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)),
        label = stringResource(R.string.talk_pick_date),
        onClick = { picking = true }
    )
    if (!picking) return
    val picker = rememberDatePickerState(
        initialSelectedDateMillis = time.toLocalDate().atStartOfDay(
            ZoneOffset.UTC
        ).toInstant().toEpochMilli()
    )
    DatePickerDialog(
        onDismissRequest = { picking = false },
        confirmButton = {
            TextButton(onClick = {
                picking = false
                picker.selectedDateMillis?.let { picked ->
                    val day = Instant.ofEpochMilli(picked).atZone(ZoneOffset.UTC).toLocalDate()
                    onChange(time.with(day).toInstant().toEpochMilli())
                }
            }) { Text(stringResource(R.string.ok)) }
        },
        dismissButton = {
            TextButton(onClick = { picking = false }) { Text(stringResource(R.string.cancel)) }
        }
    ) { DatePicker(state = picker) }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TimeCapsule(at: Long, onChange: (Long) -> Unit) {
    val time = local(at)
    var picking by remember { mutableStateOf(false) }
    Capsule(
        text = time.format(DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)),
        label = stringResource(R.string.talk_pick_time),
        onClick = { picking = true }
    )
    if (!picking) return
    val picker = rememberTimePickerState(
        initialHour = time.hour,
        initialMinute = time.minute,
        is24Hour = DateFormat.is24HourFormat(LocalContext.current)
    )
    AlertDialog(
        onDismissRequest = { picking = false },
        confirmButton = {
            TextButton(onClick = {
                picking = false
                onChange(
                    time.withHour(picker.hour).withMinute(picker.minute).toInstant().toEpochMilli()
                )
            }) { Text(stringResource(R.string.ok)) }
        },
        dismissButton = {
            TextButton(onClick = { picking = false }) { Text(stringResource(R.string.cancel)) }
        },
        text = { TimePicker(state = picker) }
    )
}
