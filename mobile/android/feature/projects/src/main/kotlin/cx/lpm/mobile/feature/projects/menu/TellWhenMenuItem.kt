package cx.lpm.mobile.feature.projects.menu

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.ui.R as UiR

/** The command running in the terminal the menu sits over. */
class TellWhenChoice(
    /** "npm test", or empty when the shell doesn't say. */
    val name: String,
    /** The Mac will tell when it ends. */
    val armed: Boolean,
    val onToggle: () -> Unit
)

/** "Tell Me When It Finishes", ticked while the Mac will (iOS `TellWhenMenuItem`). */
@Composable
fun ColumnScope.TellWhenMenuItem(choice: TellWhenChoice) {
    ContextMenuItem(
        title = stringResource(UiR.string.ui_tell_when),
        onClick = choice.onToggle,
        icon = painterResource(R.drawable.ic_notifications),
        subtitle = choice.name.takeIf { it.isNotEmpty() },
        trailingIcon = if (choice.armed) painterResource(R.drawable.ic_check) else null
    )
}
