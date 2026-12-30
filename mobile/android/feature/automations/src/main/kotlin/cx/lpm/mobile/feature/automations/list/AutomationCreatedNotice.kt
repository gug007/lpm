package cx.lpm.mobile.feature.automations.list

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.component.clickableNoIndication
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.automations.R
import kotlinx.coroutines.delay

/**
 * "Created. First run today at 9:00 AM." with a button to try it right away. It leaves by
 * itself.
 */
@Composable
internal fun AutomationCreatedNotice(
    created: AutomationCreatedUi?,
    onRun: () -> Unit,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val dismiss by rememberUpdatedState(onDismiss)
    LaunchedEffect(created?.id) {
        if (created == null) return@LaunchedEffect
        delay(VISIBLE_MS)
        dismiss()
    }
    // What fades out is the notice that was up.
    var last by remember { mutableStateOf(created) }
    if (created != null) last = created
    val rise = with(LocalDensity.current) { 8.dp.roundToPx() }
    AnimatedVisibility(
        visible = created != null,
        enter = fadeIn(tween(FADE_MS)) + slideInVertically(tween(FADE_MS)) { rise },
        exit = fadeOut(tween(FADE_MS)) + slideOutVertically(tween(FADE_MS)) { rise },
        modifier = modifier
    ) {
        last?.let { Notice(it, onRun) }
    }
}

@Composable
private fun Notice(created: AutomationCreatedUi, onRun: () -> Unit) {
    Row(
        Modifier
            .padding(start = 16.dp, end = 16.dp, bottom = 12.dp)
            .fillMaxWidth()
            .background(Color.Black.copy(alpha = GROUND_ALPHA), Corner)
            .border(1.dp, Color.White.copy(alpha = BORDER_ALPHA), Corner)
            .semantics { liveRegion = LiveRegionMode.Polite }
            .padding(start = 14.dp, end = 8.dp, top = 8.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(12.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(
                text = created.name,
                style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = Color.White,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = created.text,
                style = LpmTheme.typography.caption1,
                color = Color.White.copy(alpha = TEXT_ALPHA),
                maxLines = 3,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (created.canRun) {
            Text(
                text = stringResource(R.string.run_now),
                style = LpmTheme.typography.footnote.copy(fontWeight = FontWeight.SemiBold),
                color = Color.Black,
                maxLines = 1,
                modifier = Modifier
                    .clickableNoIndication(onClick = onRun)
                    .padding(vertical = 8.dp)
                    .background(Color.White, CircleShape)
                    .padding(horizontal = 12.dp, vertical = 6.dp)
            )
        }
    }
}

private const val VISIBLE_MS = 12_000L
private const val FADE_MS = 200
private const val GROUND_ALPHA = 0.85f
private const val BORDER_ALPHA = 0.15f
private const val TEXT_ALPHA = 0.75f
private val Corner = RoundedCornerShape(18.dp)
