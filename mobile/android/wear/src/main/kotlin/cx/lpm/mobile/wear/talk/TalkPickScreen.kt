package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchOption
import cx.lpm.mobile.core.watch.WatchPick

/** The projects (or agents) a plan can go to, the likeliest first (iOS `TalkPickView`). */
@Composable
fun TalkPickScreen(pick: WatchPick, onPick: (WatchOption) -> Unit, modifier: Modifier = Modifier) {
    val list = rememberTransformingLazyColumnState()
    ScreenScaffold(scrollState = list, modifier = modifier) { padding ->
        TransformingLazyColumn(state = list, contentPadding = padding) {
            item { ListHeader { Text(pick.title) } }
            items(pick.options, key = { it.id }) { option ->
                FilledTonalButton(onClick = {
                    onPick(option)
                }, modifier = Modifier.fillMaxWidth()) {
                    Text(option.title)
                }
            }
        }
    }
}
