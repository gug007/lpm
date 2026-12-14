package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.CircularProgressIndicator
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.WearColors
import cx.lpm.mobile.wear.ui.stepIcon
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
    val list = rememberTransformingLazyColumnState()
    val plan = state.plan
    ScreenScaffold(scrollState = list, modifier = modifier) { padding ->
        TransformingLazyColumn(state = list, contentPadding = padding) {
            item { ListHeader { Text(stringResource(R.string.wear_talk)) } }
            val answer = state.answer
            if (answer != null) {
                item { TalkAnswerCard(answer) }
                item {
                    FilledTonalButton(onClick = actions.done, modifier = Modifier.fillMaxWidth()) {
                        Text(stringResource(R.string.wear_talk_done))
                    }
                }
            } else if (plan != null) {
                item { TalkPlanCard(plan, onPick = actions.pick) }
                item {
                    Button(
                        onClick = actions.run,
                        modifier = Modifier.fillMaxWidth(),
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
                        modifier = Modifier.fillMaxWidth(),
                        enabled = !state.busy
                    ) { Text(stringResource(R.string.wear_talk_say_differently)) }
                }
            } else {
                item {
                    WordsButton(
                        placeholder = stringResource(R.string.wear_talk_what),
                        onWords = actions.makePlan,
                        enabled = !state.busy
                    )
                }
                if (state.recents.isNotEmpty()) {
                    item {
                        Text(
                            stringResource(R.string.wear_recent),
                            modifier = Modifier.fillMaxWidth(),
                            color = MaterialTheme.colorScheme.onSurfaceVariant,
                            style = MaterialTheme.typography.bodySmall,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                    items(state.recents, key = { it.text }) { recent ->
                        FilledTonalButton(
                            onClick = { actions.makePlan(recent.text) },
                            modifier = Modifier.fillMaxWidth(),
                            enabled = !state.busy,
                            icon = {
                                Icon(
                                    painterResource(stepIcon(recent.icon)),
                                    contentDescription = null,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        ) { Text(recent.text, maxLines = 2, overflow = TextOverflow.Ellipsis) }
                    }
                }
            }
            if (state.busy) {
                item {
                    Column(
                        Modifier.fillMaxWidth(),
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
                        modifier = Modifier.fillMaxWidth(),
                        color = WearColors.red,
                        style = MaterialTheme.typography.bodySmall
                    )
                }
            }
        }
    }
}
