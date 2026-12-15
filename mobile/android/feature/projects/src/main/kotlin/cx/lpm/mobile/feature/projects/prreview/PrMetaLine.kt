package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrChecks
import cx.lpm.mobile.feature.projects.R

/** "#418 · dana · +120 −34 · 6 files · checks passed" under a pull request's title. */
@Composable
internal fun PrMetaLine(
    number: Int,
    author: String,
    additions: Int,
    deletions: Int,
    files: Int,
    checks: PrChecks,
    modifier: Modifier = Modifier,
    draft: Boolean = false
) {
    val colors = LpmTheme.colors
    val lead = stringResource(R.string.pr_meta, number, author)
    val count = pluralStringResource(R.plurals.pr_files, files, files)
    val draftText = stringResource(R.string.pr_draft)
    val text = buildAnnotatedString {
        append(lead)
        withStyle(SpanStyle(color = colors.green)) { append("+$additions") }
        append(" ")
        withStyle(SpanStyle(color = colors.red)) { append("−$deletions") }
        append(" · $count")
        if (checks != PrChecks.NONE) {
            append(" · ")
            val color = when (checks) {
                PrChecks.FAIL -> colors.red
                PrChecks.PASS -> colors.green
                else -> colors.secondaryLabel
            }
            withStyle(SpanStyle(color = color)) { append(checks.label) }
        }
        if (draft) append(" · $draftText")
    }
    Text(
        text,
        modifier = modifier,
        style = LpmTheme.typography.caption1.copy(fontFeatureSettings = "tnum"),
        color = colors.secondaryLabel,
        maxLines = 2,
        overflow = TextOverflow.Ellipsis
    )
}
