package cx.lpm.mobile.feature.usage.stats

import android.text.format.DateFormat
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.feature.usage.R

/**
 * The Stats screen's bars (iOS `StatsActivityCard`). A tap or a slide along them picks one,
 * whose numbers take the card's top lines.
 */
@Composable
internal fun StatsActivityCard(activity: UsageActivity) {
    var picked by rememberSaveable { mutableStateOf<String?>(null) }
    val bar = activity.bars.firstOrNull { it.id == picked }
    val clock24 = DateFormat.is24HourFormat(LocalContext.current)
    SectionCard(
        stringResource(R.string.stats_token_activity),
        detail = bar?.let { activity.label(it, clock24) }
    ) {
        UsageActivityChart(
            activity,
            clock24,
            bar,
            // On the picked bar again, or where there's none, a tap lets go of it.
            onTap = { picked = it?.id?.takeIf { id -> id != picked } },
            onSlide = { it?.let { over -> picked = over.id } }
        )
    }
}
