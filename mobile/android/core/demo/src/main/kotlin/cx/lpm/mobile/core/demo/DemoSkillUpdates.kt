package cx.lpm.mobile.core.demo

/** Where a global skill not made in lpm came from (lpm_skill_sources.rs). */
internal data class DemoSkillSource(
    val name: String,
    val kind: String,
    val label: String,
    var updateAvailable: Boolean,
    /** What its newer version says in place of the preview, and where it is. */
    val newer: DemoSkillNewer? = null
)

internal data class DemoSkillNewer(val preview: String, val others: List<String>, val url: String)

/**
 * The desktop's sample: find-docs from skills.sh with a newer version there, and
 * playwright-cli linked in from a clone that's up to date.
 */
internal fun skillSourcesSeed() = mutableListOf(
    DemoSkillSource(
        "find-docs",
        "skills",
        "acme/agent-skills",
        updateAvailable = true,
        newer = DemoSkillNewer(
            preview = "Find the official docs for the version this project uses.\n" +
                "Quote the relevant section and link to it.",
            others = listOf("references/sites.md"),
            url = "https://github.com/acme/agent-skills/tree/HEAD/skills/find-docs"
        )
    ),
    DemoSkillSource("playwright-cli", "git", "~/code/agent-skills", updateAvailable = false)
)

private val SKILL_VERBS =
    listOf("lpmSkillShare", "lpmSkillUpdates", "lpmSkillChanges", "lpmSkillUpdate")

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
    // An update runs the source's own tool on the Mac, and What changed asks the
    // source, so both take a moment.
    val delay = when (verb) {
        "lpmSkillUpdate" -> 1.5
        "lpmSkillChanges" -> 0.6
        else -> 0.2
    }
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

    "lpmSkillChanges" -> mapOf("changes" to skillChanges(o.string("name") ?: ""))

    "lpmSkillUpdate" -> {
        val updated = mutableListOf<String>()
        val failed = mutableListOf<Dict>()
        val listed = listedSources()
        for (name in o.strings("names").orEmpty()) {
            val source = world.skillSources.firstOrNull { it.name == name }
            if (source != null && name in listed) {
                source.updateAvailable = false
                source.newer?.let { newer ->
                    world.commandsGlobal.others.firstOrNull { it.name == name }?.preview =
                        newer.preview
                }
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

/** The one line of the skill's preview, as its newer version words it. */
private fun DemoServer.skillChanges(name: String): Dict {
    val skill = world.commandsGlobal.others.firstOrNull { it.name == name }
    val newer = world.skillSources.firstOrNull { it.name == name }?.newer
    if (skill == null || newer == null) {
        throw DemoCommandError("/$name has no source lpm can compare it with.")
    }
    val old = skill.preview.split("\n").filter { it.isNotEmpty() }.map { "-$it" }
    val new = newer.preview.split("\n").filter { it.isNotEmpty() }.map { "+$it" }
    val head = listOf(
        "--- a/SKILL.md",
        "+++ b/SKILL.md",
        "@@ -3,${3 + old.size} +3,${3 + new.size} @@",
        " description: ${skill.description}",
        " ---",
        " "
    )
    val same = skill.preview == newer.preview
    return mapOf(
        "diff" to if (same) "" else (head + old + new).joinToString("\n") + "\n",
        "others" to newer.others,
        "url" to newer.url,
        "problem" to null
    )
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
