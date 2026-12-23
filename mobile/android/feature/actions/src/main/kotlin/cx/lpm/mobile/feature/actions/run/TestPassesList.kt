package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TestReport

/** The tests that passed, or their files with how many each has (iOS `TestPassesList`). */
@Composable
internal fun TestPassesList(report: TestReport, modifier: Modifier = Modifier) {
    val style = LpmTheme.typography.subheadline
    LazyColumn(
        modifier.fillMaxWidth(),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        items(report.passes) { pass ->
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SelectionContainer(Modifier.weight(1f).alignByBaseline()) {
                    Text(pass.name, style = style)
                }
                pass.count?.let {
                    Text(
                        it.toString(),
                        style = style,
                        color = LpmTheme.colors.secondaryLabel,
                        modifier = Modifier.alignByBaseline()
                    )
                }
            }
        }
        if (report.passesNote.isNotEmpty()) {
            item {
                Text(
                    report.passesNote,
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
    }
}
