package cx.lpm.mobile.core.designsystem.component

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R

@Composable
internal fun SidebarButton(toggle: SidebarToggle, modifier: Modifier = Modifier) {
    GlassIconButton(
        icon = painterResource(R.drawable.ic_sidebar),
        contentDescription = stringResource(
            if (toggle.hidden) R.string.sidebar_show else R.string.sidebar_hide
        ),
        onClick = toggle.onToggle,
        modifier = modifier
    )
}
