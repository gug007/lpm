package cx.lpm.mobile.feature.speech.catchup

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.layout.Layout
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.speech.R

/** The replies that follow (iOS `CatchUpNext`), and what hearing one does. */
@Composable
internal fun CatchUpNext(
    next: List<CatchUpItem>,
    marksRead: Boolean,
    modifier: Modifier = Modifier
) {
    val type = LpmTheme.typography
    val colors = LpmTheme.colors
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(8.dp)) {
        if (next.isNotEmpty()) {
            Text(
                text = stringResource(R.string.catch_up_next),
                style = type.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = colors.secondaryLabel
            )
            Column(
                Modifier.heightIn(max = 160.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                next.take(SHOWN).forEach { NextRow(it) }
            }
        }
        if (marksRead) {
            Text(
                text = stringResource(R.string.catch_up_marks),
                style = type.caption1,
                color = colors.secondaryLabel
            )
        }
    }
}

@Composable
private fun NextRow(item: CatchUpItem) {
    Column(
        Modifier.semantics(mergeDescendants = true) {},
        verticalArrangement = Arrangement.spacedBy(1.dp)
    ) {
        Text(
            text = item.title,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
            color = LpmTheme.colors.label,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        CatchUpDetail(item, LpmTheme.typography.footnote, maxLines = 1)
    }
}

private const val SHOWN = 3
