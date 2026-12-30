package cx.lpm.mobile.feature.projects.list

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.combinedClickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.interaction.collectIsPressedAsState
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Icon
import androidx.compose.material3.SwipeToDismissBox
import androidx.compose.material3.SwipeToDismissBoxValue
import androidx.compose.material3.Text
import androidx.compose.material3.rememberSwipeToDismissBoxState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.CustomAccessibilityAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.customActions
import androidx.compose.ui.semantics.role
import androidx.compose.ui.unit.dp
import cx.lpm.mobile.core.data.agents.AskWords
import cx.lpm.mobile.core.designsystem.R
import cx.lpm.mobile.core.designsystem.component.DisclosureChevron
import cx.lpm.mobile.core.designsystem.theme.LpmTheme
import cx.lpm.mobile.core.model.AgentDialogOption
import cx.lpm.mobile.core.model.AgentDialogRead
import cx.lpm.mobile.core.model.AgentFormAction
import cx.lpm.mobile.core.model.AutomationAtWork
import cx.lpm.mobile.core.model.ProjectAgentRow
import cx.lpm.mobile.core.model.name
import cx.lpm.mobile.core.model.reading
import cx.lpm.mobile.core.ui.AgentAsk
import cx.lpm.mobile.core.ui.AgentAskCard
import cx.lpm.mobile.core.ui.AgentToneText
import cx.lpm.mobile.core.ui.AskListRoom
import cx.lpm.mobile.core.ui.providerMeta
import cx.lpm.mobile.feature.projects.R as ProjectsR
import cx.lpm.mobile.feature.projects.agents.AgentStatusTrail

/**
 * Every terminal a project has going, as one recessed card nested under the
 * project's own row and inset to start beneath its name — so a terminal reads as
 * part of the project above it rather than as another project beside it.
 *
 * From a Mac that archives agents ([actions] set), a finished row archives with a
 * swipe, its long-press menu marks it unread once seen (or seen, while the Mac keeps
 * finished agents), and the [folded] seen rows past the Mac's limit fold into one
 * line that expands in place. From a Mac that marks a paused agent finished, a paused
 * row's long-press menu offers that. On the live Mac ([asking] set), a waiting agent's row
 * carries the question it waits on, to answer from here, and one stopped on a problem
 * ([problems] set) what went wrong, with the ways on.
 *
 * The [automations] at work in the project close the card.
 */
@Composable
fun ProjectTerminalDeck(
    rows: List<ProjectAgentRow>,
    /** What tracks the list's agents for its end lines. */
    edgeRows: AgentEdgeRows,
    /** Sets this deck's rows apart there; its project's row key. */
    edgeKey: String,
    onOpen: (ProjectAgentRow) -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    folded: Int = 0,
    expanded: Boolean = false,
    onToggleFold: () -> Unit = {},
    actions: AgentRowActions? = null,
    asking: DeckAsking? = null,
    problems: DeckProblems? = null,
    automations: List<AutomationAtWork> = emptyList(),
    onOpenAutomation: (AutomationAtWork) -> Unit = {},
    onStopAutomation: (AutomationAtWork) -> Unit = {}
) {
    val shape = RoundedCornerShape(10.dp)
    Column(
        modifier
            .clip(shape)
            .background(LpmTheme.colors.tertiarySystemGroupedBackground)
            .border(0.5.dp, LpmTheme.colors.separator.copy(alpha = 0.5f), shape)
    ) {
        rows.forEachIndexed { index, row ->
            key(row.id, row.seen) {
                if (index > 0) DeckRule()
                AgentEdgeRow(edgeRows, "$edgeKey/${row.id}", row.edgeStates) {
                    val terminal = row.waitingTerminal
                    if (asking != null && terminal != null) {
                        AskingAgentRow(
                            row = row,
                            terminal = terminal,
                            asking = asking,
                            onOpen = { onOpen(row) },
                            enabled = enabled,
                            actions = actions
                        )
                    } else {
                        Column {
                            DeckAgentRow(
                                row = row,
                                onOpen = { onOpen(row) },
                                enabled = enabled && row.terminalId != null,
                                actions = actions
                            )
                            problems?.let { StoppedAgentProblem(row, it) }
                        }
                    }
                }
            }
        }
        if (folded > 0) {
            if (rows.isNotEmpty()) DeckRule()
            SeenAgentsFoldLine(folded = folded, expanded = expanded, onToggle = onToggleFold)
        }
        automations.forEachIndexed { index, line ->
            key(line.project, line.jobId) {
                if (index > 0 || rows.isNotEmpty() || folded > 0) DeckRule()
                ProjectAutomationRow(
                    line = line,
                    onOpen = { onOpenAutomation(line) },
                    onStop = { onStopAutomation(line) }
                )
            }
        }
    }
}

@Composable
private fun DeckRule() {
    Box(
        Modifier
            .padding(start = 10.dp)
            .fillMaxWidth()
            .height(0.5.dp)
            .background(LpmTheme.colors.separator)
    )
}

/**
 * Answering a waiting agent's question from its row, on the live Mac's projects: the
 * question each row asks once the Mac has read one ([asks], by status key), asking for
 * it while the row is on screen ([follow]), a pick from its options, with the own choice
 * written and not added yet, an answer written in one of its text boxes ([write]), or a
 * move to another of a form's questions ([form]).
 */
class DeckAsking(
    val asks: Map<String, AgentAsk>,
    val follow: suspend (row: ProjectAgentRow, terminal: String) -> Unit,
    val pick: (AgentDialogRead, AgentDialogOption, adding: AskWords?) -> Unit,
    val write: (AgentDialogRead, AgentDialogOption, text: String, approve: Boolean) -> Unit =
        { _, _, _, _ -> },
    val form: (AgentDialogRead, AgentFormAction) -> Unit = { _, _ -> }
)

/**
 * A waiting agent's row carrying the question it waits on, once the Mac has read one
 * off its terminal, to answer from here. It asks again as the wait starts over.
 */
@Composable
private fun AskingAgentRow(
    row: ProjectAgentRow,
    terminal: String,
    asking: DeckAsking,
    onOpen: () -> Unit,
    enabled: Boolean,
    actions: AgentRowActions?
) {
    LaunchedEffect(row.id, row.since) { asking.follow(row, terminal) }
    Column {
        DeckAgentRow(row = row, onOpen = onOpen, enabled = enabled, actions = actions)
        asking.asks[row.id]?.takeIf { it.read.dialog?.mcpForm == null }?.let { ask ->
            AskListRoom {
                AgentAskCard(
                    ask = ask,
                    onPick = { option, adding -> asking.pick(ask.read, option, adding) },
                    onOpen = onOpen,
                    agent = providerMeta(row.provider).short,
                    modifier = Modifier.padding(start = 10.dp, end = 10.dp, bottom = 10.dp),
                    onWrite = { option, text, approve ->
                        asking.write(ask.read, option, text, approve)
                    },
                    onForm = { asking.form(ask.read, it) }
                )
            }
        }
    }
}

/**
 * One row of the deck, with its swipe and long-press menu when the Mac archives agents,
 * and the menu on a paused row when the Mac marks it finished.
 */
@Composable
private fun DeckAgentRow(
    row: ProjectAgentRow,
    onOpen: () -> Unit,
    enabled: Boolean,
    actions: AgentRowActions?
) {
    var menuOpen by remember { mutableStateOf(false) }
    val archive = actions?.archive?.takeIf { row.state.isFinished }?.let { { it(row) } }
    val menu = actions?.takeIf { it.hasMenu(row) }
    Box {
        val terminalRow = @Composable {
            ProjectTerminalRow(
                row = row,
                onOpen = onOpen,
                enabled = enabled,
                onLongPress = menu?.let { { menuOpen = true } },
                onArchive = archive
            )
        }
        if (archive !=
            null
        ) {
            ArchiveSwipe(onArchive = archive, content = terminalRow)
        } else {
            terminalRow()
        }
        if (menu != null) {
            AgentRowMenu(
                expanded = menuOpen,
                onDismiss = { menuOpen = false },
                row = row,
                onOpen = onOpen.takeIf { row.terminalId != null },
                actions = menu
            )
        }
    }
}

/** A swipe from the trailing edge archives the row, over a blue Archive mark. */
@Composable
private fun ArchiveSwipe(onArchive: () -> Unit, content: @Composable () -> Unit) {
    val state = rememberSwipeToDismissBoxState()
    SwipeToDismissBox(
        state = state,
        enableDismissFromStartToEnd = false,
        onDismiss = { onArchive() },
        backgroundContent = {
            if (state.dismissDirection == SwipeToDismissBoxValue.EndToStart) {
                Box(
                    Modifier
                        .fillMaxSize()
                        .background(LpmTheme.colors.blue)
                        .padding(end = 24.dp),
                    contentAlignment = Alignment.CenterEnd
                ) {
                    Icon(
                        painter = painterResource(R.drawable.ic_archive),
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(24.dp)
                    )
                }
            }
        }
    ) { content() }
}

/**
 * One terminal inside a project's deck: the tab's name carries the agent's state,
 * and the trailing edge holds the state's mark and how long it has been so. A seen
 * agent's row is gray.
 */
@Composable
fun ProjectTerminalRow(
    row: ProjectAgentRow,
    onOpen: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    onLongPress: (() -> Unit)? = null,
    onArchive: (() -> Unit)? = null,
    surface: Color = LpmTheme.colors.tertiarySystemGroupedBackground
) {
    val description = listOfNotNull(
        row.title,
        row.stateLabel,
        stringResource(ProjectsR.string.agent_seen).takeIf { row.seen },
        row.reading(System.currentTimeMillis()),
        row.provider.takeIf { it != row.title }
    ).joinToString(", ")
    val archiveLabel = stringResource(ProjectsR.string.agent_archive)
    Row(
        modifier = modifier
            .fillMaxWidth()
            .deckLine(
                enabled = enabled || onLongPress != null,
                surface = surface,
                onLongClick = onLongPress,
                onClick = { if (enabled) onOpen() }
            )
            .clearAndSetSemantics {
                contentDescription = description
                role = Role.Button
                if (onArchive != null) {
                    customActions = listOf(
                        CustomAccessibilityAction(archiveLabel) {
                            onArchive()
                            true
                        }
                    )
                }
            },
        horizontalArrangement = Arrangement.spacedBy(6.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Row(
            modifier = Modifier.weight(1f),
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            AgentToneText(
                text = row.name,
                state = row.state,
                modifier = Modifier.weight(1f, fill = false),
                style = LpmTheme.typography.subheadline,
                seen = row.seen,
                paused = row.pause != null,
                limited = row.limit != null,
                fork = row.fork
            )
            if (row.shared.isNotEmpty()) {
                Text(
                    text = "+${row.shared.size}",
                    style = LpmTheme.typography.caption2.copy(fontFeatureSettings = "tnum"),
                    color = LpmTheme.colors.secondaryLabel
                )
            }
        }
        AgentStatusTrail(row, style = LpmTheme.typography.footnote)
        DisclosureChevron()
    }
}

/**
 * A deck line's touch: no ripple, the line grays while pressed as an iOS list row
 * highlights, and it stands at least 44 dp tall.
 */
@Composable
internal fun Modifier.deckLine(
    enabled: Boolean = true,
    surface: Color = LpmTheme.colors.tertiarySystemGroupedBackground,
    onLongClick: (() -> Unit)? = null,
    onClick: () -> Unit
): Modifier {
    val interaction = remember { MutableInteractionSource() }
    val pressed by interaction.collectIsPressedAsState()
    return combinedClickable(
        interactionSource = interaction,
        indication = null,
        enabled = enabled,
        role = Role.Button,
        onLongClick = onLongClick,
        onClick = onClick
    )
        .background(
            if (pressed) {
                LpmTheme.colors.gray4
            } else {
                surface
            }
        )
        .heightIn(min = 44.dp)
        .padding(horizontal = 10.dp, vertical = 8.dp)
}
