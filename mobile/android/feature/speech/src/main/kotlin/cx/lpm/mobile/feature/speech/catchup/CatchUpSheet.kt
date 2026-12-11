package cx.lpm.mobile.feature.speech.catchup

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.ime
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.union
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.EmptyState
import cx.lpm.mobile.core.designsystem.component.GlassIconButton
import cx.lpm.mobile.core.designsystem.component.LpmTopBar
import cx.lpm.mobile.core.designsystem.component.TopBarTitle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.dictation.FieldDictation
import cx.lpm.mobile.feature.speech.R
import cx.lpm.mobile.feature.speech.ui.SpeechTimeline

/** What the sheet's controls do. */
@Immutable
internal class CatchUpActions(
    val close: () -> Unit = {},
    val togglePlay: () -> Unit = {},
    val replay: () -> Unit = {},
    val skip: () -> Unit = {},
    val seek: (Double) -> Unit = {},
    val setDraft: (String) -> Unit = {},
    val cancelReply: () -> Unit = {},
    val send: () -> Unit = {}
)

/**
 * Catch up's player (iOS `CatchUpSheet`): the reply being read with the sentence the voice
 * is on, the controls, a reply by voice, and what comes next.
 */
@Composable
internal fun CatchUpSheet(
    state: CatchUpUiState,
    dictation: FieldDictation,
    actions: CatchUpActions,
    modifier: Modifier = Modifier
) {
    val run = state.run
    Column(
        modifier
            .fillMaxSize()
            .background(LpmTheme.colors.systemBackground)
            .windowInsetsPadding(WindowInsets.navigationBars.union(WindowInsets.ime))
    ) {
        LpmTopBar(
            modifier = Modifier.padding(top = 16.dp, bottom = 10.dp),
            windowInsets = WindowInsets(0),
            leading = {
                GlassIconButton(
                    icon = painterResource(DesignR.drawable.ic_close),
                    contentDescription = stringResource(R.string.catch_up_close),
                    onClick = actions.close
                )
            }
        ) {
            TopBarTitle(
                title = stringResource(R.string.catch_up_title),
                subtitle = stringResource(R.string.catch_up_place, run.index + 1, run.items.size)
                    .takeIf { run.items.isNotEmpty() }
            )
        }
        val item = run.current
        if (run.phase == CatchUpPhase.Finished) {
            Box(Modifier.weight(1f).fillMaxSize(), contentAlignment = Alignment.Center) {
                CaughtUp(run.leftSome, actions.close)
            }
        } else if (item != null) {
            Column(
                Modifier
                    .weight(1f)
                    .padding(start = 20.dp, end = 20.dp, top = 8.dp, bottom = 12.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                CatchUpHeading(item)
                CatchUpText(item, state.sentence, state.deviceNoun, Modifier.weight(1f))
                if (!run.replying) SpeechTimeline(state.speech, actions.seek)
                CatchUpControls(state, actions)
                CatchUpReply(state, dictation, actions)
                if (!run.replying) CatchUpNext(run.upNext, state.marksRead)
            }
        }
    }
}

@Composable
private fun CaughtUp(leftSome: Boolean, onDone: () -> Unit) {
    EmptyState(
        title = stringResource(R.string.catch_up_done_title),
        icon = painterResource(DesignR.drawable.ic_check_circle),
        description = if (leftSome) {
            {
                Text(
                    text = stringResource(R.string.catch_up_done_skipped),
                    style = LpmTheme.typography.body,
                    color = LpmTheme.colors.secondaryLabel,
                    textAlign = TextAlign.Center
                )
            }
        } else {
            null
        },
        actions = {
            CapsuleButton(
                text = stringResource(R.string.catch_up_done),
                onClick = onDone,
                prominent = true,
                textStyle = LpmTheme.typography.body
            )
        }
    )
}
