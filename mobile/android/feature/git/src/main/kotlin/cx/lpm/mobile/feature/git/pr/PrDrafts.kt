package cx.lpm.mobile.feature.git.pr

import cx.lpm.mobile.core.data.prefs.AppPreferences
import cx.lpm.mobile.core.data.prefs.PreferenceKeys
import cx.lpm.mobile.core.model.long
import cx.lpm.mobile.core.model.string
import java.time.Clock
import javax.inject.Inject
import javax.inject.Singleton
import kotlinx.serialization.json.Json
import kotlinx.serialization.json.JsonElement
import kotlinx.serialization.json.JsonObject
import kotlinx.serialization.json.buildJsonObject
import kotlinx.serialization.json.jsonObject
import kotlinx.serialization.json.put

/** A pull request being written, and when, in unix seconds. */
data class KeptPrDraft(val title: String, val body: String, val savedAt: Long) {
    internal val hasText: Boolean get() = title.isNotBlank() || body.isNotBlank()
}

/**
 * The pull request being written for each branch, kept on this phone so that closing its
 * sheet doesn't lose it (iOS `PrDrafts`, the desktop's `prDrafts.ts`).
 */
@Singleton
class PrDrafts @Inject constructor(private val prefs: AppPreferences, private val clock: Clock) {
    fun draft(place: String): KeptPrDraft? = saved()[place]

    fun save(place: String, title: String, body: String) {
        val all = saved()
        // Bringing a draft back isn't writing it: it keeps the time it was written.
        if (all[place]?.let { it.title == title && it.body == body } == true) return
        val draft = KeptPrDraft(title, body, now())
        if (!draft.hasText && place !in all) return
        write(if (draft.hasText) all + (place to draft) else all - place)
    }

    fun clear(place: String) = save(place, "", "")

    fun now(): Long = clock.millis() / MILLIS

    private fun write(all: Map<String, KeptPrDraft>) = prefs.setString(
        PreferenceKeys.PR_DRAFTS,
        JsonObject(
            all.mapValues { (_, draft) ->
                buildJsonObject {
                    put("title", draft.title)
                    put("body", draft.body)
                    put("savedAt", draft.savedAt)
                }
            }
        ).toString()
    )

    private fun saved(): Map<String, KeptPrDraft> {
        val text = prefs.string(PreferenceKeys.PR_DRAFTS) ?: return emptyMap()
        val all = runCatching { Json.parseToJsonElement(text).jsonObject.mapValues(::parse) }
        return all.getOrDefault(emptyMap()).filterValues { now() - it.savedAt < KEPT_SECONDS }
    }

    private fun parse(entry: Map.Entry<String, JsonElement>) = entry.value.jsonObject.let {
        KeptPrDraft(
            title = it.string("title").orEmpty(),
            body = it.string("body").orEmpty(),
            savedAt = it.long("savedAt") ?: 0
        )
    }

    companion object {
        private const val MILLIS = 1_000L
        private const val KEPT_SECONDS = 14L * 24 * 60 * 60

        /** [mac] is the computer the project is on: two can have one of the same name. */
        fun place(mac: String?, project: String, branch: String): String =
            listOf(mac.orEmpty(), project, branch).joinToString("\n")
    }
}
