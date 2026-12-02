package cx.lpm.mobile.core.ui.diff

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.R

/** The per-file "+N −M", each only when nonzero. */
@Composable
fun DiffStat(added: Int, removed: Int, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val style = TextStyle(
        fontFamily = FontFamily.Monospace,
        fontSize = 12.sp,
        fontWeight = FontWeight.SemiBold
    )
    Row(modifier, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        if (added > 0) {
            Text(
                stringResource(R.string.ui_diff_added, added),
                style = style,
                color = colors.green,
                maxLines = 1
            )
        }
        if (removed > 0) {
            Text(
                stringResource(R.string.ui_diff_removed, removed),
                style = style,
                color = colors.red,
                maxLines = 1
            )
        }
    }
}
