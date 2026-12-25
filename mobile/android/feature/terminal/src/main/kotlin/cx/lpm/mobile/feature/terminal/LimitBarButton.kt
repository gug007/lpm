package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme

/**
 * One way on from the limit bar, the width of it (iOS `LimitBarButton`): filled for the
 * main one, [plain] for one beside it.
 */
@Composable
internal fun LimitBarButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    plain: Boolean = false,
    enabled: Boolean = true
) {
    val colors = LpmTheme.colors
    Text(
        text = text,
        style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
        color = if (plain) colors.label else colors.systemBackground,
        textAlign = TextAlign.Center,
        modifier = modifier
            .fillMaxWidth()
            .alpha(if (enabled) 1f else 0.5f)
            .clip(RoundedCornerShape(10.dp))
            .background(if (plain) colors.label.copy(alpha = 0.08f) else colors.label)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(vertical = 9.dp)
    )
}
