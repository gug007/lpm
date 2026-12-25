package cx.lpm.mobile.core.model

/** The tabs of these projects whose agent waits for an answer, as (project, terminal). */
fun List<Project>.tabsNeedingYou(): Set<Pair<String, String>> = flatMapTo(mutableSetOf()) { p ->
    p.statusEntries
        .filter { it.paneID.isNotEmpty() && AgentState.of(it.value) == AgentState.NeedsYou }
        .map { p.name to it.paneID }
}

/** Whether it runs in one of [tabs], those whose agent stopped to ask something. */
fun Todo.needsYou(tabs: Set<Pair<String, String>>): Boolean =
    status == Todo.Status.Running && tabRef in tabs
