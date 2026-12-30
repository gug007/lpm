package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

// Where each global skill not made in lpm came from, and whether its source has a
// newer version (lpm_skill_updates.rs).

/**
 * One skill's source: [kind] "skills" for one `npx skills add` installed, with [label]
 * the repository (`owner/repo`), or "git" for one linked in from a clone, with [label]
 * the clone's folder. [problem] says why the source couldn't be asked.
 */
data class SkillSource(
    val name: String,
    val kind: String,
    val label: String,
    val updateAvailable: Boolean = false,
    val problem: String? = null
) {
    val isGit: Boolean get() = kind == "git"

    companion object {
        fun parse(o: JsonObject): SkillSource = SkillSource(
            name = o.string("name").orEmpty(),
            kind = o.string("kind").orEmpty(),
            label = o.string("label").orEmpty(),
            updateAvailable = o.bool("updateAvailable") ?: false,
            problem = o.string("problem")?.ifEmpty { null }
        )
    }
}

/** Every source, and when the Mac last asked them (unix millis; null before the first time). */
data class SkillUpdates(val sources: List<SkillSource> = emptyList(), val checkedAt: Long? = null) {
    fun source(name: String): SkillSource? = sources.firstOrNull { it.name == name }

    fun updateAvailable(name: String): Boolean = source(name)?.updateAvailable == true

    companion object {
        fun parse(o: JsonObject): SkillUpdates = SkillUpdates(
            sources = o.list("sources", SkillSource::parse),
            checkedAt = o.numberLong("checkedAt")
        )
    }
}

/**
 * What a skill's newer version changes, its files read and nothing updated. [diff] holds
 * the lines of SKILL.md as a unified diff: "" when none change, null when its source
 * couldn't be read. [others]: its other files that differ; [problem]: why the source
 * couldn't be read, or read again.
 */
data class SkillChanges(
    val diff: String?,
    val others: List<String> = emptyList(),
    val url: String? = null,
    val problem: String? = null
) {
    companion object {
        fun parse(o: JsonObject): SkillChanges = SkillChanges(
            diff = o.string("diff"),
            others = o.strings("others").orEmpty(),
            url = o.string("url")?.ifEmpty { null },
            problem = o.string("problem")?.ifEmpty { null }
        )
    }
}

/** A skill `lpmSkillUpdate` couldn't update, and the sentence to show. */
data class SkillUpdateFailure(val name: String, val error: String) {
    companion object {
        fun parse(o: JsonObject): SkillUpdateFailure =
            SkillUpdateFailure(o.string("name").orEmpty(), o.string("error").orEmpty())
    }
}
