package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.RoundList
import cx.lpm.mobile.wear.ui.TITLE_WIDTH
import cx.lpm.mobile.wear.ui.WearColors
import cx.lpm.mobile.wear.ui.edgeScaled

/**
 * An item opened from the list (iOS `AnswerView`): what it asks, then its buttons.
 * A press goes to the Mac through the phone; then a moment of "Sent", or why not. One
 * whose question [changed] meanwhile has nothing left to press.
 */
@Composable
fun AnswerScreen(
    item: WatchItem,
    state: AnswerUiState,
    changed: Boolean,
    onPress: (WatchButton) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier
) {
    val done = state.done
    if (done != null) {
        AnswerOutcomeView(done, to = item.from, onDone = onDone, modifier = modifier)
        return
    }
    RoundList(modifier) {
        // Centered: the top of a round screen is too narrow for text from the left edge.
        item {
            ItemLabel(
                item,
                Modifier.fillMaxWidth().edgeScaled(this, TITLE_WIDTH).padding(horizontal = 24.dp),
                textAlign = TextAlign.Center
            )
        }
        item {
            Text(
                item.headline,
                modifier = Modifier.fillMaxWidth().edgeScaled(this).padding(horizontal = 8.dp),
                style = MaterialTheme.typography.titleSmall,
                textAlign = TextAlign.Center
            )
        }
        if (item.details.isNotEmpty()) {
            item { ItemDetails(item, Modifier.edgeScaled(this)) }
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
        if (changed) {
            item {
                Text(
                    stringResource(R.string.wear_question_changed),
                    modifier = Modifier.fillMaxWidth().edgeScaled(this),
                    color = WearColors.red,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center
                )
            }
            item {
                FilledTonalButton(onClick = onDone, modifier = Modifier.edgeScaled(this)) {
                    Text(stringResource(R.string.wear_back_to_list))
                }
            }
        } else if (item.buttons.isEmpty()) {
            item {
                Text(
                    stringResource(R.string.wear_answer_on_phone),
                    modifier = Modifier.fillMaxWidth().edgeScaled(this),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center
                )
            }
        } else {
            answerButtons(item, state.pressed, onPress)
        }
    }
}
