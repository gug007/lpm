package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.selected
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ListDefaults
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** The days a weekly automation runs on, one tap each; a picked day fills with the tint. */
@Composable
internal fun WeekdayRow(days: List<String>, onToggle: (String) -> Unit) {
    val colors = LpmTheme.colors
    Row(
        Modifier
            .fillMaxWidth()
            .padding(horizontal = ListDefaults.RowPadding, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterHorizontally)
    ) {
        for (day in WEEKDAYS) {
            val on = day in days
            val name = DAY_NAME.getValue(day)
            Box(
                Modifier
                    .size(34.dp)
                    .background(if (on) colors.tint else colors.secondarySystemFill, CircleShape)
                    .semantics {
                        selected = on
                        contentDescription = name
                    }
                    .clickableNoIndication(onClick = { onToggle(day) }),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = name.take(1),
                    style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = if (on) Color.White else colors.label,
                    modifier = Modifier.clearAndSetSemantics {}
                )
            }
        }
    }
}

private val DAY_NAME = mapOf(
    "mon" to "Monday",
    "tue" to "Tuesday",
    "wed" to "Wednesday",
    "thu" to "Thursday",
    "fri" to "Friday",
    "sat" to "Saturday",
    "sun" to "Sunday"
)
