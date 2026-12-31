package cx.lpm.mobile.core.model

import kotlinx.serialization.json.JsonObject

/**
 * An agent's `lpm generate` waiting for a yes on the Mac: what it will make, from
 * which prompt, for how much and where it goes (iOS `GenerateRequest`). Only from a
 * Mac whose `features` has "generateApproval".
 */
data class GenerateRequest(
    val id: String,
    val kind: String,
    val agent: String,
    val project: String,
    val prompt: String,
    val model: String,
    val provider: String,
    val details: List<String>,
    val cost: String,
    val cents: Double,
    val out: String,
    /** The image it changes. */
    val source: GenerateSource?,
    val needsKey: String?,
    val keyLabel: String,
    val projectGrant: Boolean,
    val overLimit: Boolean,
    /** The limit in dollars "Allow up to $5 today" would set. */
    val raise: Int?,
    val today: String
) {
    val isSpeech: Boolean get() = kind == "speech"
    val who: String get() = agent.ifEmpty { "An agent" }

    /**
     * The project's yes is offered only once the key is there, and not past the limit,
     * where it would change nothing.
     */
    val allowsProject: Boolean get() = projectGrant && needsKey == null && !overLimit
    val raisesTo: Int? get() = raise.takeIf { needsKey == null }

    val title: String
        get() {
            if (needsKey == null) {
                val what = when {
                    isSpeech -> "make audio"
                    source != null -> "change an image"
                    else -> "make an image"
                }
                return "$who wants to $what"
            }
            val article = if (keyLabel.firstOrNull()?.lowercaseChar() in VOWELS) "an" else "a"
            return "Add $article $keyLabel key to make this ${if (isSpeech) "audio" else "image"}"
        }

    /** "Nano Banana 2.1 · Google · 16:9 · about 3¢". */
    val facts: String
        get() = (listOf("$model · $provider") + details + cost)
            .filter { it.isNotEmpty() }
            .joinToString(" · ")

    /** [place] is the project as the projects list names it. */
    fun primaryLabel(place: String): String = when {
        needsKey != null -> "Save and continue"
        allowsProject -> "Allow in $place"
        overLimit -> "Just this once"
        else -> "Allow"
    }

    /** The decision the primary button sends. */
    val primaryDecision: String get() = if (allowsProject) "project" else "once"

    /**
     * [prompt] as edited here, [key] as typed; the Mac hears of neither when there's
     * nothing new to say.
     */
    fun answer(decision: String, prompt: String? = null, key: String = ""): GenerateAnswer =
        GenerateAnswer(
            id = id,
            decision = decision,
            prompt = prompt?.trimmingWhitespace()
                ?.takeIf { it.isNotEmpty() && it != this.prompt },
            key = if (decision == "deny") null else key.trimmingWhitespace()
        )

    companion object {
        private val VOWELS = setOf('a', 'e', 'i', 'o', 'u')

        val GET_KEY_URLS = mapOf(
            "gemini" to "https://aistudio.google.com/apikey",
            "openai" to "https://platform.openai.com/api-keys"
        )

        fun parse(o: JsonObject): GenerateRequest? {
            val id = o.string("id")?.takeIf { it.isNotEmpty() } ?: return null
            return GenerateRequest(
                id = id,
                kind = o.string("kind") ?: "image",
                agent = o.string("agent").orEmpty(),
                project = o.string("project").orEmpty(),
                prompt = o.string("prompt").orEmpty(),
                model = o.string("model").orEmpty(),
                provider = o.string("provider").orEmpty(),
                details = o.strings("details").orEmpty(),
                cost = o.string("cost").orEmpty(),
                cents = o.number("cents") ?: 0.0,
                out = o.string("out").orEmpty(),
                source = o.obj("source")?.let(GenerateSource::parse),
                needsKey = o.string("needsKey")?.takeIf { it.isNotEmpty() },
                keyLabel = o.string("keyLabel").orEmpty(),
                projectGrant = o.bool("projectGrant") ?: false,
                overLimit = o.bool("overLimit") ?: false,
                raise = o.int("raise"),
                today = o.string("today").orEmpty()
            )
        }
    }
}
