package cx.lpm.mobile.wear.answer

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.wear.compose.material3.FilledTonalButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.data.AnswerOutcome
import cx.lpm.mobile.wear.ui.RoundList
import cx.lpm.mobile.wear.ui.TITLE_WIDTH
import cx.lpm.mobile.wear.ui.WearColors
import cx.lpm.mobile.wear.ui.edgeScaled
import kotlinx.coroutines.delay

/**
 * What became of a press (iOS `AnswerOutcomeView`): "Sent to Claude" for a moment before
 * the list, or "Not sent" and why, with the way back, once nothing is left to press.
 */
@Composable
fun AnswerOutcomeView(
    outcome: AnswerOutcome,
    to: String,
    onDone: () -> Unit,
    modifier: Modifier = Modifier
) {
    if (outcome is AnswerOutcome.NotSent) {
        NotSentView(outcome.reason, onDone, modifier)
    } else {
        SentView(to, onDone, modifier)
    }
}

@Composable
private fun SentView(to: String, onDone: () -> Unit, modifier: Modifier = Modifier) {
    val done by rememberUpdatedState(onDone)
    LaunchedEffect(Unit) {
        delay(1_000)
        done()
    }
    Column(
        modifier.fillMaxSize().padding(horizontal = 24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(8.dp, Alignment.CenterVertically)
    ) {
        Icon(
            painterResource(R.drawable.ic_check_circle_fill),
            contentDescription = null,
            modifier = Modifier.size(44.dp),
            tint = WearColors.green
        )
        OutcomeTitle(
            if (to.isEmpty()) {
                stringResource(R.string.wear_sent)
            } else {
                stringResource(R.string.wear_sent_to, to)
            }
        )
    }
}

@Composable
private fun NotSentView(reason: String, onDone: () -> Unit, modifier: Modifier = Modifier) {
    RoundList(modifier) {
        item {
            Icon(
                painterResource(R.drawable.ic_warning),
                contentDescription = null,
                modifier = Modifier.edgeScaled(this, TITLE_WIDTH).size(44.dp),
                tint = WearColors.orange
            )
        }
        item { OutcomeTitle(stringResource(R.string.wear_not_sent), Modifier.edgeScaled(this)) }
        item {
            Text(
                reason,
                modifier = Modifier.edgeScaled(this),
                color = MaterialTheme.colorScheme.onSurfaceVariant,
                style = MaterialTheme.typography.bodySmall,
                textAlign = TextAlign.Center
            )
        }
        item {
            FilledTonalButton(onClick = onDone, modifier = Modifier.edgeScaled(this)) {
                Text(stringResource(R.string.wear_back_to_list))
            }
        }
    }
}

@Composable
private fun OutcomeTitle(text: String, modifier: Modifier = Modifier) {
    Text(
        text,
        modifier = modifier,
        style = MaterialTheme.typography.titleMedium,
        fontWeight = FontWeight.SemiBold,
        textAlign = TextAlign.Center
    )
}
