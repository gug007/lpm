package cx.lpm.mobile.core.demo

/** Where a global skill not made in lpm came from (lpm_skill_sources.rs). */
internal data class DemoSkillSource(
    val name: String,
    val kind: String,
    val label: String,
    var updateAvailable: Boolean
)

/**
 * The desktop's sample: find-docs from skills.sh with a newer version there, and
 * playwright-cli linked in from a clone that's up to date.
 */
internal fun skillSourcesSeed() = mutableListOf(
    DemoSkillSource("find-docs", "skills", "acme/agent-skills", updateAvailable = true),
    DemoSkillSource("playwright-cli", "git", "~/code/agent-skills", updateAvailable = false)
)

private val SKILL_VERBS = listOf("lpmSkillShare", "lpmSkillUpdates", "lpmSkillUpdate")

/**
 * Demo handlers for sharing the global list's other skills and updating them from their
 * source (lpm_skill_updates.rs, and the desktop demo's skillUpdates.ts). The sources are
 * checked once, on the first ask, and an update reaches its source's version at once.
 */
internal fun DemoServer.registerSkillUpdateHandlers() {
    for (verb in SKILL_VERBS) register(verb) { o -> answerSkills(verb, o) }
}

private fun DemoServer.answerSkills(verb: String, o: Dict) {
    val project = o.string("project") ?: ""
    val reply = commandReply(verb, project, o) { skillsReply(verb, project, o) }
    // An update runs the source's own tool on the Mac, so it takes a moment.
    val delay = if (verb == "lpmSkillUpdate") 1.5 else 0.2
    pushAfter(delay, reply)
    val changed = verb == "lpmSkillShare" || (reply["updated"] as? List<*>).orEmpty().isNotEmpty()
    if (reply["ok"] != true || !changed) return
    pushAfter(delay, mapOf("t" to "lpmCommandsChanged", "project" to ""))
}

private fun DemoServer.skillsReply(verb: String, project: String, o: Dict): Dict = when (verb) {
    "lpmSkillShare" -> {
        val name = o.string("name") ?: ""
        val on = o.bool("shared") == true
        updateCommands(project, "global") { list ->
            val other = list.others.firstOrNull { it.name == name }
            if (other != null) {
                other.shared = on
            } else if (on) {
                throw DemoCommandError("/$name isn't in this list any more.")
            }
        }
        mapOf("lists" to commandLists(project))
    }

    "lpmSkillUpdate" -> {
        val updated = mutableListOf<String>()
        val failed = mutableListOf<Dict>()
        val listed = listedSources()
        for (name in o.strings("names").orEmpty()) {
            val source = world.skillSources.firstOrNull { it.name == name }
            if (source != null && name in listed) {
                source.updateAvailable = false
                updated += name
            } else {
                failed +=
                    mapOf("name" to name, "error" to "/$name has no source lpm can update it from.")
            }
        }
        mapOf("updated" to updated, "failed" to failed, "updates" to skillUpdates())
    }

    else -> mapOf("updates" to skillUpdates())
}

/**
 * Every source the global list's other skills have; one without a source, or converted
 * to an lpm skill, isn't listed.
 */
private fun DemoServer.skillUpdates(): Dict {
    val listed = listedSources()
    val checkedAt = world.skillsCheckedAt ?: nowMillis()
    world.skillsCheckedAt = checkedAt
    return mapOf(
        "sources" to world.skillSources.filter { it.name in listed }.map { s ->
            mapOf(
                "name" to s.name,
                "kind" to s.kind,
                "label" to s.label,
                "updateAvailable" to s.updateAvailable
            )
        },
        "checkedAt" to checkedAt
    )
}

private fun DemoServer.listedSources(): Set<String> {
    val others = world.commandsGlobal.others.map { it.name }.toSet()
    return world.skillSources.map { it.name }.filter { it in others }.toSet()
}
