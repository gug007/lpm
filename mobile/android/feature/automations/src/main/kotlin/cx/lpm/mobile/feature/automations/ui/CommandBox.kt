package cx.lpm.mobile.feature.automations.ui

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.WrappedLog
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * What a command printed, in fixed-width letters with its spaces and lines kept (iOS
 * `AutomationCommandBox`).
 */
@Composable
fun CommandBox(text: String, modifier: Modifier = Modifier) {
    val shape = RoundedCornerShape(12.dp)
    WrappedLog(
        text,
        modifier
            .fillMaxWidth()
            .clip(shape)
            .background(LpmTheme.colors.secondarySystemGroupedBackground)
            .border(1.dp, LpmTheme.colors.separator, shape)
            .padding(12.dp)
    )
}
