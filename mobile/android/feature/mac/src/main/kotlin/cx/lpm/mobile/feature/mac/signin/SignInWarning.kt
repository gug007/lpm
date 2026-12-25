package cx.lpm.mobile.feature.mac.signin

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** iOS `Label(text, systemImage: "exclamationmark.triangle")` in orange footnote. */
@Composable
internal fun SignInWarning(text: String) {
    val color = LpmTheme.colors.orange
    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Icon(
            painterResource(DesignR.drawable.ic_warning),
            contentDescription = null,
            tint = color,
            modifier = Modifier.padding(top = 1.dp).size(15.dp)
        )
        Text(text, style = LpmTheme.typography.footnote, color = color)
    }
}
