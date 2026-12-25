package cx.lpm.mobile.feature.automations.editor

import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** One of a list to pick from, ticked while it is picked. */
@Composable
internal fun CheckRow(title: String, checked: Boolean, onClick: () -> Unit) {
    ListRow(
        onClick = onClick,
        trailing = {
            if (checked) {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_check),
                    contentDescription = null,
                    tint = LpmTheme.colors.tint,
                    modifier = Modifier.size(22.dp)
                )
            }
        }
    ) {
        // A button's label takes the tint, as in an iOS form.
        Text(
            text = title,
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.tint,
            modifier = Modifier.weight(1f)
        )
    }
}
