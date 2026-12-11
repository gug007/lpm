package cx.lpm.mobile.feature.speech.catchup

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextOverflow
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.relativeAgo
import cx.lpm.mobile.core.ui.tickingNow
import cx.lpm.mobile.feature.speech.R

/** "storefront · Claude Code · finished 8m ago", ticking each minute. */
@Composable
internal fun CatchUpDetail(item: CatchUpItem, style: TextStyle, maxLines: Int) {
    val now = tickingNow(periodMs = 60_000)
    val words =
        if (item.hadProblem) R.string.catch_up_detail_problem else R.string.catch_up_detail
    Text(
        text = stringResource(
            words,
            item.reply.project,
            item.reply.row.provider,
            relativeAgo(item.reply.at / 1_000, now / 1_000)
        ),
        style = style,
        color = LpmTheme.colors.secondaryLabel,
        maxLines = maxLines,
        overflow = TextOverflow.Ellipsis
    )
}
