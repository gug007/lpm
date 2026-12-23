package cx.lpm.mobile.core.model

// A to-do the Mac put in an open tab's prompt box (iOS `TodoInTab`): it stays in To
// do, with the tab noted on it, until someone reads it there and sends it. The box's
// draft names it (ComposerTab.todo), so sending it from here runs it too.

/** The tab whose prompt box it waits in, unsent: its project and the tab's id. */
val Todo.waitingTab: Pair<String, String>?
    get() = if (status == Todo.Status.Todo) tabRef else null

/** The open tabs that run an agent: where a to-do can be sent. */
fun List<TerminalInfo>.agentTabs(): List<TerminalInfo> = filter { it.agentRunning }
