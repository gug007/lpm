package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.ui.WearColors

/** The lines about what is asked, on a card: a prompt's command in monospace. */
@Composable
fun ItemDetails(item: WatchItem, modifier: Modifier = Modifier) {
    Column(
        modifier
            .fillMaxWidth()
            .background(WearColors.card, RoundedCornerShape(12.dp))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        item.details.forEachIndexed { index, line ->
            if (index == item.code) {
                Text(
                    line,
                    style = MaterialTheme.typography.bodySmall,
                    fontFamily = FontFamily.Monospace
                )
            } else {
                Text(
                    line,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    style = MaterialTheme.typography.bodyExtraSmall
                )
            }
        }
    }
}
