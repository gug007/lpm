package cx.lpm.mobile.feature.git.pr

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.ListSection
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.git.R

/**
 * Says a new pull request will leave out what isn't committed, with the way to the commit
 * sheet (iOS `PrUncommittedNote`). Nothing while everything is committed.
 */
@Composable
internal fun PrUncommittedNote(count: Int, enabled: Boolean, onCommit: () -> Unit) {
    if (count == 0) return
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    ListSection {
        ListRow(
            modifier = Modifier.background(colors.orange.copy(alpha = 0.12f)),
            leading = {
                Icon(
                    painter = painterResource(DesignR.drawable.ic_description),
                    contentDescription = null,
                    tint = colors.orange,
                    modifier = Modifier.size(20.dp)
                )
            },
            leadingSlot = ListLeadingSlot(width = 22.dp, spacing = 10.dp)
        ) {
            Column(
                Modifier.padding(vertical = 2.dp),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(
                    text = pluralStringResource(R.plurals.git_pr_uncommitted, count, count),
                    style = LpmTheme.typography.footnote,
                    color = colors.secondaryLabel
                )
                LinkButton(
                    text = pluralStringResource(R.plurals.git_pr_commit_them, count),
                    onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                        onCommit()
                    },
                    enabled = enabled,
                    textStyle =
                        LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold)
                )
            }
        }
    }
}
