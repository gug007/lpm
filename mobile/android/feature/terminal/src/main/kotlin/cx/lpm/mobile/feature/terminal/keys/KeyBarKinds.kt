package cx.lpm.mobile.feature.terminal.keys

import androidx.compose.runtime.Composable
import androidx.compose.ui.res.stringResource
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.KeyBarKey
import cx.lpm.mobile.core.model.KeyBarKind
import cx.lpm.mobile.feature.terminal.R

/**
 * The symbol an arrow, Return or Control Return draws on its cap; the platform font has no ⏎
 * that matches iOS's.
 */
internal val KeyBarKind.icon: Int?
    get() = when (this) {
        KeyBarKind.Up -> DesignR.drawable.ic_keyboard_arrow_up
        KeyBarKind.Down -> DesignR.drawable.ic_keyboard_arrow_down
        KeyBarKind.Left -> DesignR.drawable.ic_chevron_left
        KeyBarKind.Right -> DesignR.drawable.ic_chevron_right
        KeyBarKind.Return, KeyBarKind.CtrlReturn -> DesignR.drawable.ic_keyboard_return
        else -> null
    }

/** The cap's text, ahead of its [icon] if it draws one. */
@Composable
internal fun KeyBarKey.cap(): String = when (kind) {
    KeyBarKind.Ctrl -> stringResource(R.string.key_ctrl)
    KeyBarKind.Esc -> stringResource(R.string.key_esc)
    KeyBarKind.Tab -> stringResource(R.string.key_tab)
    KeyBarKind.ShiftTab -> stringResource(R.string.key_shift_tab)
    KeyBarKind.CtrlC -> stringResource(R.string.key_ctrl_c)
    KeyBarKind.CtrlReturn -> stringResource(R.string.key_ctrl_return)
    KeyBarKind.Command -> commandCap
    else -> ""
}

@Composable
internal fun KeyBarKey.spoken(): String = when (kind) {
    KeyBarKind.Command -> commandCap
    else -> kind.spoken()
}

@Composable
internal fun KeyBarKind.spoken(): String = stringResource(
    when (this) {
        KeyBarKind.Ctrl -> R.string.key_ctrl_spoken
        KeyBarKind.Esc -> R.string.key_esc_spoken
        KeyBarKind.Tab -> R.string.key_tab_spoken
        KeyBarKind.ShiftTab -> R.string.key_shift_tab_spoken
        KeyBarKind.CtrlC -> R.string.key_ctrl_c_spoken
        KeyBarKind.Return -> R.string.key_return_spoken
        KeyBarKind.CtrlReturn -> R.string.key_ctrl_return_spoken
        KeyBarKind.Up -> R.string.key_up
        KeyBarKind.Down -> R.string.key_down
        KeyBarKind.Left -> R.string.key_left
        KeyBarKind.Right -> R.string.key_right
        KeyBarKind.Command -> R.string.keys_command
    }
)

/** What Edit Keys says the key does. */
@Composable
internal fun KeyBarKey.detail(): String = when (kind) {
    KeyBarKind.Ctrl -> stringResource(R.string.keys_ctrl_detail)

    KeyBarKind.CtrlReturn -> stringResource(R.string.keys_ctrl_return_detail)

    KeyBarKind.Command -> label.takeIf { it.isNotEmpty() }?.let { text }
        ?: stringResource(R.string.keys_command_detail)

    else -> kind.spoken()
}
