package cx.lpm.mobile.wear.needsyou

import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchAge
import cx.lpm.mobile.core.watch.WatchWorking
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.AsOfText
import cx.lpm.mobile.wear.ui.WearColors

/**
 * "2 working", above the list: how many agents are at work, and how long ago that was when
 * the phone hasn't heard since (iOS `WorkingRow`).
 */
@Composable
fun WorkingRow(
    working: WatchWorking,
    now: Long,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val old = working.asOf?.takeIf { WatchAge.old(it, now) != null }
    FilledTonalButton(
        onClick = onClick,
        modifier = modifier.fillMaxWidth(),
        icon = {
            Icon(
                painterResource(R.drawable.ic_circle_dotted),
                contentDescription = null,
                modifier = Modifier.size(20.dp),
                tint = WearColors.blue
            )
        },
        secondaryLabel = old?.let { { AsOfText(it, now) } }
    ) {
        Text(pluralStringResource(R.plurals.wear_working_count, working.count, working.count))
    }
}
