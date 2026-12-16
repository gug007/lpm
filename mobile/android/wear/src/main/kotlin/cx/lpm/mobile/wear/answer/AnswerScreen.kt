package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.WearColors

/**
 * An item opened from the list (iOS `AnswerView`): what it asks, then its buttons.
 * A press goes to the Mac through the phone; then a moment of "Sent", or why not.
 */
@Composable
fun AnswerScreen(
    item: WatchItem,
    state: AnswerUiState,
    onPress: (WatchButton) -> Unit,
    onDone: () -> Unit,
    modifier: Modifier = Modifier
) {
    val done = state.done
    if (done != null) {
        AnswerOutcomeView(done, to = item.from, onDone = onDone, modifier = modifier)
        return
    }
    val list = rememberTransformingLazyColumnState()
    ScreenScaffold(scrollState = list, modifier = modifier) { padding ->
        TransformingLazyColumn(state = list, contentPadding = padding) {
            item {
                // Centered: the top of a round screen is too narrow for text from the left edge.
                Column(
                    Modifier.fillMaxWidth(),
                    verticalArrangement = Arrangement.spacedBy(8.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    ItemLabel(
                        item,
                        Modifier.padding(horizontal = 24.dp),
                        textAlign = TextAlign.Center
                    )
                    Text(
                        item.headline,
                        style = MaterialTheme.typography.titleSmall,
                        textAlign = TextAlign.Center
                    )
                    if (item.details.isNotEmpty()) ItemDetails(item)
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
            item {
                if (item.buttons.isEmpty()) {
                    Text(
                        stringResource(R.string.wear_answer_on_phone),
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center
                    )
                } else {
                    AnswerButtons(item, state.pressed, onPress)
                }
            }
        }
    }
}
