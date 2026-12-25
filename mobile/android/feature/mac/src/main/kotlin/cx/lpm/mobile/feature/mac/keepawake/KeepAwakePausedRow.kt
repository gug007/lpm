package cx.lpm.mobile.feature.mac.keepawake

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.mac.R

/** Keep awake is on, but the Mac can sleep: why (iOS `KeepAwakePausedRow`). */
@Composable
internal fun KeepAwakePausedRow(note: String) {
    val colors = LpmTheme.colors
    ListRow(leading = {
        Icon(
            painter = painterResource(DesignR.drawable.ic_coffee),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(22.dp)
        )
    }) {
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            Text(
                text = stringResource(R.string.keep_awake_paused),
                style = LpmTheme.typography.body.copy(fontWeight = FontWeight.SemiBold),
                color = colors.label
            )
            Text(text = note, style = LpmTheme.typography.subheadline, color = colors.orange)
        }
    }
}
