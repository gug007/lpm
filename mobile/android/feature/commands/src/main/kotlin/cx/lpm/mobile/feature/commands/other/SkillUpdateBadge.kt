package cx.lpm.mobile.feature.commands.other

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import cx.lpm.mobile.core.designsystem.component.CapsuleTag
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.commands.R

@Composable
internal fun SkillUpdateBadge(modifier: Modifier = Modifier) {
    val tint = LpmTheme.colors.tint
    CapsuleTag(
        text = stringResource(R.string.commands_update_available),
        modifier = modifier,
        contentColor = tint,
        containerColor = tint.copy(alpha = 0.15f),
        textStyle = LpmTheme.typography.caption2.copy(fontWeight = FontWeight.SemiBold)
    )
}
