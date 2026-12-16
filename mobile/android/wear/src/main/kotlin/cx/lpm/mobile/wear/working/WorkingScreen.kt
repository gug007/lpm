package cx.lpm.mobile.wear.working

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchAge
import cx.lpm.mobile.core.watch.WatchWorking
import cx.lpm.mobile.wear.R

/**
 * The agents at work, the longest at it first: the project, the agent's tab and for how
 * long (iOS `WorkingView`).
 */
@Composable
fun WorkingScreen(working: WatchWorking?, now: Long, modifier: Modifier = Modifier) {
    val list = rememberTransformingLazyColumnState()
    ScreenScaffold(scrollState = list, modifier = modifier) { padding ->
        TransformingLazyColumn(state = list, contentPadding = padding) {
            item { ListHeader { Text(stringResource(R.string.wear_working)) } }
            items(working?.agents.orEmpty(), key = { it.id }) { WorkerRow(it, now) }
            val more = working?.more
            if (working == null || more != null) {
                item {
                    Text(
                        if (working == null || more == null) {
                            stringResource(R.string.wear_working_none)
                        } else {
                            moreLine(working, more, now)
                        },
                        modifier = Modifier.fillMaxWidth().padding(horizontal = 24.dp),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center
                    )
                }
            }
        }
    }
}

@Composable
private fun moreLine(working: WatchWorking, more: WatchWorking.More, now: Long): String {
    val named = working.agents.isNotEmpty()
    val line = pluralStringResource(
        if (named) R.plurals.wear_working_more else R.plurals.wear_working_unnamed,
        more.count,
        more.count
    )
    val ago = WatchAge.old(more.asOf, now) ?: return line
    return "$line ${stringResource(R.string.wear_as_of, ago)}."
}
