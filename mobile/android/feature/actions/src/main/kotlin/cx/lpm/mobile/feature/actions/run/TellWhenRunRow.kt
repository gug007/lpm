package cx.lpm.mobile.feature.actions.run

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LpmSwitch
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.R as UiR

/** "Tell Me When It Finishes" for an action running in the background, under its status. */
@Composable
internal fun TellWhenRunRow(
    armed: Boolean,
    onToggle: (Boolean) -> Unit,
    modifier: Modifier = Modifier
) {
    val title = stringResource(UiR.string.ui_tell_when)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_notifications),
            contentDescription = null,
            tint = LpmTheme.colors.label,
            modifier = Modifier.size(20.dp)
        )
        Text(
            text = title,
            style = LpmTheme.typography.subheadline,
            modifier = Modifier.weight(1f)
        )
        LpmSwitch(checked = armed, onCheckedChange = onToggle, contentDescription = title)
    }
}
