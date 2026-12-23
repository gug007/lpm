package cx.lpm.mobile.feature.projects.prreview

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.PrStack
import cx.lpm.mobile.feature.projects.R

/** "2 of 2 · on #418" under a pull request built on another, or with one built on it. */
@Composable
internal fun PrStackLine(stack: PrStack, modifier: Modifier = Modifier) {
    val color = LpmTheme.colors.secondaryLabel
    val on = stack.on
    Row(
        modifier,
        horizontalArrangement = Arrangement.spacedBy(4.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(DesignR.drawable.ic_layers),
            contentDescription = null,
            tint = color,
            modifier = Modifier.size(14.dp)
        )
        Text(
            if (on != null) {
                stringResource(R.string.pr_stack_on, stack.place, stack.of, on)
            } else {
                stringResource(R.string.pr_stack_first, stack.place, stack.of, stack.base)
            },
            style = LpmTheme.typography.caption1,
            color = color,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
