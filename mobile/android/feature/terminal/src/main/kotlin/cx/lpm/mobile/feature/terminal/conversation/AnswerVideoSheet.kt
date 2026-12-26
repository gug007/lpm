package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.SegmentedControl
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.feature.terminal.R

/**
 * How good a video of an answer looks, for this one alone, and how far it goes, the last one
 * picked checked: a tap on that starts it. No [quality] where the Mac can't be asked for one.
 */
@Composable
internal fun AnswerVideoSheet(
    depth: AnswerVideoDepth,
    quality: VideoQuality?,
    onPick: (AnswerVideoDepth, VideoQuality?) -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState()
    val haptics = LocalHapticFeedback.current
    var picked by rememberSaveable { mutableStateOf(quality) }
    val colors = LpmTheme.colors
    ModalSheet(onDismissRequest = onDismiss, fullHeight = false, state = sheet, plain = true) {
        Column(
            Modifier
                .fillMaxWidth()
                .padding(start = 20.dp, end = 20.dp, top = 28.dp, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(16.dp)
        ) {
            Text(
                text = stringResource(R.string.conversation_video_sheet_title),
                style = LpmTheme.typography.headline,
                modifier = Modifier.semantics { heading() }
            )
            picked?.let { now ->
                SegmentedControl(
                    options = VideoQuality.entries.map { it.label },
                    selectedIndex = now.ordinal,
                    onSelect = { picked = VideoQuality.entries[it] }
                )
            }
            Column(
                Modifier
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.label.copy(alpha = 0.06f))
                    .selectableGroup()
            ) {
                AnswerVideoDepth.entries.forEachIndexed { i, option ->
                    if (i > 0) {
                        HorizontalDivider(Modifier.padding(start = 44.dp), 0.5.dp, colors.separator)
                    }
                    Choice(option, picked = option == depth) {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                        onPick(option, picked)
                        sheet.dismiss(onDismiss)
                    }
                }
            }
            Text(
                text = stringResource(
                    R.string.conversation_video_sheet_note,
                    (picked ?: VideoQuality.NORMAL).wait
                ),
                style = LpmTheme.typography.footnote,
                color = colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun Choice(option: AnswerVideoDepth, picked: Boolean, onClick: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .selectable(selected = picked, role = Role.RadioButton, onClick = onClick)
            .heightIn(min = 50.dp)
            .padding(horizontal = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (picked) {
            Icon(
                painter = painterResource(DesignR.drawable.ic_check),
                contentDescription = null,
                tint = agentPausedTint,
                modifier = Modifier.size(20.dp)
            )
        } else {
            Spacer(Modifier.width(20.dp))
        }
        Text(
            option.label,
            style = LpmTheme.typography.body,
            modifier = Modifier.weight(1f)
        )
        Text(
            option.length,
            style = LpmTheme.typography.body,
            color = LpmTheme.colors.secondaryLabel
        )
    }
}
