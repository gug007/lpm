package cx.lpm.mobile.wear.needsyou

import android.text.format.DateUtils
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.size
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.wear.compose.foundation.lazy.TransformingLazyColumn
import androidx.wear.compose.foundation.lazy.items
import androidx.wear.compose.foundation.lazy.rememberTransformingLazyColumnState
import androidx.wear.compose.material3.ButtonDefaults
import androidx.wear.compose.material3.Card
import androidx.wear.compose.material3.EdgeButton
import androidx.wear.compose.material3.Icon
import androidx.wear.compose.material3.ListHeader
import androidx.wear.compose.material3.MaterialTheme
import androidx.wear.compose.material3.ScreenScaffold
import androidx.wear.compose.material3.Text
import cx.lpm.mobile.core.watch.WatchItem
import cx.lpm.mobile.wear.R
import cx.lpm.mobile.wear.ui.WearColors

/**
 * Every agent and automation waiting on an answer, prompts and questions first, under one
 * line for the agents at work (iOS `NeedsYouView`). Talk is the mic at the bottom.
 */
@Composable
fun NeedsYouScreen(
    state: NeedsYouUiState,
    now: Long,
    onOpen: (WatchItem) -> Unit,
    onWorking: () -> Unit,
    onTalk: () -> Unit,
    modifier: Modifier = Modifier
) {
    val list = rememberTransformingLazyColumnState()
    val talk = stringResource(R.string.wear_talk)
    ScreenScaffold(
        scrollState = list,
        modifier = modifier,
        edgeButton = {
            EdgeButton(
                onClick = onTalk,
                modifier = Modifier.semantics { contentDescription = talk },
                colors = ButtonDefaults.buttonColors(containerColor = WearColors.blue)
            ) {
                Icon(
                    painterResource(R.drawable.ic_mic_fill),
                    contentDescription = null,
                    modifier = Modifier.size(24.dp)
                )
            }
        }
    ) { padding ->
        TransformingLazyColumn(state = list, contentPadding = padding) {
            item { ListHeader { Text(stringResource(R.string.wear_needs_you)) } }
            state.working?.at(now)?.let { working ->
                item { WorkingRow(working, now, onWorking) }
            }
            if (state.items.isEmpty()) {
                item {
                    Text(
                        when {
                            state.loading -> stringResource(R.string.wear_checking)
                            state.problem != null -> state.problem
                            state.noMac -> stringResource(R.string.wear_no_mac)
                            else -> stringResource(R.string.wear_nothing)
                        },
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodySmall,
                        textAlign = TextAlign.Center
                    )
                }
            }
            items(state.items, key = { it.id }) { item ->
                Card(onClick = { onOpen(item) }, modifier = Modifier.fillMaxWidth()) {
                    ItemRow(item, now)
                }
            }
            val problem = state.problem
            if (problem != null && state.items.isNotEmpty()) {
                item {
                    Text(
                        state.updated?.let {
                            val ago = DateUtils.getRelativeTimeSpanString(
                                it,
                                now,
                                DateUtils.MINUTE_IN_MILLIS,
                                DateUtils.FORMAT_ABBREV_RELATIVE
                            )
                            stringResource(R.string.wear_problem_updated, problem, ago)
                        } ?: problem,
                        modifier = Modifier.fillMaxWidth(),
                        color = MaterialTheme.colorScheme.onSurfaceVariant,
                        style = MaterialTheme.typography.bodyExtraSmall,
                        textAlign = TextAlign.Center
                    )
                }
            }
        }
    }
}
