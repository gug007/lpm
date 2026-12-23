package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.TestReport

/**
 * The tests that failed (iOS `TestFailuresList`): each one's name, its place in the code
 * and what it said. [onOpen] opens a failure's file; null where the phone can't get to it.
 */
@Composable
internal fun TestFailuresList(
    report: TestReport,
    onOpen: ((TestReport.Failure) -> Unit)?,
    modifier: Modifier = Modifier
) {
    LazyColumn(
        modifier.fillMaxWidth(),
        contentPadding = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
    ) {
        itemsIndexed(report.failures) { i, failure ->
            Column {
                if (i > 0) HorizontalDivider(color = LpmTheme.colors.separator)
                TestFailureRow(failure, onOpen)
            }
        }
        if (report.failuresNote.isNotEmpty()) {
            item {
                Text(
                    report.failuresNote,
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel,
                    modifier = Modifier.padding(top = 4.dp)
                )
            }
        }
    }
}
