package cx.lpm.mobile.feature.terminal.conversation

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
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
import androidx.compose.ui.platform.LocalUriHandler
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ModalSheet
import cx.lpm.mobile.core.designsystem.component.PrimaryButton
import cx.lpm.mobile.core.designsystem.component.rememberModalSheetState
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AnswerVideoDepth
import cx.lpm.mobile.core.model.VideoQuality
import cx.lpm.mobile.core.ui.agentPausedTint
import cx.lpm.mobile.feature.terminal.R

/** The desktop's `videoLesson.ts`. */
private const val LESSON_URL = "https://www.youtube.com/watch?v=cMpDHIUvYr0"
private const val LESSON_LENGTH = "2:06"

/**
 * How far a video of an answer goes, the last one picked checked, and how good it looks, for
 * this one alone, then the button that starts it. No [quality] where the Mac can't be asked
 * for one.
 */
@Composable
internal fun AnswerVideoSheet(
    depth: AnswerVideoDepth,
    quality: VideoQuality?,
    onStart: (AnswerVideoDepth, VideoQuality?) -> Unit,
    onDismiss: () -> Unit
) {
    val sheet = rememberModalSheetState()
    val haptics = LocalHapticFeedback.current
    val uriHandler = LocalUriHandler.current
    var goes by rememberSaveable { mutableStateOf(depth) }
    var looks by rememberSaveable { mutableStateOf(quality) }
    val tap = { haptics.performHapticFeedback(HapticFeedbackType.ContextClick) }
    ModalSheet(onDismissRequest = onDismiss, fullHeight = false, state = sheet, plain = true) {
        Column(
            Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(start = 20.dp, end = 20.dp, top = 28.dp, bottom = 12.dp),
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            Title(onLesson = { runCatching { uriHandler.openUri(LESSON_URL) } })
            Depths(goes) {
                tap()
                goes = it
            }
            looks?.let { now ->
                VideoQualityPicker(now) {
                    tap()
                    looks = it
                }
            }
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                PrimaryButton(
                    text = stringResource(R.string.conversation_video_sheet_start, goes.length),
                    onClick = {
                        tap()
                        onStart(goes, looks)
                        sheet.dismiss(onDismiss)
                    }
                )
                Text(
                    text = stringResource(R.string.conversation_video_sheet_note),
                    style = LpmTheme.typography.footnote,
                    color = LpmTheme.colors.secondaryLabel,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.fillMaxWidth()
                )
            }
        }
    }
}

@Composable
private fun Title(onLesson: () -> Unit) {
    val lesson = stringResource(R.string.conversation_video_lesson_label, LESSON_LENGTH)
    FlowRow(
        Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        itemVerticalAlignment = Alignment.CenterVertically
    ) {
        Text(
            text = stringResource(R.string.conversation_video_sheet_title),
            style = LpmTheme.typography.headline,
            modifier = Modifier.padding(end = 8.dp).semantics { heading() }
        )
        LinkButton(
            text = stringResource(R.string.conversation_video_lesson, LESSON_LENGTH),
            onClick = onLesson,
            modifier = Modifier.semantics { contentDescription = lesson },
            color = agentPausedTint,
            textStyle = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.Medium),
            trailingIcon = painterResource(DesignR.drawable.ic_arrow_outward),
            iconSize = 12.dp
        )
    }
}

@Composable
private fun Depths(picked: AnswerVideoDepth, onPick: (AnswerVideoDepth) -> Unit) {
    val colors = LpmTheme.colors
    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
        Text(
            stringResource(R.string.conversation_video_sheet_depth),
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
            color = colors.secondaryLabel
        )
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
                Choice(option, picked = option == picked) { onPick(option) }
            }
        }
    }
}

@Composable
private fun Choice(option: AnswerVideoDepth, picked: Boolean, onClick: () -> Unit) {
    val colors = LpmTheme.colors
    Row(
        Modifier
            .fillMaxWidth()
            .selectable(selected = picked, role = Role.RadioButton, onClick = onClick)
            .heightIn(min = 50.dp)
            .padding(horizontal = 14.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Box(
            Modifier
                .padding(horizontal = 1.dp)
                .size(18.dp)
                .border(
                    width = if (picked) 6.dp else 1.5.dp,
                    color = if (picked) agentPausedTint else colors.secondaryLabel,
                    shape = CircleShape
                )
        )
        Text(
            option.label,
            style = LpmTheme.typography.body.copy(
                fontWeight = if (picked) FontWeight.SemiBold else FontWeight.Normal
            ),
            modifier = Modifier.weight(1f)
        )
        Text(option.length, style = LpmTheme.typography.body, color = colors.secondaryLabel)
    }
}
