package cx.lpm.mobile.wear.ui

import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchAge
import cx.lpm.mobile.wear.R

/** "As of 12m ago", under a state the phone last knew that long ago; nothing when it's current. */
@Composable
fun AsOfText(asOf: Long?, now: Long, modifier: Modifier = Modifier) {
    val ago = asOf?.let { WatchAge.old(it, now) } ?: return
    Text(
        stringResource(R.string.wear_as_of, ago),
        modifier = modifier,
        color = MaterialTheme.colorScheme.onSurfaceVariant,
        style = MaterialTheme.typography.bodyExtraSmall
    )
}
