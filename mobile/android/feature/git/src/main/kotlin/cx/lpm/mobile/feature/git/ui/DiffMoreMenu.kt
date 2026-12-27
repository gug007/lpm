package cx.lpm.mobile.feature.git.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.feature.git.R

/** The "…" over one file's diff, with Hide Whitespace. */
@Composable
internal fun DiffMoreMenu(hidesWhitespace: Boolean, onToggleWhitespace: () -> Unit) {
    var open by remember { mutableStateOf(false) }
    Box {
        GlassIconButton(
            icon = painterResource(DesignR.drawable.ic_more_horiz),
            contentDescription = stringResource(R.string.git_diff_more),
            onClick = { open = true }
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            HideWhitespaceItem(hidesWhitespace, onToggleWhitespace)
        }
    }
}
