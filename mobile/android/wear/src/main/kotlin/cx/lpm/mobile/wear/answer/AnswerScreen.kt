package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.ui.WearColors

/**
 * A notification opened from the list (iOS `AnswerView`): what it asks, then its buttons.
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
                Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    ItemLabel(item)
                    Text(item.headline, style = MaterialTheme.typography.titleSmall)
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
            item { AnswerButtons(item, state.pressed, onPress) }
        }
    }
}
