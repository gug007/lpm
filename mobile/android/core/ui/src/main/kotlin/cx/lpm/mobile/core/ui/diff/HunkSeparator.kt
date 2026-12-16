package cx.lpm.mobile.core.ui.diff

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.ui.R

/** The separator of a hunk's [block], as [HunkSeparator] without a way to open it. */
@Composable
fun HunkSeparator(block: DiffBlock, modifier: Modifier = Modifier) =
    HunkSeparator(block.gap, modifier, block.hunkContext, block.indentHint)

/**
 * The thin line where a diff leaves unchanged lines out (iOS `HunkSeparator`): how many,
 * the code they're in, and "⇥ N" when N columns of common indentation were trimmed from
 * what follows. With [onOpen] a tap shows them, [loading] until they're here.
 */
@Composable
fun HunkSeparator(
    gap: DiffGap?,
    modifier: Modifier = Modifier,
    context: String = "",
    indent: Int = 0,
    loading: Boolean = false,
    failed: Boolean = false,
    onOpen: (() -> Unit)? = null
) {
    val colors = LpmTheme.colors
    val mono = TextStyle(fontFamily = FontFamily.Monospace, fontSize = 11.sp)
    val opens = onOpen != null && gap != null
    var row = modifier
        .fillMaxWidth()
        .heightIn(min = 28.dp)
        .background(colors.secondarySystemFill)
    if (opens && !loading) {
        row = row.clickableNoIndication(onClick = onOpen).semantics(mergeDescendants = true) {}
    }
    Row(
        modifier = row.padding(horizontal = 12.dp, vertical = 6.dp),
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (loading) {
            ActivityIndicator(Modifier.size(12.dp), size = ActivityIndicatorSize.Small)
        } else if (opens) {
            Icon(
                painter = painterResource(gap.place.icon),
                contentDescription = null,
                tint = colors.tint,
                modifier = Modifier.size(14.dp)
            )
        }
        Text(
            text = when {
                failed -> stringResource(R.string.ui_gap_failed)
                gap == null -> stringResource(R.string.ui_gap_unknown)
                else -> gapTitle(gap, opens)
            },
            style = LpmTheme.typography.caption1.copy(fontWeight = FontWeight.Medium),
            color = when {
                failed -> colors.orange
                opens -> colors.tint
                else -> colors.secondaryLabel
            },
            maxLines = 1
        )
        if (context.isEmpty() || failed) {
            Spacer(Modifier.weight(1f))
        } else {
            Text(
                text = context,
                style = mono,
                color = colors.tertiaryLabel,
                maxLines = 1,
                textAlign = TextAlign.End,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
        }
        if (indent > 0) {
            Text(
                text = stringResource(R.string.ui_diff_hunk_indent, indent),
                style = mono.copy(fontSize = 10.sp, fontWeight = FontWeight.Medium),
                color = colors.tertiaryLabel
            )
        }
    }
}

private val DiffGap.Place.icon: Int
    get() = when (this) {
        DiffGap.Place.Above -> DesignR.drawable.ic_keyboard_arrow_up
        DiffGap.Place.Between -> DesignR.drawable.ic_unfold_more
        DiffGap.Place.Below -> DesignR.drawable.ic_keyboard_arrow_down
    }

@Composable
private fun gapTitle(gap: DiffGap, opens: Boolean): String {
    val count = gap.count
    val next = gap.next
    if (count == null || next == null) {
        return stringResource(
            if (opens && gap.place == DiffGap.Place.Below) {
                R.string.ui_gap_show_below_unknown
            } else {
                R.string.ui_gap_unknown
            }
        )
    }
    if (!opens) {
        val left = when (gap.place) {
            DiffGap.Place.Above -> R.plurals.ui_gap_above
            DiffGap.Place.Between -> R.plurals.ui_gap_between
            DiffGap.Place.Below -> R.plurals.ui_gap_below
        }
        return pluralStringResource(left, count, count)
    }
    if (next == count) {
        val all = when (gap.place) {
            DiffGap.Place.Above -> R.plurals.ui_gap_show_above
            DiffGap.Place.Between -> R.plurals.ui_gap_show_between
            DiffGap.Place.Below -> R.plurals.ui_gap_show_below
        }
        return pluralStringResource(all, count, count)
    }
    val some = when (gap.place) {
        DiffGap.Place.Above -> R.string.ui_gap_show_some_above
        DiffGap.Place.Between -> R.string.ui_gap_show_some_between
        DiffGap.Place.Below -> R.string.ui_gap_show_some_below
    }
    return stringResource(some, next, count)
}
