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
import cx.lpm.mobile.core.model.AgentAskTicks
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.ConversationAsk
import cx.lpm.mobile.core.model.amendBoxes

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
    val acting: Boolean = false,
    /** The Mac writes answers in the dialog's text boxes and marks "Chat about this". */
    val input: Boolean = false,
    /** The Mac takes words with a permission prompt's yes and no, as Tab amends them; it takes [input] too. */
    val amend: Boolean = false,
    /** The last answer written in a box that the Mac took, by its request id. */
    val written: String? = null,
    /** The text box whose answer the message box below is writing, by its key. */
    val composing: String? = null,
    /** A message box below is on screen to write a text box's answer. */
    val composer: Boolean = false,
    /** The boxes on their way to the Mac: the rest of the question stays live meanwhile. */
    val ticks: AgentAskTicks? = null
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
        acting = terminal in acting,
        written = written[terminal],
        ticks = ticks[terminal]
    )
}

/** The box whose field is open, and the last written answer the Mac had taken as it opened. */
private data class Writing(val key: String, val since: String?)

/**
 * Under an agent waiting on a choice: what it asks, read off its terminal, with the
 * agent's own options to answer from the list — the desktop sidebar's card
 * (SidebarAgentAsk.tsx), in its amber. A typed option is answered in the tab, so it
 * opens the tab too ([onOpen]) — unless the Mac takes written answers ([AgentAsk.input]):
 * then a text box opens a field in the card, sent with [onWrite], and "Chat about this"
 * moves on to the reply ([onChat]) once picked. With [onAnswerInComposer], a text box is
 * written in the message box instead, when it takes it: the card marks the box picked
 * ([AgentAsk.composing]) and points there. In a conversation, where the Mac takes them
 * ([AgentAsk.amend]), a permission prompt's yes and no also go with words for the agent,
 * from the row under the options, answered as a text box is.
 *
 * In a conversation the card shows the step the agent waits on whole, as the desktop's
 * ConversationAsk does: [title] says what it wants, [counts] what its edit adds and
 * removes, and [step] draws its command or diff in place of the dialog's details,
 * which otherwise show whole when [clampDetails] is off, with what Claude says about it
 * under the step (its remarks). Its [header] says who asks and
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
    agent: String,
    modifier: Modifier = Modifier,
    onWrite: (option: AgentDialogOption, text: String, approve: Boolean) -> Unit = { _, _, _ -> },
    onChat: () -> Unit = onOpen,
    onAnswerInComposer: ((AgentDialogOption) -> Boolean)? = null,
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
    var writing by remember(dialog.id) { mutableStateOf<Writing?>(null) }
    val inset = if (inConversation) 12.dp else 10.dp
    val spacing = if (inConversation) 10.dp else 8.dp
    AskCardColumn(
        spacing = spacing,
        inset = inset,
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
            .padding(inset)
    ) {
        header?.invoke()
        val enabled = !ask.busy && !ask.acting
        val tabs = dialog.tabs
        if (onForm != null && tabs != null) {
            AgentAskTabs(tabs, enabled = enabled, onPick = { onForm(AgentFormAction.Tab(it)) })
        }
        if (dialog.folded > 0) AgentAskFolded(dialog.folded)
        val heading = title ?: dialog.question
        if (heading.isNotEmpty()) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = heading,
                    modifier = Modifier.weight(1f, fill = false).alignByBaseline(),
                    style = typography.subheadline.copy(fontWeight = FontWeight.SemiBold),
                    color = colors.label,
                    maxLines = if (clampDetails) 12 else Int.MAX_VALUE,
                    overflow = TextOverflow.Ellipsis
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
        val details = if (clampDetails) dialog.details else dialog.details + dialog.more
        if (step != null) {
            AskCardSubject(spacing) { step() }
            if (dialog.remarks.isNotEmpty()) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    dialog.remarks.forEach { remark ->
                        Text(remark, style = typography.footnote, color = colors.secondaryLabel)
                    }
                }
            }
        } else if (details.isNotEmpty()) {
            AskCardSubject(spacing) {
                details.forEachIndexed { index, detail ->
                    Text(
                        text = detail,
                        modifier = Modifier.pointerInput(dialog.id, index) {
                            detectTapGestures {
                                expanded =
                                    if (index in expanded) expanded - index else expanded + index
                            }
                        },
                        style = typography.footnote.copy(fontFamily = FontFamily.Monospace),
                        color = colors.secondaryLabel,
                        maxLines = if (!clampDetails || index in expanded) Int.MAX_VALUE else 3,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
        val composing = ask.composing
        val inComposer = onAnswerInComposer != null && ask.composer
        val amends = if (inConversation && ask.amend) {
            dialog.amendBoxes(agent)
        } else {
            emptyList()
        }
        val openBox = { option: AgentDialogOption ->
            writing = if (onAnswerInComposer?.invoke(option) == true) {
                null
            } else {
                Writing(option.key, ask.written)
            }
        }
        val choice = @Composable { option: AgentDialogOption ->
            key(option.key) {
                val submits = option == dialog.submit
                AgentAskOption(
                    option = when {
                        composing != null && option.checked == null && !submits ->
                            option.copy(selected = option.key == composing)

                        ask.ticks != null -> option.copy(checked = ask.ticks.shown(option))

                        else -> option
                    },
                    inConversation = inConversation,
                    writes = ask.input,
                    sending = !option.toggles &&
                        (ask.picking == option.key || (submits && ask.ticks?.submits == true)),
                    busy = ask.busy && ask.ticks?.open != true,
                    enabled = enabled || (ask.ticks?.open == true && (option.boxed || submits)),
                    inComposer = inComposer,
                    onClick = {
                        if (ask.input && option.input) {
                            openBox(option)
                        } else {
                            writing = null
                            onPick(option)
                            if (ask.input && option.chat) {
                                onChat()
                            } else if (option.typed) {
                                onOpen()
                            }
                        }
                    }
                )
            }
        }
        dialog.options.forEach { choice(it) }
        if (amends.isNotEmpty()) {
            AgentAskAmends(amends, enabled = enabled, inComposer = inComposer, onPick = openBox)
        }
        if (composing != null) {
            Text(
                text = stringResource(R.string.ui_agent_ask_write_below),
                style = typography.footnote,
                color = colors.secondaryLabel
            )
        }
        val box = writing?.takeIf { ask.input && !ask.answered && it.since == ask.written }
            ?.let { open ->
                (dialog.options + amends).firstOrNull { it.input && it.key == open.key }
            }
        if (box != null) {
            key(dialog.question, box.key) {
                AgentAskInput(
                    agent = agent,
                    option = box,
                    enabled = enabled,
                    sending = ask.picking == box.key,
                    onSend = { text, approve -> onWrite(box, text, approve) },
                    onClose = { writing = null }
                )
            }
        }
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
        // A question asked before the agent starts has no wait to be reminded of.
        if ((!ask.answered || ask.ticks != null) && error == null && ask.read.key.isNotEmpty()) {
            AgentRemindLater(ask.read, title ?: dialog.question)
        }
        if (error != null) {
            StatusLine(error, DesignR.drawable.ic_error, colors.red)
        } else if (ask.answered && ask.ticks == null) {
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
internal fun StatusLine(text: String, @DrawableRes icon: Int, tint: Color) {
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
