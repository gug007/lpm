package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/** Above a conversation's oldest entry shown, while there are earlier ones to load. */
@Composable
internal fun ShowEarlier(
    loading: Boolean,
    enabled: Boolean,
    onLoad: () -> Unit,
    modifier: Modifier = Modifier
) {
    Box(modifier, contentAlignment = Alignment.Center) {
        CapsuleButton(
            text = stringResource(R.string.conversation_show_earlier),
            onClick = onLoad,
            enabled = !loading && enabled,
            color = LpmTheme.colors.label,
            leading = if (loading) {
                { ActivityIndicator(size = ActivityIndicatorSize.Small) }
            } else {
                null
            }
        )
    }
}
