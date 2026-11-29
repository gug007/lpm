package cx.lpm.mobile.feature.projects.talk

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/**
 * The button at the leading end of the projects list's top bar that takes one spoken
 * or typed request (iOS `TalkButton`).
 */
@Composable
internal fun TalkButton(onClick: () -> Unit, modifier: Modifier = Modifier) {
    GlassIconButton(
        icon = painterResource(DesignR.drawable.ic_graphic_eq),
        contentDescription = stringResource(R.string.talk_button),
        onClick = onClick,
        modifier = modifier,
        tint = LpmTheme.colors.tint
    )
}
