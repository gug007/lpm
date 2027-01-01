package cx.lpm.mobile.core.ui

import androidx.annotation.DrawableRes
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.Immutable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.agents.AgentDialogState
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.designsystem.R as DesignR
import cx.lpm.mobile.core.designsystem.component.MarkdownCodeInfo
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentAskTicks
import cx.lpm.mobile.core.model.AgentDialog
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AskSummary
import cx.lpm.mobile.core.model.CommandRisk
import cx.lpm.mobile.core.model.ConversationDiffRow
import cx.lpm.mobile.core.model.amendBoxes
import cx.lpm.mobile.core.model.asksQuestion
import cx.lpm.mobile.core.model.fills
import cx.lpm.mobile.core.model.holds
import cx.lpm.mobile.core.model.isAnswerTooLong
import cx.lpm.mobile.core.model.listsOptions
import cx.lpm.mobile.core.model.step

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

/**
 * Under an agent waiting on a choice: what it asks, read off its terminal, with the
 * agent's own options to answer from there. One card in the conversation and, a little
 * smaller, under the agent in the project list, as the desktop's ConversationAsk and
 * SidebarAgentAskCard. A typed option is answered in the tab, so it opens the tab too
 * ([onOpen]) — unless the Mac takes written answers ([AgentAsk.input]): then a text box
 * opens a field in the card, sent with [onWrite], and "Chat about this" moves on to the
 * reply ([onChat]) once picked. A pick-many question's own choice written there and not
 * added yet goes with its Submit (`adding`). With [onAnswerInComposer], a text box is
 * written in the message box instead, when it takes it: the card marks the box picked
 * ([AgentAsk.composing]) and points there. In a conversation, where the Mac takes them
 * ([AgentAsk.amend]), a permission prompt's yes and no also go with words for the agent,
 * by the pen joined to them, answered as a text box is.
 *
 * Its first line says what the agent wants, and in a conversation ends with how long it
 * has waited and the way to the terminal ([end]), after a form's tabs when it has them.
 * Under it, what a command is for or the folder a file is in, then the command or the
 * change itself, read off the screen ([AskSummary]), or in a conversation the step the
 * agent waits on whole ([step]), with what Claude says about it under it (its remarks).
 * [file] draws a file's folder with the ways to it. Where the Mac takes them
 * ([AgentAsk.form], sent with [onForm]), a form of several questions shows its tabs, and in
 * a conversation its note, and buttons for the keys that move through it.
 */
@Composable
fun AgentAskCard(
    ask: AgentAsk,
    onPick: (AgentDialogOption, adding: AskWords?) -> Unit,
    onOpen: () -> Unit,
    agent: String,
    modifier: Modifier = Modifier,
    onWrite: (option: AgentDialogOption, text: String, approve: Boolean) -> Unit = { _, _, _ -> },
    onChat: () -> Unit = onOpen,
    onAnswerInComposer: ((AgentDialogOption) -> Boolean)? = null,
    onForm: ((AgentFormAction) -> Unit)? = null,
    end: (@Composable () -> Unit)? = null,
    step: AskCardStep? = null,
    file: (@Composable (path: String, opens: Boolean, wraps: Boolean) -> Unit)? = null
) {
    val dialog = ask.read.dialog ?: return
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    val inConversation = end != null
    val shape = RoundedCornerShape(if (inConversation) 14.dp else 12.dp)
    var noting by remember(dialog.id) { mutableStateOf(false) }
    val drafts = rememberAskDrafts(ask.read)
    LaunchedEffect(ask.written) { drafts.settle(ask.written) }
    val inset = if (inConversation) 12.dp else 10.dp
    val spacing = if (inConversation) 10.dp else 8.dp
    val summary = remember(agent, dialog) { AskSummary.of(agent, dialog) }
    val heading = step?.title ?: summary.title.ifEmpty {
        stringResource(R.string.ui_agent_ask_asking, agent)
    }
    // What the step says wins over the screen, which cuts a long one off.
    val shown = step?.takeIf { it.content != null }
    val form = onForm.takeIf { ask.form }
    AskCardColumn(
        spacing = spacing,
        inset = inset,
        modifier = modifier
            .fillMaxWidth()
            .background(colors.label.copy(alpha = 0.04f), shape)
            .border(1.dp, colors.orange.copy(alpha = 0.32f), shape)
            .padding(inset)
    ) {
        val enabled = !ask.busy && !ask.acting
        val tabs = dialog.tabs.takeIf { form != null }
        if (form != null && tabs != null) {
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                AgentAskTabs(
                    tabs,
                    enabled = enabled,
                    onPick = { form(AgentFormAction.Tab(it)) },
                    modifier = Modifier.weight(1f)
                )
                end?.invoke()
            }
        } else if (!inConversation) {
            dialog.step?.let { AgentAskStep(it) }
        }
        AgentAskFolded(dialog)
        Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
            AgentAskTitle(
                heading,
                counts = if (shown == null) summary.counts else shown.counts,
                end = end.takeIf { tabs == null }
            )
            summary.purpose?.let {
                Text(it, style = typography.footnote, color = colors.secondaryLabel)
            }
            (step?.path ?: summary.path)?.let {
                val wraps = remember(summary) {
                    summary.code?.rows.orEmpty().any { row ->
                        row is ConversationDiffRow.Code && MarkdownCodeInfo.offersWrap(row.text)
                    }
                }
                if (file != null) {
                    file(it, !summary.isNew, shown?.wraps ?: wraps)
                } else {
                    AgentAskFolder(it)
                }
            }
        }
        val content = shown?.content
        if (content != null) {
            AskCardSubject(shown.folded, content)
        } else if (summary.hasSubject) {
            AskCardSubject { AgentAskAbout(summary) }
        }
        val remarks = if (shown == null) summary.remarks else dialog.remarks
        if (remarks.isNotEmpty()) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                remarks.forEach { remark ->
                    Text(remark, style = typography.footnote, color = colors.secondaryLabel)
                }
            }
        }
        val command = if (shown == null) summary.command else shown.command
        remember(command) { command?.let(CommandRisk::of) }?.let { CommandRiskLine(it) }
        val composing = ask.composing
        val inComposer = onAnswerInComposer != null && ask.composer
        val amends = if (inConversation && ask.amend) {
            dialog.amendBoxes(agent)
        } else {
            emptyList()
        }
        val box = drafts.shown(dialog, dialog.options + amends, ask.written)
            ?.takeIf { ask.input && (!ask.answered || ask.ticks != null) }
        val openBox = { option: AgentDialogOption ->
            if (onAnswerInComposer?.invoke(option) == true) {
                drafts.close(dialog)
            } else {
                drafts.open(dialog, option, ask.written)
            }
        }
        val listed = dialog.listsOptions
        val pick = { option: AgentDialogOption ->
            if (ask.input && option.input) {
                openBox(option)
            } else if (option.key == AgentDialogOption.SUBMIT_KEY) {
                submit(ask, dialog, option, drafts, onPick)
            } else {
                // Words not sent yet go with a box ticked beside them, and not with
                // another answer.
                if (!option.toggles) drafts.close(dialog)
                onPick(option, null)
                if (ask.input && option.chat) {
                    onChat()
                } else if (option.typed) {
                    onOpen()
                }
            }
        }

        @Composable
        fun Choice(
            option: AgentDialogOption,
            modifier: Modifier = Modifier,
            joined: Boolean = false
        ) {
            key(option.key) {
                val submits = option.key == AgentDialogOption.SUBMIT_KEY
                AgentAskOption(
                    option = marking(option, ask),
                    listed = listed && !submits,
                    joined = joined,
                    modifier = modifier,
                    writes = ask.input,
                    sending = !option.toggles &&
                        (ask.picking == option.key || (submits && ask.ticks?.submits == true)),
                    busy = ask.busy && ask.ticks?.open != true,
                    enabled = enabled || (ask.ticks?.open == true && (option.boxed || submits)),
                    inComposer = inComposer,
                    onClick = { pick(option) }
                )
            }
        }
        dialog.options.filterNot { it.chat }.forEach { option ->
            val note = amends.firstOrNull { it.key == option.key }
            if (note == null) {
                Choice(option)
            } else {
                Row(Modifier.height(IntrinsicSize.Min)) {
                    Choice(option, Modifier.weight(1f).fillMaxHeight(), joined = true)
                    AgentAskPen(
                        box = note,
                        on = marking(option, ask).fills(listed),
                        writing = note.key == (composing ?: box?.key),
                        enabled = enabled,
                        hint = hint(note, writes = true, inComposer = inComposer),
                        onClick = { openBox(note) }
                    )
                }
            }
        }
        if (composing != null) {
            Text(
                text = stringResource(R.string.ui_agent_ask_write_below),
                style = typography.footnote,
                color = colors.secondaryLabel
            )
        }
        if (box != null) {
            key(dialog.question, box.key) {
                AgentAskInput(
                    agent = agent,
                    option = box,
                    text = drafts.text(dialog, box),
                    onText = { drafts.edit(dialog, box, it) },
                    enabled = enabled,
                    sending = ask.picking == box.key,
                    focuses = drafts.opened(dialog, box, ask.written),
                    onSend = { text, approve ->
                        drafts.edit(dialog, box, text)
                        drafts.send(dialog, box, ask.written)
                        onWrite(box, text, approve)
                    },
                    onClose = { drafts.close(dialog, box) }
                )
            }
        }
        if (inConversation) dialog.preview?.let { AgentAskPreview(it) }
        dialog.submit?.let { Choice(it) }
        val chat = dialog.options.firstOrNull { it.chat }
        if (chat != null) {
            AgentAskChat(
                option = chat,
                hint = if (ask.input && !inConversation) {
                    stringResource(R.string.ui_agent_ask_hint_chat_tab)
                } else {
                    hint(chat, ask.input, inComposer)
                },
                sending = ask.picking == chat.key,
                enabled = enabled,
                onClick = { pick(chat) }
            )
        }
        if (form != null && inConversation) {
            dialog.note?.let { note ->
                AgentAskNote(
                    note = note,
                    editing = noting,
                    enabled = enabled,
                    onEdit = { noting = true },
                    onSave = { text ->
                        form(AgentFormAction.Note(text))
                        noting = false
                    },
                    onClose = { noting = false }
                )
            }
            if (dialog.asksQuestion) {
                AgentAskControls(
                    dialog = dialog,
                    enabled = enabled,
                    onAct = form,
                    onNote = { noting = true }
                )
            }
        }
        val error = ask.error
        // A question asked before the agent starts has no wait to be reminded of.
        if ((!ask.answered || ask.ticks != null) && error == null && ask.read.key.isNotEmpty()) {
            AgentRemindLater(ask.read, heading)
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

/**
 * The text box the message box writes for stands as the one picked, outside a pick-many
 * question, and a box shows the tick on its way to the Mac.
 */
private fun marking(option: AgentDialogOption, ask: AgentAsk) = when {
    ask.composing != null && option.checked == null &&
        option.key != AgentDialogOption.SUBMIT_KEY ->
        option.copy(selected = option.key == ask.composing)

    ask.ticks != null -> option.copy(checked = ask.ticks.shown(option))

    else -> option
}

/** Sends a pick-many question's answers, with the own choice written and not added yet. */
private fun submit(
    ask: AgentAsk,
    dialog: AgentDialog,
    submit: AgentDialogOption,
    drafts: AgentAskDrafts,
    onPick: (AgentDialogOption, adding: AskWords?) -> Unit
) {
    val own = drafts.ownChoice(dialog, ask.written)?.takeIf { ask.input }
    val text = own?.let { drafts.text(dialog, it) }.orEmpty()
    when {
        own == null -> onPick(submit, null)

        own.holds(text) -> {
            drafts.close(dialog, own)
            onPick(submit, null)
        }

        // Its field says so.
        isAnswerTooLong(text) -> Unit

        else -> {
            drafts.send(dialog, own, ask.written)
            onPick(submit, AskWords(own, text))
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
