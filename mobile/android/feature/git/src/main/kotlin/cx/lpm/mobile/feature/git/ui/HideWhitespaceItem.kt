package cx.lpm.mobile.feature.git.ui

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.semantics.stateDescription
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.feature.git.R

/** "Hide Whitespace", checked while on: one choice for every diff. */
@Composable
internal fun ColumnScope.HideWhitespaceItem(on: Boolean, onToggle: () -> Unit) {
    val selected = stringResource(R.string.git_file_hide_whitespace_on)
    ContextMenuItem(
        title = stringResource(R.string.git_file_hide_whitespace),
        onClick = onToggle,
        modifier = Modifier.semantics { if (on) stateDescription = selected },
        icon = painterResource(DesignR.drawable.ic_format_paragraph),
        trailingIcon = if (on) painterResource(DesignR.drawable.ic_check) else null
    )
}
