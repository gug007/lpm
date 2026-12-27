package cx.lpm.mobile.feature.projects.ci

import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.hapticfeedback.HapticFeedbackType
import androidx.compose.ui.platform.LocalHapticFeedback
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.ListLeadingSlot
import cx.lpm.mobile.core.designsystem.component.ListRow
import cx.lpm.mobile.core.designsystem.component.LocalConfirmRisky
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/** What pushing needs from the merge section's state. */
internal data class Unpushed(
    val project: String,
    val ahead: Int,
    val behind: Int,
    val busy: Boolean
)

/**
 * On the merge section: the commits a merge would leave out, and pushing them, after a
 * pull when origin has commits of its own (iOS `PrUnpushedRow`).
 */
@Composable
internal fun PrUnpushedRow(unpushed: Unpushed, onPush: () -> Unit) {
    val colors = LpmTheme.colors
    val haptics = LocalHapticFeedback.current
    val confirmRisky = LocalConfirmRisky.current
    ListRow(
        leadingSlot = ListLeadingSlot(width = 22.dp, spacing = 10.dp),
        leading = {
            Icon(
                painter = painterResource(DesignR.drawable.ic_warning),
                contentDescription = null,
                tint = colors.orange,
                modifier = Modifier.size(22.dp)
            )
        },
        trailing = {
            Spacer(Modifier.width(8.dp))
            if (unpushed.busy) {
                ActivityIndicator(size = ActivityIndicatorSize.Small)
            } else {
                CapsuleButton(
                    text = stringResource(
                        if (unpushed.behind > 0) R.string.ci_unpushed_sync else R.string.git_push
                    ),
                    onClick = {
                        haptics.performHapticFeedback(HapticFeedbackType.ContextClick)
                        confirmRisky.confirm("Push ${unpushed.project}", onPush)
                    }
                )
            }
        }
    ) {
        Text(
            text = pluralStringResource(R.plurals.ci_unpushed, unpushed.ahead, unpushed.ahead),
            style = LpmTheme.typography.subheadline,
            color = colors.orange,
            modifier = Modifier.weight(1f)
        )
    }
}
