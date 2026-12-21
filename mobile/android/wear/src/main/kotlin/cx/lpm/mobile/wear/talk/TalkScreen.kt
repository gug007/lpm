package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.CircularProgressIndicator
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.RoundList
import cx.lpm.mobile.wear.ui.TITLE_WIDTH
import cx.lpm.mobile.wear.ui.WearColors
import cx.lpm.mobile.wear.ui.edgeScaled
import cx.lpm.mobile.wear.written.WordsButton

/** Actions on the Talk screen. */
data class TalkActions(
    val makePlan: (String) -> Unit = {},
    val pick: () -> Unit = {},
    val run: () -> Unit = {},
    val sayItDifferently: () -> Unit = {},
    /** Done, under an answer: back to the list. */
    val done: () -> Unit = {}
)

/**
 * Talk on the watch (iOS `TalkView`): the words field and your recent sentences, then
 * the plan with its run button, and "Say it differently" to start over; or the answer
 * to a question, and Done.
 */
@Composable
fun TalkScreen(state: TalkUiState, actions: TalkActions, modifier: Modifier = Modifier) {
    val plan = state.plan
    RoundList(modifier) {
        item {
            ListHeader(Modifier.edgeScaled(this, TITLE_WIDTH)) {
                Text(stringResource(R.string.wear_talk))
            }
        }
        val answer = state.answer
        if (answer != null) {
            talkAnswerCard(answer)
            item {
                FilledTonalButton(
                    onClick = actions.done,
                    modifier = Modifier.fillMaxWidth().edgeScaled(this)
                ) { Text(stringResource(R.string.wear_talk_done)) }
            }
        } else if (plan != null) {
            talkPlanCard(plan, onPick = actions.pick)
            item {
                Button(
                    onClick = actions.run,
                    modifier = Modifier.fillMaxWidth().edgeScaled(this),
                    enabled = plan.canRun && !state.busy,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = WearColors.green,
                        contentColor = Color.Black
                    )
                ) { Text(plan.button) }
            }
            item {
                FilledTonalButton(
                    onClick = actions.sayItDifferently,
                    modifier = Modifier.fillMaxWidth().edgeScaled(this),
                    enabled = !state.busy
                ) { Text(stringResource(R.string.wear_talk_say_differently)) }
            }
        } else {
            item {
                WordsButton(
                    placeholder = stringResource(R.string.wear_talk_what),
                    onWords = actions.makePlan,
                    modifier = Modifier.edgeScaled(this),
                    enabled = !state.busy
                )
            }
            if (state.recents.isNotEmpty()) {
                talkRecents(state.recents, enabled = !state.busy, actions.makePlan)
            }
        }
        if (state.busy) {
            item {
                Column(
                    Modifier.fillMaxWidth().edgeScaled(this),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    CircularProgressIndicator(Modifier.size(24.dp))
                    Text(
                        stringResource(
                            if (plan ==
                                null
                            ) {
                                R.string.wear_talk_planning
                            } else {
                                R.string.wear_talk_sending
                            }
                        ),
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }
        state.problem?.let { problem ->
            item {
                Text(
                    problem,
                    modifier = Modifier.fillMaxWidth().edgeScaled(this),
                    color = WearColors.red,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center
                )
            }
        }
    }
}
