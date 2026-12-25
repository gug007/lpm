package cx.lpm.mobile.feature.speech.catchup

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.input.KeyboardCapitalization
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.dictation.plusDictated
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.PlainTextField
import cx.lpm.mobile.core.designsystem.component.ProminentButton
import cx.lpm.mobile.core.designsystem.component.ProminentButtonSize
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.dictation.DictationCancelButton
import cx.lpm.mobile.core.ui.dictation.DictationGhostMic
import cx.lpm.mobile.core.ui.dictation.DictationPreview
import cx.lpm.mobile.core.ui.dictation.DictationStopButton
import cx.lpm.mobile.core.ui.dictation.DictationStrip
import cx.lpm.mobile.core.ui.dictation.FieldDictation
import cx.lpm.mobile.feature.speech.R

/**
 * A reply by voice to the one being read (iOS `CatchUpReply`): the button, the recorder,
 * then its words to fix or send.
 */
@Composable
internal fun CatchUpReply(
    state: CatchUpUiState,
    dictation: FieldDictation,
    actions: CatchUpActions
) {
    val run = state.run
    when (run.phase) {
        CatchUpPhase.Reading, CatchUpPhase.Gap -> if (run.canReply) {
            // A refused microphone leaves its notice here, with no take to show it in.
            if (dictation.stripShown && !dictation.active) {
                Recorder(run.draft, dictation)
            } else {
                ProminentButton(
                    text = stringResource(R.string.catch_up_reply),
                    onClick = dictation.start,
                    icon = painterResource(DesignR.drawable.ic_mic_fill),
                    shape = RoundedCornerShape(14.dp)
                )
            }
        }

        CatchUpPhase.Listening -> Recorder(run.draft, dictation)

        CatchUpPhase.Reviewing, CatchUpPhase.Sending -> Review(run, dictation, actions)

        CatchUpPhase.Finished -> Unit
    }
}

@Composable
private fun Card(content: @Composable ColumnScope.() -> Unit) = Column(
    Modifier
        .fillMaxWidth()
        .background(LpmTheme.colors.secondarySystemBackground, RoundedCornerShape(14.dp))
        .padding(start = 14.dp, end = 8.dp, top = 10.dp, bottom = 10.dp),
    verticalArrangement = Arrangement.spacedBy(8.dp),
    content = content
)

@Composable
private fun Recorder(draft: String, dictation: FieldDictation) {
    val colors = LpmTheme.colors
    val heard = dictation.heard
    val empty = heard.isEmpty() && draft.isBlank()
    Card {
        if (dictation.active || !empty) {
            DictationPreview(
                text = if (empty) {
                    stringResource(R.string.catch_up_listening)
                } else if (heard.isEmpty()) {
                    draft
                } else {
                    draft.plusDictated(heard)
                },
                style = LpmTheme.typography.body.copy(
                    color = if (empty) colors.secondaryLabel else colors.label
                ),
                maxHeight = 132.dp,
                modifier = Modifier.fillMaxWidth()
            )
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            DictationCancelButton(
                state = dictation.state,
                active = dictation.active,
                color = colors.secondaryLabel,
                onClick = dictation.cancel
            )
            DictationStrip(
                state = dictation.state,
                owner = dictation.owner,
                meter = dictation.meter,
                ink = colors.label,
                onRetry = dictation.start,
                onResend = dictation.resend,
                modifier = Modifier
                    .weight(1f)
                    .height(22.dp)
            )
            if (dictation.active) {
                DictationStopButton(
                    transcribing = dictation.state.isTranscribing,
                    glyph = Color.White,
                    onStop = dictation.stop
                )
            }
        }
    }
}

@Composable
private fun Review(run: CatchUpState, dictation: FieldDictation, actions: CatchUpActions) {
    val colors = LpmTheme.colors
    val focus = LocalFocusManager.current
    val sending = run.phase == CatchUpPhase.Sending
    Card {
        PlainTextField(
            value = run.draft,
            onValueChange = { if (!sending) actions.setDraft(it) },
            placeholder = stringResource(R.string.catch_up_reply_placeholder),
            keyboardOptions = KeyboardOptions(capitalization = KeyboardCapitalization.Sentences),
            maxLines = 6,
            modifier = Modifier.fillMaxWidth()
        )
        run.failure?.let {
            Text(text = it, style = LpmTheme.typography.footnote, color = colors.red)
        }
        Row(
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            LinkButton(
                text = stringResource(R.string.catch_up_cancel),
                onClick = actions.cancelReply,
                enabled = !sending,
                textStyle = LpmTheme.typography.body
            )
            Spacer(Modifier.weight(1f))
            DictationGhostMic(
                color = colors.secondaryLabel,
                onClick = {
                    focus.clearFocus()
                    dictation.start()
                },
                enabled = !sending
            )
            ProminentButton(
                text = stringResource(R.string.catch_up_send),
                onClick = {
                    focus.clearFocus()
                    actions.send()
                },
                busy = sending,
                enabled = run.hasDraft && !sending,
                size = ProminentButtonSize.Regular,
                modifier = Modifier.width(96.dp)
            )
        }
    }
}
