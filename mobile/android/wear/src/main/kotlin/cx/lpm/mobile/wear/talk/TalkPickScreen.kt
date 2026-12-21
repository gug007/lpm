package cx.lpm.mobile.wear.talk

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchOption
import cx.lpm.mobile.core.watch.WatchPick
import cx.lpm.mobile.wear.ui.RoundList
import cx.lpm.mobile.wear.ui.TITLE_WIDTH
import cx.lpm.mobile.wear.ui.edgeScaled

/** The projects (or agents) a plan can go to, the likeliest first (iOS `TalkPickView`). */
@Composable
fun TalkPickScreen(pick: WatchPick, onPick: (WatchOption) -> Unit, modifier: Modifier = Modifier) {
    RoundList(modifier) {
        item {
            ListHeader(Modifier.edgeScaled(this, TITLE_WIDTH)) { Text(pick.title) }
        }
        items(pick.options, key = { it.id }) { option ->
            FilledTonalButton(
                onClick = { onPick(option) },
                modifier = Modifier.fillMaxWidth().edgeScaled(this)
            ) {
                Text(option.title)
            }
        }
    }
}
