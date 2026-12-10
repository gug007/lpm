package cx.lpm.mobile.feature.projects.replies

import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Icon
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.CapsuleButton
import cx.lpm.mobile.core.designsystem.component.MessageReading
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.feature.projects.R

/** Listen, or Stop while the reply is read aloud. */
@Composable
internal fun ReplyListenButton(reading: MessageReading, modifier: Modifier = Modifier) {
    val playing = reading.mode != null
    val tint = LpmTheme.colors.tint
    CapsuleButton(
        text = stringResource(if (playing) R.string.reply_stop else R.string.reply_listen),
        onClick = reading.toggle,
        modifier = modifier.heightIn(min = 34.dp),
        textStyle = LpmTheme.typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
        leading = {
            Icon(
                painter = painterResource(if (playing) StopIcon else ListenIcon),
                contentDescription = null,
                tint = tint,
                modifier = Modifier.size(18.dp)
            )
        }
    )
}

private val StopIcon = DesignR.drawable.ic_stop_fill
private val ListenIcon = DesignR.drawable.ic_volume_up_fill
