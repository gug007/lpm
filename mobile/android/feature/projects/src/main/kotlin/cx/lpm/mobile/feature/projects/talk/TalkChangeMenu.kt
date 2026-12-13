package cx.lpm.mobile.feature.projects.talk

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
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.feature.projects.R

/** "Change" over a menu of [choices], the one in the plan checked. */
@Composable
internal fun ChangeMenu(
    choices: List<TalkChoice>,
    picked: String,
    enabled: Boolean,
    onPick: (String) -> Unit
) {
    var open by remember { mutableStateOf(false) }
    Box {
        TalkPlanRowLabel(
            title = stringResource(R.string.talk_change),
            onClick = { open = true },
            enabled = enabled
        )
        ContextMenu(expanded = open, onDismissRequest = { open = false }) {
            TalkChoiceItems(choices, picked, onPick)
        }
    }
}

/** A menu's rows for [choices], the [picked] one checked (a SwiftUI `Picker` in a `Menu`). */
@Composable
internal fun TalkChoiceItems(choices: List<TalkChoice>, picked: String, onPick: (String) -> Unit) {
    choices.forEach { choice ->
        ContextMenuItem(
            title = choice.title,
            onClick = { onPick(choice.id) },
            icon = if (choice.id == picked) painterResource(DesignR.drawable.ic_check) else null,
            iconDescription = stringResource(R.string.auto_pull_selected)
        )
    }
}
