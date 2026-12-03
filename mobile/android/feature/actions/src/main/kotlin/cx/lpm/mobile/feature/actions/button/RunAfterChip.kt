package cx.lpm.mobile.feature.actions.button

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/** The desktop's amber, which a waiting action wears. */
internal object RunAfterAmber {
    private val tint = checkNotNull(ActionTint.of("amber"))

    @Composable
    fun text(): Color = tint.text(LpmTheme.colors.isDark)

    @Composable
    fun wash(): Color = tint.accent(LpmTheme.colors.isDark).copy(alpha = WASH)

    private const val WASH = 0.16f
}

/** What a button wears while it waits to run (iOS `RunAfterChip`): "after CI", in amber. */
@Composable
internal fun RunAfterChip(chip: String, modifier: Modifier = Modifier) {
    val amber = RunAfterAmber.text()
    Row(
        modifier
            .background(RunAfterAmber.wash(), RoundedCornerShape(5.dp))
            .padding(horizontal = 6.dp, vertical = 2.dp),
        horizontalArrangement = Arrangement.spacedBy(3.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(R.drawable.ic_schedule),
            contentDescription = null,
            tint = amber,
            modifier = Modifier.size(12.dp)
        )
        Text(
            chip,
            color = amber,
            style = LpmTheme.typography.caption2.copy(fontWeight = FontWeight.Medium),
            maxLines = 1
        )
    }
}
