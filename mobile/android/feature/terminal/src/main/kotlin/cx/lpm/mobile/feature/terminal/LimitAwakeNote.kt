package cx.lpm.mobile.feature.terminal

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.LimitAwake
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.ui.warnTextColor
import java.time.Instant

/**
 * Under the limit bar's "Continues at 3:00 PM" (iOS `LimitAwakeNote`): it goes out only
 * from the Mac, awake with lpm open. Offers to keep it awake until then, or says that was
 * done.
 */
@Composable
internal fun LimitAwakeNote(
    state: LimitAwakeState,
    continues: LimitStop.Continues,
    now: Long,
    onHold: () -> Unit
) {
    val keepAwake = state.keepAwake.keepAwake ?: return
    val at = Instant.ofEpochMilli(continues.at)
    val need = LimitAwake.need(keepAwake, state.keepAwake.endsAt, at, Instant.ofEpochMilli(now))
    when (need) {
        LimitAwake.Need.Hold -> {
            AwakeWords(LimitAwake.needWords(state.macLabel), warns = true)
            state.keepAwake.error?.let {
                Text(it, style = LpmTheme.typography.caption1, color = LpmTheme.colors.red)
            }
            LimitBarButton(
                stringResource(R.string.terminal_limit_keep_awake),
                onClick = onHold,
                plain = true
            )
        }

        LimitAwake.Need.Say -> AwakeWords(LimitAwake.needWords(state.macLabel), warns = true)

        LimitAwake.Need.Stopped ->
            AwakeWords(keepAwake.pausedNote(state.macLabel).orEmpty(), warns = true)

        null -> if (
            continues.id in state.keepAwake.held && continues.at > now && !keepAwake.paused
        ) {
            AwakeWords(LimitAwake.heldWords(state.macLabel), warns = false)
        }
    }
}

@Composable
private fun AwakeWords(words: String, warns: Boolean) {
    val color = if (warns) warnTextColor else LpmTheme.colors.label.copy(alpha = 0.55f)
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
        Icon(
            painterResource(DesignR.drawable.ic_bedtime),
            contentDescription = null,
            tint = color,
            modifier = Modifier.padding(top = 2.dp).size(12.dp)
        )
        Text(words, style = LpmTheme.typography.caption1, color = color)
    }
}
