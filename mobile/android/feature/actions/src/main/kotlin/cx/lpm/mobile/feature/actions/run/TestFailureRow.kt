package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TestReport

@Composable
internal fun TestFailureRow(
    failure: TestReport.Failure,
    onOpen: ((TestReport.Failure) -> Unit)?,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val code = typography.caption1.copy(fontFamily = FontFamily.Monospace)
    val place = failure.place
    Column(
        modifier
            .fillMaxWidth()
            .padding(vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            SelectionContainer(Modifier.weight(1f).alignByBaseline()) {
                Text(
                    failure.name,
                    style = typography.subheadline.copy(fontWeight = FontWeight.Medium)
                )
            }
            if (failure.tag.isNotEmpty()) {
                Text(
                    failure.tag,
                    style = typography.caption1,
                    color = colors.secondaryLabel,
                    modifier = Modifier.alignByBaseline()
                )
            }
        }
        if (place.isNotEmpty() && onOpen != null) {
            LinkButton(
                text = place,
                onClick = { onOpen(failure) },
                color = colors.blue,
                textStyle = code,
                modifier = Modifier.padding(vertical = 6.dp)
            )
        } else if (place.isNotEmpty() && place != failure.name) {
            SelectionContainer { Text(place, style = code, color = colors.secondaryLabel) }
        }
        if (failure.message.isNotEmpty()) {
            SelectionContainer {
                Text(failure.message, style = code, color = colors.secondaryLabel)
            }
        }
    }
}
