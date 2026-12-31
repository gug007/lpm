package cx.lpm.mobile.feature.projects.services

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.ActivityIndicator
import cx.lpm.mobile.core.designsystem.component.ActivityIndicatorSize
import cx.lpm.mobile.core.designsystem.component.LinkButton
import cx.lpm.mobile.core.designsystem.component.StatusDot
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.Service
import cx.lpm.mobile.core.model.crashed
import cx.lpm.mobile.feature.projects.R
import cx.lpm.mobile.feature.projects.detail.serviceEndedText

/**
 * Whether the service runs (or is on its way), or how it ended, its port and a spinner
 * while toggling, with Restart for one that runs; under it, why the Mac refused to start it.
 */
@Composable
internal fun LogsStatusLine(
    service: Service,
    state: ServiceLogsUiState,
    onStopTrying: () -> Unit,
    onRestart: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = LpmTheme.colors
    val ended = state.ended
    val (dot, text) = when {
        state.desired == false -> colors.blue to stringResource(R.string.logs_stopping)
        state.desired == true -> colors.blue to stringResource(R.string.logs_starting)
        ended?.restarting != null -> colors.orange to endedStatus(ended)
        ended != null -> (if (ended.crashed) colors.red else colors.gray3) to endedStatus(ended)
        state.running -> colors.green to stringResource(R.string.logs_running)
        else -> colors.gray3 to stringResource(R.string.logs_stopped)
    }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.secondarySystemBackground)
            .padding(horizontal = 16.dp, vertical = 10.dp),
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        StatusRow(service, state, dot, text, onStopTrying, onRestart)
        if (state.refused != null) {
            Text(state.refused, style = LpmTheme.typography.footnote, color = colors.red)
        }
    }
}

@Composable
private fun StatusRow(
    service: Service,
    state: ServiceLogsUiState,
    dot: Color,
    text: String,
    onStopTrying: () -> Unit,
    onRestart: () -> Unit,
    modifier: Modifier = Modifier
) {
    val ended = state.ended
    Row(
        modifier = modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        StatusDot(dot)
        Text(
            text = text,
            style = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.Medium),
            maxLines = 1
        )
        if (service.port > 0) {
            Text(
                text = ":${service.port}",
                style = LpmTheme.typography.subheadline.copy(fontFeatureSettings = "tnum"),
                color = LpmTheme.colors.secondaryLabel
            )
        }
        Box(Modifier.weight(1f))
        if (state.pending) {
            ActivityIndicator(size = ActivityIndicatorSize.Small)
        } else if (ended?.restarting != null) {
            LinkButton(
                text = stringResource(R.string.service_stop_trying),
                onClick = onStopTrying,
                textStyle = LpmTheme.typography.subheadline
            )
        } else if (ended == null && state.running && state.canRestart) {
            LinkButton(
                text = stringResource(R.string.logs_restart),
                onClick = onRestart,
                textStyle = LpmTheme.typography.subheadline
            )
        }
    }
}

/** "Exited with code 1", "Exited", "Stopped" or "Starting again, try 2 of 5". */
@Composable
private fun endedStatus(ended: Service): String =
    serviceEndedText(ended).replaceFirstChar { it.uppercase() }
