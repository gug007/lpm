package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.terminal.R

/** Copies with [onCopy], then shows a check for a moment. [label] says what it copies. */
@Composable
internal fun CopyFlashButton(
    label: String,
    onCopy: (CopyFlash) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    val colors = LpmTheme.colors
    val flash = rememberCopyFlash()
    Box(
        modifier
            .size(28.dp)
            .clickable(enabled = enabled, role = Role.Button) { onCopy(flash) },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            painter = painterResource(flash.icon),
            contentDescription = if (flash.copied) {
                stringResource(R.string.conversation_copied)
            } else {
                label
            },
            tint = if (flash.copied) colors.green else colors.secondaryLabel,
            modifier = Modifier.size(14.dp)
        )
    }
}
