package cx.lpm.mobile.core.model

/** An answer to an `lpm generate` request, as it goes to the Mac. */
data class GenerateAnswer(
    val id: String,
    val decision: String,
    val prompt: String? = null,
    val key: String? = null
)
