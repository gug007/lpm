package cx.lpm.mobile.core.ui

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.painter.Painter
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.theme.ActionTint
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AccountLimit

/**
 * An account that can be picked in a menu. One that has reached a limit or is close to one
 * says so under its [subtitle], in the menu's gray as on iOS, whose menus color only a
 * row's icon: a warning in the limit's color, unless [icon] marks the row already.
 */
@Composable
fun ColumnScope.AccountMenuItem(
    title: String,
    limit: AccountLimit?,
    onClick: () -> Unit,
    subtitle: String? = null,
    subtitleLines: Int = 1,
    icon: Painter? = null,
    iconDescription: String? = null,
    enabled: Boolean = true
) {
    val warns = limit != null && icon == null
    ContextMenuItem(
        title = title,
        onClick = onClick,
        icon = if (warns) painterResource(DesignR.drawable.ic_warning_fill) else icon,
        iconDescription = if (warns) stringResource(R.string.ui_warning) else iconDescription,
        iconTint = limit?.takeIf { warns }?.tint,
        subtitle = listOfNotNull(subtitle, limit?.text).joinToString("\n").ifEmpty { null },
        subtitleLines = if (limit == null) subtitleLines else subtitleLines + LIMIT_LINES,
        enabled = enabled
    )
}

private val AccountLimit.tint: Color?
    @Composable @ReadOnlyComposable
    get() = ActionTint.of(if (hit) "red" else "amber")?.accent(LpmTheme.colors.isDark)

/** A limit's text takes a second line in a narrow menu. */
private const val LIMIT_LINES = 2
