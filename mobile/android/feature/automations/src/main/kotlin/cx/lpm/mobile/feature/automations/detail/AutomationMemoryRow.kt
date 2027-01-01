package cx.lpm.mobile.feature.automations.detail

import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R as AutomationsR

/** Under the task: its runs build on earlier ones, and the way to what they wrote down. */
@Composable
fun AutomationMemoryRow(memory: MemoryUi, onOpen: (String) -> Unit, modifier: Modifier = Modifier) {
    ListRow(
        modifier = modifier,
        onClick = memory.session?.let { { onOpen(it) } },
        leading = {
            Icon(
                painter = painterResource(R.drawable.ic_psychology),
                contentDescription = null,
                tint = LpmTheme.colors.cyan,
                modifier = Modifier.size(20.dp)
            )
        },
        trailing = memory.session?.let { { DisclosureChevron() } }
    ) {
        Column(Modifier.weight(1f)) {
            Text(
                text = stringResource(AutomationsR.string.detail_remembers),
                style = LpmTheme.typography.body
            )
            Text(
                text = memory.saved,
                style = LpmTheme.typography.footnote,
                color = LpmTheme.colors.secondaryLabel
            )
        }
    }
}
