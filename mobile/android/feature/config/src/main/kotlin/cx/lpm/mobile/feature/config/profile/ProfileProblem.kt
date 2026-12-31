package cx.lpm.mobile.feature.config.profile

import androidx.annotation.StringRes
import cx.lpm.mobile.core.model.trimmingWhitespace
import cx.lpm.mobile.feature.config.R

/** What keeps a profile from being saved. */
enum class ProfileProblem(@StringRes val words: Int) {
    NoName(R.string.config_profile_no_name),
    NameTaken(R.string.config_profile_name_taken),
    NoServices(R.string.config_profile_none_picked);

    companion object {
        fun of(name: String, others: List<String>, selected: List<String>): ProfileProblem? {
            val trimmed = name.trimmingWhitespace()
            return when {
                trimmed.isEmpty() -> NoName
                trimmed in others -> NameTaken
                selected.isEmpty() -> NoServices
                else -> null
            }
        }
    }
}
