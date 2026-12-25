package cx.lpm.mobile.feature.projects.list

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.data.link.clockStamp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.MachineTrouble
import cx.lpm.mobile.feature.projects.R
import java.time.Instant

/**
 * Why a computer in the projects list isn't answering, under its name, with when this
 * phone last saw the projects listed for it.
 */
@Composable
internal fun MachineTroubleLine(entry: MachineTroubleEntry, modifier: Modifier = Modifier) {
    val colors = LpmTheme.colors
    val words = troubleText(entry)
    val seen = entry.lastSeen?.let {
        stringResource(R.string.machine_trouble_last_seen, it.clockStamp(Instant.now()))
    }
    val tint = when {
        entry.trouble.isProblem -> colors.red
        entry.away -> colors.secondaryLabel
        else -> colors.orange
    }
    Text(
        text = buildAnnotatedString {
            withStyle(SpanStyle(color = tint)) { append(words) }
            if (seen != null) append(seen)
        },
        style = LpmTheme.typography.caption1,
        color = colors.secondaryLabel,
        modifier = modifier
    )
}

/** What it says, with where to fix what can only be fixed on the live Mac. */
@Composable
private fun troubleText(entry: MachineTroubleEntry): String {
    val text = entry.trouble.text
    if (entry.step != null) return text
    val mac = entry.mac ?: stringResource(R.string.machine_trouble_your_mac, entry.macNoun)
    return when (entry.trouble.step) {
        MachineTrouble.Step.PairAgain ->
            stringResource(R.string.machine_trouble_pair_on_mac, text, mac)

        MachineTrouble.Step.Settings ->
            stringResource(R.string.machine_trouble_check_on_mac, text, mac)

        else -> text
    }
}
