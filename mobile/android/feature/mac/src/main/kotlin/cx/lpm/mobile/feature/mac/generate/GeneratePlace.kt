package cx.lpm.mobile.feature.mac.generate

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.feature.mac.R

/** "Web shop on Studio Mac · 2 more waiting". */
@Composable
internal fun generatePlace(
    project: String,
    projectLabel: String,
    macName: String,
    waiting: Int
): String {
    val place = if (project.isEmpty()) {
        macName
    } else {
        stringResource(R.string.generate_place, projectLabel, macName)
    }
    return if (waiting > 0) {
        pluralStringResource(R.plurals.generate_more_waiting, waiting, place, waiting)
    } else {
        place
    }
}
