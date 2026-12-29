package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Icon
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.pluralStringResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.isTraversalGroup
import androidx.compose.ui.semantics.onClick
import androidx.compose.ui.semantics.role
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.ui.AgentAskCard
import cx.lpm.mobile.core.ui.AskListRoom
import cx.lpm.mobile.core.ui.ElapsedText
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.core.ui.tint
import cx.lpm.mobile.feature.projects.R as ProjectsR
import kotlinx.coroutines.delay

/**
 * A docked question, whole or in one line, on a card floating over the list, no taller
 * than [most]. An agent whose question can't be read, as on another machine, still says
 * who is waiting.
 */
@Composable
internal fun ProjectDockedAsk(
    dock: AskDock,
    most: Dp,
    actions: AskDockActions,
    onShow: () -> Unit,
    onNext: () -> Unit,
    onUnfold: () -> Unit,
    modifier: Modifier = Modifier
) {
    val ask = dock.ask
    val question = ask.ask?.read?.dialog?.question
    if (ask.readable) LaunchedEffect(ask.id, ask.agent.since) { actions.follow(ask) }
    // Taps on the answers wait a moment after the question turns up, unfolds or
    // changes: it can land right under a finger meant for the row it covers.
    var settled by remember(dock.open, question) { mutableStateOf(false) }
    LaunchedEffect(dock.open, question) {
        delay(SETTLE_MS)
        settled = true
    }
    val colors = LpmTheme.colors
    val shape = RoundedCornerShape(16.dp)
    val name = stringResource(
        if (dock.end == ListEnd.Above) {
            ProjectsR.string.ask_dock_above
        } else {
            ProjectsR.string.ask_dock_below
        }
    )
    Column(
        modifier
            .padding(horizontal = 12.dp, vertical = 8.dp)
            .widthIn(max = 680.dp)
            .fillMaxWidth()
            .shadow(12.dp, shape)
            .clip(shape)
            .background(colors.secondarySystemGroupedBackground)
            .border(0.5.dp, colors.separator.copy(alpha = 0.5f), shape)
            // The rows under it take no taps through it.
            .pointerInput(Unit) { detectTapGestures {} }
            .heightIn(max = most)
            .semantics {
                isTraversalGroup = true
                contentDescription = name
            }
    ) {
        if (!dock.open) {
            AskDockStrip(dock, question, onUnfold)
            return@Column
        }
        AskDockHeader(dock, onShow = onShow, onNext = onNext, onFold = { actions.fold(true) })
        ProjectTerminalRow(
            row = ask.agent,
            onOpen = { actions.open(ask) },
            surface = colors.secondarySystemGroupedBackground
        )
        ask.ask?.let { asked ->
            Box(
                Modifier
                    .weight(1f, fill = false)
                    .verticalScroll(rememberScrollState())
            ) {
                AskListRoom {
                    AgentAskCard(
                        ask = asked,
                        onPick = { option, adding ->
                            if (settled) actions.pick(asked.read, option, adding)
                        },
                        onOpen = { if (settled) actions.open(ask) },
                        agent = providerMeta(ask.agent.provider).short,
                        modifier = Modifier.padding(start = 10.dp, end = 10.dp, bottom = 10.dp),
                        onWrite = { option, text, approve ->
                            actions.write(asked.read, option, text, approve)
                        },
                        onForm = { if (settled) actions.form(asked.read, it) }
                    )
                }
            }
        }
    }
}

/** Whose agent a docked question comes from, with the way to it in the list. */
@Composable
private fun AskDockHeader(
    dock: AskDock,
    onShow: () -> Unit,
    onNext: () -> Unit,
    onFold: () -> Unit
) {
    val colors = LpmTheme.colors
    val label = dock.ask.project.label
    val show = stringResource(ProjectsR.string.ask_dock_show, label)
    val fold = stringResource(ProjectsR.string.ask_dock_fold)
    Row(
        Modifier
            .fillMaxWidth()
            .height(44.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            Modifier
                .weight(1f)
                .fillMaxHeight()
                .button(show, onShow)
                .padding(start = 10.dp, end = 4.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AskDockArrow(dock.end)
            Text(
                text = label,
                style = LpmTheme.typography.body,
                color = colors.label,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (dock.count > 1) {
            val next = stringResource(ProjectsR.string.ask_dock_next, dock.index + 1, dock.count)
            Row(
                Modifier
                    .fillMaxHeight()
                    .button(next, onNext)
                    .padding(horizontal = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(3.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = stringResource(
                        ProjectsR.string.ask_dock_place,
                        dock.index + 1,
                        dock.count
                    ),
                    style = LpmTheme.typography.footnote.copy(fontFeatureSettings = "tnum"),
                    color = colors.secondaryLabel
                )
                DisclosureChevron(tint = colors.secondaryLabel)
            }
        }
        Box(
            Modifier
                .width(44.dp)
                .fillMaxHeight()
                .button(fold, onFold),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                painter = painterResource(R.drawable.ic_remove),
                contentDescription = null,
                tint = colors.secondaryLabel,
                modifier = Modifier.size(18.dp)
            )
        }
    }
}

/** A docked question folded away: who waits and on what, a tap from the whole of it. */
@Composable
private fun AskDockStrip(dock: AskDock, question: String?, onUnfold: () -> Unit) {
    val colors = LpmTheme.colors
    val typography = LpmTheme.typography
    Row(
        Modifier
            .fillMaxWidth()
            .clickable(
                onClickLabel = stringResource(ProjectsR.string.ask_dock_unfold),
                role = Role.Button,
                onClick = onUnfold
            )
            .heightIn(min = 44.dp)
            .padding(start = 10.dp, end = 14.dp, top = 8.dp, bottom = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        AskDockArrow(dock.end)
        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                Text(
                    text = dock.ask.project.label,
                    modifier = Modifier.weight(1f, fill = false),
                    style = typography.subheadline.copy(fontWeight = FontWeight.Medium),
                    color = colors.label,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = stringResource(ProjectsR.string.ask_dock_needs_you),
                    style = typography.subheadline,
                    color = AgentState.NeedsYou.tint,
                    maxLines = 1
                )
            }
            if (!question.isNullOrEmpty()) {
                Text(
                    text = question,
                    style = typography.footnote,
                    color = colors.secondaryLabel,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
        val since = dock.ask.agent.since
        if (dock.count > 1) {
            val others = dock.count - 1
            val more = pluralStringResource(ProjectsR.plurals.ask_dock_more, others, others)
            Text(
                text = "+$others",
                modifier = Modifier.semantics { contentDescription = more },
                style = typography.footnote.copy(fontFeatureSettings = "tnum"),
                color = colors.secondaryLabel
            )
        } else if (since != null) {
            ElapsedText(
                since = since,
                until = dock.ask.agent.until,
                color = colors.secondaryLabel,
                style = typography.footnote
            )
        }
    }
}

@Composable
private fun AskDockArrow(end: ListEnd) {
    Icon(
        painter = painterResource(
            if (end == ListEnd.Above) R.drawable.ic_arrow_upward else R.drawable.ic_arrow_downward
        ),
        contentDescription = null,
        tint = AgentState.NeedsYou.tint,
        modifier = Modifier.size(16.dp)
    )
}

/** A button named [name] in place of the words and icons in it. */
private fun Modifier.button(name: String, action: () -> Unit): Modifier =
    clickable(onClick = action).clearAndSetSemantics {
        contentDescription = name
        role = Role.Button
        onClick {
            action()
            true
        }
    }

private const val SETTLE_MS = 500L
