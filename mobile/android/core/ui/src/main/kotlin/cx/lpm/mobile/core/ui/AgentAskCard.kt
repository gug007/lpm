package cx.lpm.mobile.core.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.ConversationAsk

/** A waiting agent's question as its row shows it: what the Mac read, and how a pick went. */
@Immutable
data class AgentAsk(
    val read: AgentDialogRead,
    /** The option on its way to the Mac. */
    val picking: String? = null,
    /** A pick reached the Mac and the agent hasn't moved on yet. */
    val answered: Boolean = false,
    /** Why the last pick didn't land. */
    val error: String? = null,
    /** The Mac takes a question form's tabs, moves, notes and cancel. */
    val form: Boolean = false,
    /** A form action is on its way, until the Mac's screen is read again. */
    val acting: Boolean = false
) {
    val busy: Boolean get() = picking != null || answered
}

/** The question an agent waiting on [terminal] asks, once the Mac has read one off its screen. */
fun AgentDialogState.ask(terminal: String, key: String): AgentAsk? {
    val read = read(terminal, key) ?: return null
    return AgentAsk(
        read,
        picking[terminal],
        isAnswered(read),
        errors[terminal],
        acting = terminal in acting
    )
}

/**
 * Under an agent waiting on a choice: what it asks, read off its terminal, with the
 * agent's own options to answer from the list — the desktop sidebar's card
 * (SidebarAgentAsk.tsx), in its amber. A typed option is answered in the tab, so it
 * opens the tab too ([onOpen]).
 *
 * In a conversation the card shows the step the agent waits on whole, as the desktop's
 * ConversationAsk does: [title] says what it wants, [counts] what its edit adds and
 * removes, and [step] draws its command or diff in place of the dialog's details,
 * which otherwise show whole when [clampDetails] is off. Its [header] says who asks and
 * for how long, over a plain card whose answers read as the conversation words them
 * ([ConversationAsk.optionText]), the one Enter would pick ringed, and a form's preview
 * of it under them. With [onForm], a form of several questions shows its tabs, its note,
 * and buttons for the keys that move through it.
 */
@Composable
fun AgentAskCard(
    ask: AgentAsk,
    onPick: (AgentDialogOption) -> Unit,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    onForm: ((AgentFormAction) -> Unit)? = null,
    header: (@Composable () -> Unit)? = null,
    title: String? = null,
    counts: Pair<Int, Int>? = null,
    clampDetails: Boolean = true,
    step: (@Composable () -> Unit)? = null
) {
    val dialog = ask.read.dialog ?: return
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val inConversation = header != null
    val shape = RoundedCornerShape(if (inConversation) 14.dp else 12.dp)
    // Details shown in full; the rest stop at three lines. For a command prompt
    // the last detail is the command itself.
    var expanded by remember(dialog.id) { mutableStateOf(emptySet<Int>()) }
    var noting by remember(dialog.id) { mutableStateOf(false) }
    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(
                if (inConversation) {
                    colors.label.copy(alpha = 0.04f)
                } else {
                    colors.orange.copy(alpha = 0.08f)
                },
                shape
            )
            .border(1.dp, colors.orange.copy(alpha = if (inConversation) 0.32f else 0.3f), shape)
            .padding(if (inConversation) 12.dp else 10.dp),
        verticalArrangement = Arrangement.spacedBy(if (inConversation) 10.dp else 8.dp)
    ) {
        header?.invoke()
        val enabled = !ask.busy && !ask.acting
        val tabs = dialog.tabs
        if (onForm != null && tabs != null) {
            AgentAskTabs(tabs, enabled = enabled, onPick = { onForm(AgentFormAction.Tab(it)) })
        }
        val heading = title ?: dialog.question
        if (heading.isNotEmpty()) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = heading,
                    modifier = Modifier.weight(1f, fill = false).alignByBaseline(),
                    style = typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label
                )
                if (counts != null) {
                    val digits = typography.caption1.copy(
                        fontWeight = FontWeight.Medium,
                        fontFeatureSettings = "tnum"
                    )
                    Text(
                        "+${counts.first}",
                        Modifier.alignByBaseline(),
                        colors.green,
                        style = digits
                    )
                    Text(
                        "−${counts.second}",
                        Modifier.alignByBaseline(),
                        colors.red,
                        style = digits
                    )
                }
            }
        }
        if (step != null) {
            step()
        } else {
            dialog.details.forEachIndexed { index, detail ->
                Text(
                    text = detail,
                    modifier = Modifier.pointerInput(dialog.id, index) {
                        detectTapGestures {
                            expanded = if (index in expanded) expanded - index else expanded + index
                        }
                    },
                    style = typography.footnote.copy(fontFamily = FontFamily.Monospace),
                    color = colors.secondaryLabel,
                    maxLines = if (!clampDetails || index in expanded) Int.MAX_VALUE else 3,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        val choice = @Composable { option: AgentDialogOption ->
            key(option.key) {
                AgentAskOption(
                    option = option,
                    inConversation = inConversation,
                    sending = ask.picking == option.key,
                    busy = ask.busy,
                    enabled = enabled,
                    onClick = {
                        onPick(option)
                        if (option.typed) onOpen()
                    }
                )
            }
        }
        dialog.options.forEach { choice(it) }
        if (inConversation) dialog.preview?.let { AgentAskPreview(it) }
        dialog.submit?.let { choice(it) }
        if (onForm != null) {
            dialog.note?.let { note ->
                AgentAskNote(
                    note = note,
                    editing = noting,
                    enabled = enabled,
                    onEdit = { noting = true },
                    onSave = { text ->
                        onForm(AgentFormAction.Note(text))
                        noting = false
                    },
                    onClose = { noting = false }
                )
            }
            if (tabs != null || dialog.preview != null) {
                AgentAskControls(
                    dialog = dialog,
                    enabled = enabled,
                    onAct = onForm,
                    onNote = { noting = true }
                )
            }
        }
        val error = ask.error
        if (error != null) {
            StatusLine(error, DesignR.drawable.ic_error, colors.red)
        } else if (ask.answered) {
            StatusLine(
                stringResource(R.string.ui_agent_ask_sent),
                DesignR.drawable.ic_check,
                colors.secondaryLabel
            )
        }
    }
}

/** "Sent", or why the pick didn't land, under the options. */
@Composable
private fun StatusLine(text: String, @DrawableRes icon: Int, tint: Color) {
    Row(
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            painter = painterResource(icon),
            contentDescription = null,
            tint = tint,
            modifier = Modifier.size(16.dp)
        )
        Text(text = text, style = LpmTheme.typography.footnote, color = tint)
    }
}
