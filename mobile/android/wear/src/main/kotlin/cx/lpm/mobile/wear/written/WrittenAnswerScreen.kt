package cx.lpm.mobile.wear.written

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.CircularProgressIndicator
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.answer.AnswerOutcomeView
import cx.lpm.mobile.wear.answer.ItemLabel
import cx.lpm.mobile.wear.ui.WearColors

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
    val list = rememberTransformingLazyColumnState()
    val recent = stringResource(R.string.wear_recent)
    ScreenScaffold(scrollState = list, modifier = modifier) { padding ->
        TransformingLazyColumn(state = list, contentPadding = padding) {
            item { ListHeader { Text(button.title, maxLines = 2) } }
            if (state.sending) item { CircularProgressIndicator(Modifier.size(24.dp)) }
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
            item { ItemLabel(item, Modifier.fillMaxWidth()) }
            if (item.headline.isNotEmpty()) {
                item {
                    Text(
                        item.headline,
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                        maxLines = 4,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            item {
                WordsButton(
                    placeholder = button.placeholder.ifEmpty {
                        stringResource(R.string.wear_answer)
                    },
                    onWords = onSend,
                    enabled = !state.sending
                )
            }
            item {
                FlowRow(
                    Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    state.chips.forEach { chip ->
                        Row(
                            Modifier
                                .background(WearColors.chip, CircleShape)
                                .clickable(enabled = !state.sending, role = Role.Button) {
                                    onSend(chip.words)
                                }
                                .padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            if (chip.recent) {
                                Icon(
                                    painterResource(R.drawable.ic_schedule),
                                    contentDescription = recent,
                                    modifier = Modifier
                                        .padding(end = 4.dp)
                                        .size(14.dp)
                                )
                            }
                            Text(chip.words, style = MaterialTheme.typography.bodySmall)
                        }
                    }
                }
            }
        }
    }
}
