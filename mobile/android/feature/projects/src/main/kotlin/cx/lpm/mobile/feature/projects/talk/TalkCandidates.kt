package cx.lpm.mobile.feature.projects.talk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ContextMenu
import cx.lpm.mobile.feature.projects.R

/** The projects a sentence could have meant (iOS `TalkCandidates`), a tap each, and the rest behind Other…. */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun TalkCandidates(
    candidates: List<String>,
    state: TalkUiState,
    enabled: Boolean,
    onPick: (String) -> Unit
) {
    val haptics = LocalHapticFeedback.current
    var other by remember { mutableStateOf(false) }
    FlowRow(
        Modifier.padding(top = 4.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        candidates.take(SHOWN).forEach { name ->
            CapsuleButton(
                text = state.projectTitle(name),
                onClick = {
                    haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                    onPick(name)
                },
                enabled = enabled
            )
        }
        Box {
            CapsuleButton(
                text = stringResource(R.string.talk_other),
                onClick = { other = true },
                enabled = enabled
            )
            ContextMenu(expanded = other, onDismissRequest = { other = false }) {
                TalkChoiceItems(state.projectChoices(candidates), picked = "", onPick = onPick)
            }
        }
    }
}

private const val SHOWN = 3
