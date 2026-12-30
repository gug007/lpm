package cx.lpm.mobile.core.ui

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
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.PlainListDefaults
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** "Shared with api", over a copy's notes or sessions: they are its original's. */
@Composable
fun SharedWithLine(text: String, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    Row(
        modifier
            .fillMaxWidth()
            .padding(
                horizontal = PlainListDefaults.RowPadding,
                vertical = PlainListDefaults.RowInset
            ),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_call_split),
            contentDescription = null,
            tint = colors.secondaryLabel,
            modifier = Modifier.size(16.dp)
        )
        Text(text = text, style = LpmTheme.typography.caption1, color = colors.secondaryLabel)
    }
}
