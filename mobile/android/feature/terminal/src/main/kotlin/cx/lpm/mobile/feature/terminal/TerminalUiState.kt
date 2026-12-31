package cx.lpm.mobile.feature.terminal

import cx.lpm.mobile.core.data.link.LinkStatusLine
import cx.lpm.mobile.core.data.mac.LastAnswer
import cx.lpm.mobile.core.data.terminals.SavedAgentTab
import cx.lpm.mobile.core.data.terminals.TerminalEnding
import cx.lpm.mobile.core.model.AgentPause
import cx.lpm.mobile.core.model.AgentState
import cx.lpm.mobile.core.model.ConversationViewMode
import cx.lpm.mobile.core.model.GitSnapshot
import cx.lpm.mobile.core.model.HandoffAgent
import cx.lpm.mobile.core.model.LimitStop
import cx.lpm.mobile.core.model.Project
import cx.lpm.mobile.core.model.TerminalInfo
import cx.lpm.mobile.core.model.TerminalRun
import cx.lpm.mobile.core.model.TerminalViewMode
import cx.lpm.mobile.feature.terminal.settings.TerminalLook

data class TerminalUiState(
    val terminal: TerminalInfo? = null,
    val project: Project? = null,
    /** The project's terminal list has arrived: a missing terminal is gone, not loading. */
    val listLoaded: Boolean = false,
    /** This phone renders the terminal live; otherwise "take control" shows. */
    val controlled: Boolean = true,
    val ownerLabel: String = "",
    val ended: TerminalEnding? = null,
    /** The project's list still holds the terminal: the Mac has its tab. */
    val listed: Boolean = false,
    /** The Mac runs an ended terminal again in its tab. */
    val canRestart: Boolean = false,
    /** lpm restarted and this is the tab it reopened in the old one's place: say so for a moment. */
    val reopened: Boolean = false,
    /** The Claude account the tab's conversation is moving to, while it moves: covers the terminal. */
    val accountMove: String? = null,
    /** The usage limit the tab's Claude turn stopped at, while the Mac lists it. */
    val limitStop: LimitStop? = null,
    /** The Mac can move the tab's conversation to another of its Claude accounts. */
    val canSwitchAccount: Boolean = false,
    /** The agents the Mac can continue the tab's conversation in (`continueInAgent`). */
    val continueAgents: List<HandoffAgent> = emptyList(),
    /** The Mac can fork the tab's session into a new tab, or into a copy of the project. */
    val canFork: Boolean = false,
    val canForkCopy: Boolean = false,
    /** The Mac opens a terminal with a command typed at its prompt, for Run in Terminal. */
    val canTypeInNewTerminal: Boolean = false,
    /** The Mac lists the tab's conversation, so the screen can show that instead. */
    val offersConversation: Boolean = false,
    val viewMode: TerminalViewMode = TerminalViewMode.Conversation,
    val conversationView: ConversationViewMode = ConversationViewMode.Normal,
    val connectionReady: Boolean = true,
    /** What the phone kept of the tab, while the Mac is away. */
    val saved: SavedAgentTab? = null,
    /** Something live has been on screen. */
    val live: Boolean = false,
    /** The conversation was read earlier, so there's one to show. */
    val conversationRead: Boolean = false,
    /** The tab's screen is kept for when the Mac is away. */
    val keepsScreen: Boolean = false,
    /** Replaces the agent's timing under the title while the Mac isn't connected. */
    val statusLine: LinkStatusLine? = null,
    val look: TerminalLook = TerminalLook(),
    /** The project by its label, named over the tab's title. */
    val projectLabel: String = "",
    /** How long the tab's agent has been at it; null for a plain shell. */
    val agent: AgentTiming? = null,
    /** The command running here, once the Mac will tell when it ends. */
    val tells: TerminalRun? = null,
    /** Another of the live Mac's agents has a tab the title can switch to; never in a visit. */
    val switchesAgents: Boolean = false,
    /** The project's working tree, for the title's changes line; null until it loads. */
    val git: GitSnapshot? = null,
    /** The project's snapshot is on its way. */
    val gitLoading: Boolean = false,
    /** Changes on a Mac switch, when a missing terminal is asked for again. */
    val activeMacId: String? = null
) {
    /** What stands in for the terminal: nothing live came up and the Mac is away. */
    val kept: SavedAgentTab? get() = saved?.takeUnless { live }

    /** The last answer covers the terminal; a conversation read earlier says more. */
    val keptAnswer: LastAnswer?
        get() = kept?.answer?.takeIf {
            !(showsConversation && conversationRead) &&
                (viewMode == TerminalViewMode.Conversation || kept?.screen == null)
        }

    /** The "…" menu offers Terminal and Conversation. */
    val offersView: Boolean
        get() = offersConversation || (kept?.screen != null && kept?.answer != null)

    /** The conversation covers the terminal. */
    val showsConversation: Boolean
        get() = offersConversation && viewMode == TerminalViewMode.Conversation

    /**
     * The composer shows for a terminal whose process lives, and that this phone drives
     * or shows as a chat, which reads and sends without holding control.
     */
    val showsComposer: Boolean get() = (controlled || showsConversation) && ended == null

    /** The limit bar above the composer, for a tab still running and not on its way elsewhere. */
    val shownLimitStop: LimitStop? get() = limitStop?.takeIf {
        ended == null && accountMove == null
    }

    /** How it ended, while the Mac still has its tab to run again or close from here. */
    val endedHere: TerminalEnding? get() = ended?.takeIf {
        !it.restarted && listed &&
            accountMove == null
    }
}

/**
 * What the tab's agent is doing, and in millis when its reading counts from and
 * when it froze once the turn ended. [pause] is set while the turn sits stopped
 * beside background shells.
 */
data class AgentTiming(
    val state: AgentState,
    val since: Long,
    val until: Long?,
    val pause: AgentPause? = null
)
