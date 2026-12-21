package cx.lpm.mobile.wear.written

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.material3.CircularProgressIndicator
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.answer.AnswerOutcomeView
import cx.lpm.mobile.wear.answer.ItemLabel
import cx.lpm.mobile.wear.ui.RoundList
import cx.lpm.mobile.wear.ui.TITLE_WIDTH
import cx.lpm.mobile.wear.ui.WearColors
import cx.lpm.mobile.wear.ui.edgeScaled

/**
 * Words for a button that takes them, under what they answer (iOS `WrittenAnswerView`):
 * the words field, then chips that answer in a tap, your own recent answers first.
 */
@Composable
fun WrittenAnswerScreen(
    item: WatchItem,
    button: WatchButton,
    state: WrittenAnswerUiState,
    onSend: (String) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier
) {
    val done = state.done
    if (done != null) {
        AnswerOutcomeView(done, to = item.from, onDone = onDone, modifier = modifier)
        return
    }
    RoundList(modifier) {
        item {
            ListHeader(Modifier.edgeScaled(this, TITLE_WIDTH)) { Text(button.title, maxLines = 2) }
        }
        if (state.sending) item { CircularProgressIndicator(Modifier.size(24.dp)) }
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
        item {
            ItemLabel(
                item,
                Modifier.fillMaxWidth().edgeScaled(this),
                textAlign = TextAlign.Center
            )
        }
        if (item.headline.isNotEmpty()) {
            item {
                Text(
                    item.headline,
                    modifier = Modifier.fillMaxWidth().edgeScaled(this),
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodySmall,
                    textAlign = TextAlign.Center,
                    maxLines = 4,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        item {
            WordsButton(
                placeholder = button.placeholder.ifEmpty { stringResource(R.string.wear_answer) },
                onWords = onSend,
                modifier = Modifier.edgeScaled(this),
                enabled = !state.sending
            )
        }
        items(state.chips) { chip ->
            AnswerChip(
                chip,
                onClick = { onSend(chip.words) },
                modifier = Modifier.edgeScaled(this),
                enabled = !state.sending
            )
        }
    }
}
