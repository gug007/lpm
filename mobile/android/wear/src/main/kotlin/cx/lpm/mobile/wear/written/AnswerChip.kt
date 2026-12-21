package cx.lpm.mobile.wear.written

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchChip
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.WearColors

/** Words that answer in a tap, with a clock when they're your own recent ones. */
@Composable
fun AnswerChip(
    chip: WatchChip,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true
) {
    Row(
        modifier
            .clip(CircleShape)
            .background(WearColors.chip)
            .clickable(enabled = enabled, role = Role.Button, onClick = onClick)
            .padding(horizontal = 12.dp, vertical = 8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (chip.recent) {
            Icon(
                painterResource(R.drawable.ic_schedule),
                contentDescription = stringResource(R.string.wear_recent),
                modifier = Modifier.padding(end = 4.dp).size(14.dp)
            )
        }
        Text(chip.words, style = MaterialTheme.typography.bodySmall)
    }
}
