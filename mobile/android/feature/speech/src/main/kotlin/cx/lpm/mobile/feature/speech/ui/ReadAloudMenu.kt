package cx.lpm.mobile.feature.speech.ui

import androidx.compose.foundation.layout.ColumnScope
import androidx.compose.runtime.Composable
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.data.prefs.SpeechPrefs
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.ContextMenuDivider
import cx.lpm.mobile.core.designsystem.component.ContextMenuItem
import cx.lpm.mobile.core.designsystem.component.ContextMenuSectionHeader
import cx.lpm.mobile.core.designsystem.component.ContextMenuSubmenu
import cx.lpm.mobile.feature.speech.R

/**
 * What a long press on a message's speaker, or on its Reading pill, offers (iOS
 * `SpeechQuickMenu`): which engine reads ([engine]) and how fast ([rate]), as the
 * desktop's Read aloud card does. Picking an engine reads the message with it, or,
 * while it's read, goes on in it from the sentence being heard.
 */
@Composable
internal fun ColumnScope.ReadAloudMenu(
    engine: String,
    rate: Double,
    onEngine: (String) -> Unit,
    onRate: (Double) -> Unit
) {
    val check = painterResource(DesignR.drawable.ic_check)
    ContextMenuSectionHeader(stringResource(R.string.speech_read_with))
    listOf(
        SpeechPrefs.ENGINE_DEVICE to stringResource(R.string.speech_engine_device, "phone"),
        SpeechPrefs.ENGINE_MAC to stringResource(R.string.speech_engine_mac)
    ).forEach { (id, name) ->
        ContextMenuItem(
            title = name,
            onClick = { onEngine(id) },
            icon = if (engine == id) check else null
        )
    }
    ContextMenuDivider()
    ContextMenuSubmenu(title = stringResource(R.string.speech_speed), subtitle = rateLabel(rate)) {
        SpeechPrefs.RATES.forEach { option ->
            ContextMenuItem(
                title = rateLabel(option),
                onClick = { onRate(option) },
                icon = if (option == rate) check else null
            )
        }
    }
}
