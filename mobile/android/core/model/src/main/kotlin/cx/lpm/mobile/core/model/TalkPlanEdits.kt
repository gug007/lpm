package cx.lpm.mobile.core.model

/** Part [part] of a plan of several, or the plan itself when [part] is null. */
fun TalkPlan.part(part: Int?): TalkPlan? = if (part == null) this else parts.getOrNull(part)

/** The plan with part [part] (the plan itself when null) changed. */
fun TalkPlan.editing(part: Int?, change: (TalkPlan) -> TalkPlan): TalkPlan = when {
    part == null -> change(this)

    part in parts.indices -> copy(
        parts = parts.mapIndexed { i, p ->
            if (i ==
                part
            ) {
                change(p)
            } else {
                p
            }
        }
    )

    else -> this
}

/** Every prompt as it goes to the Mac, without the space around it. */
fun TalkPlan.trimmed(): TalkPlan =
    copy(prompt = prompt.trimmingWhitespace(), parts = parts.map { it.trimmed() })

/** A part dropped; the one left becomes the plan, its projects to pick from the plan's. */
fun TalkPlan.dropping(part: Int): Pair<TalkPlan, List<String>?> {
    val left = parts.filterIndexed { i, _ -> i != part }
    val only = left.singleOrNull() ?: return copy(parts = left) to null
    return only.copy(candidates = emptyList()) to only.candidates
}

/** Another agent, keeping the model and effort level only where it offers them, as New Tab does. */
fun TalkPlan.withAgent(id: String, options: List<AgentOption>): TalkPlan =
    picking(id, model, options)

/** Another model, keeping the effort level only where it takes it. */
fun TalkPlan.withModel(value: String, options: List<AgentOption>): TalkPlan =
    picking(agent, value, options)

private fun TalkPlan.picking(id: String, model: String, options: List<AgentOption>): TalkPlan {
    val option = options.firstOrNull { it.id == id }
    val pick = option?.let { NewTabPick(id).choosing(model, effort, it) }
    return copy(agent = id, model = pick?.model.orEmpty(), effort = pick?.effort.orEmpty())
}

fun TalkPlan.movingStep(from: Int, to: Int): TalkPlan {
    if (from == to || from !in steps.indices || to !in steps.indices) return this
    val moved = steps.toMutableList()
    moved.add(to, moved.removeAt(from))
    return copy(steps = moved)
}

/** "+ Step": every service of the first step's project started. */
fun TalkPlan.addingStep(): TalkPlan {
    val first = steps.firstOrNull() ?: return this
    return copy(steps = steps + TalkStep(TalkVerb.Start, first.project))
}

fun TalkPlan.editingStep(index: Int, change: (TalkStep) -> TalkStep): TalkPlan =
    copy(steps = steps.mapIndexed { i, s -> if (i == index) change(s) else s })

/**
 * A service ticked or cleared in a step's list of [all] the project's services; none
 * ticked means every one, and ticking the last of them comes back to that.
 */
fun TalkStep.togglingService(name: String, all: List<String>): TalkStep {
    val next = if (name in services) services - name else services + name
    return copy(services = if (next.size == all.size) emptyList() else all.filter { it in next })
}
