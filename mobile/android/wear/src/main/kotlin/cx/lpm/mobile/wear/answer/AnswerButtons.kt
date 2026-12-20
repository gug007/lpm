package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.Button
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.CircularProgressIndicator
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchButton
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.WearColors

/**
 * A notification's buttons, in its own order (iOS `AnswerButtons`): a permission prompt's
 * Deny and Allow side by side, the rest ("Don't ask again" among them) a row each, a
 * written one with a mic.
 */
@Composable
fun AnswerButtons(
    item: WatchItem,
    pressed: String?,
    onPress: (WatchButton) -> Unit,
    modifier: Modifier = Modifier
) {
    val pair = item.pair
    val rows = item.buttons.filter { it != pair?.first && it != pair?.second }
    Column(modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        if (pair != null) {
            val (deny, allow) = pair
            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                FilledTonalButton(
                    onClick = { onPress(deny) },
                    modifier = Modifier.weight(1f),
                    enabled = pressed == null,
                    colors = ButtonDefaults.filledTonalButtonColors(contentColor = WearColors.red)
                ) { Centered(deny, pressed) }
                Button(
                    onClick = { onPress(allow) },
                    modifier = Modifier.weight(1f),
                    enabled = pressed == null,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = WearColors.green,
                        contentColor = Color.Black
                    )
                ) { Centered(allow, pressed) }
            }
        }
        rows.forEach { button ->
            FilledTonalButton(
                onClick = { onPress(button) },
                modifier = Modifier.fillMaxWidth(),
                enabled = pressed == null,
                colors = if (button.destructive) {
                    ButtonDefaults.filledTonalButtonColors(contentColor = WearColors.red)
                } else {
                    ButtonDefaults.filledTonalButtonColors()
                }
            ) {
                Text(button.title, modifier = Modifier.weight(1f))
                Spacer(Modifier.width(4.dp))
                when {
                    pressed == button.id -> CircularProgressIndicator(Modifier.size(18.dp))

                    button.written -> Icon(
                        painterResource(R.drawable.ic_mic),
                        contentDescription = null,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun Centered(button: WatchButton, pressed: String?) {
    if (pressed == button.id) {
        CircularProgressIndicator(Modifier.size(18.dp))
    } else {
        Text(
            button.title,
            modifier = Modifier.fillMaxWidth(),
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
