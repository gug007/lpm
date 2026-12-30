package cx.lpm.mobile.feature.terminal.composer

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.isImeVisible
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.model.KeyBarKey
import cx.lpm.mobile.core.model.KeyBarKind
import cx.lpm.mobile.core.model.TerminalViewChoice
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.feature.terminal.R
import cx.lpm.mobile.feature.terminal.keys.KeyBarSetup
import cx.lpm.mobile.feature.terminal.keys.cap
import cx.lpm.mobile.feature.terminal.keys.icon
import cx.lpm.mobile.feature.terminal.keys.spoken

private val RowInset = 12.dp

/** The reader's keys, and what they do beyond typing: ctrl, a command, and Edit Keys. */
internal class KeyBarControls(
    val setup: KeyBarSetup = KeyBarSetup(),
    /** Control Return has the agent here take what waits at once; elsewhere it doesn't show. */
    val sendsNow: Boolean = false,
    val ctrlHeld: Boolean = false,
    val onCtrl: () -> Unit = {},
    val onCommand: (String) -> Unit = {},
    /** Opens Edit Keys from a held key; null where there's nowhere to edit them. */
    val onEditKeys: (() -> Unit)? = null
)

/**
 * A horizontally scrolling row of the keys the soft keyboard can't produce. Each
 * key sends its sequence to the terminal at once — independent of the message
 * field — so Ctrl-C, Esc and the arrows work without composing a message. While
 * the keyboard is open, a key pinned at the end closes it.
 *
 * The terminal's keys are the reader's ([controls]): the bar's own in the order they chose,
 * ctrl, which holds for the next key, and commands, which are typed and run.
 *
 * An agent tab that can show its conversation starts the row with the other [view].
 * While the conversation shows, the row keeps the keys that stop the agent and
 * offers the reader's replies that go out as Send sends them, unless [onReply] is
 * null.
 */
@OptIn(ExperimentalLayoutApi::class)
@Composable
internal fun SpecialKeyBar(
    onKey: (String) -> Unit,
    onHideKeyboard: () -> Unit,
    modifier: Modifier = Modifier,
    view: TerminalViewChoice? = null,
    onReply: ((String) -> Unit)? = null,
    controls: KeyBarControls = KeyBarControls()
) {
    val setup = controls.setup
    val chat = view?.mode == TerminalViewMode.Conversation
    val scroll = rememberScrollState()
    Row(
        modifier = modifier.swipeDownDismissesKeyboard(onDismiss = onHideKeyboard),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier
                .weight(1f)
                .fadingEdges(scroll, RowInset)
                .horizontalScroll(scroll)
                .padding(horizontal = RowInset, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            view?.let {
                ViewSwitchKey(it)
                ComposerDivider(vertical = true, alpha = 1f)
            }
            if (chat) {
                BarKey(KeyBarKey.builtIn(KeyBarKind.Esc), onKey, controls)
                BarKey(KeyBarKey.builtIn(KeyBarKind.CtrlC), onKey, controls)
                onReply?.let { send ->
                    if (setup.replies.isNotEmpty()) ComposerDivider(vertical = true, alpha = 1f)
                    setup.replies.forEach { reply ->
                        ReplyChip(reply, controls.onEditKeys) { send(reply) }
                    }
                }
            } else {
                val keys = setup.keys.filter {
                    controls.sendsNow || it.kind != KeyBarKind.CtrlReturn
                }
                keys.forEachIndexed { index, key ->
                    if (index > 0 && key.kind.isArrow != keys[index - 1].kind.isArrow) {
                        ComposerDivider(vertical = true, alpha = 1f)
                    }
                    BarKey(key, onKey, controls)
                }
            }
        }
        if (WindowInsets.isImeVisible) {
            ComposerDivider(vertical = true, alpha = 1f)
            ArrowKey(
                DesignR.drawable.ic_keyboard_hide,
                stringResource(R.string.key_hide_keyboard),
                modifier = Modifier.padding(horizontal = 12.dp),
                onClick = onHideKeyboard
            )
        }
    }
}

@Composable
private fun BarKey(key: KeyBarKey, onKey: (String) -> Unit, actions: KeyBarControls) {
    val icon = key.kind.icon
    when {
        key.kind == KeyBarKind.Ctrl -> KeyCap(
            label = key.cap(),
            spoken = key.spoken(),
            held = actions.ctrlHeld,
            onEditKeys = actions.onEditKeys,
            onClick = actions.onCtrl
        )

        key.kind == KeyBarKind.Command -> KeyCap(
            label = key.cap(),
            spoken = key.spoken(),
            onEditKeys = actions.onEditKeys
        ) { actions.onCommand(key.text) }

        key.kind.isArrow && icon != null ->
            ArrowKey(icon, key.spoken(), repeats = true, onClick = { onKey(key.kind.sequence) })

        else -> KeyCap(
            label = key.cap(),
            spoken = key.spoken(),
            icon = icon,
            onEditKeys = actions.onEditKeys
        ) { onKey(key.kind.sequence) }
    }
}
