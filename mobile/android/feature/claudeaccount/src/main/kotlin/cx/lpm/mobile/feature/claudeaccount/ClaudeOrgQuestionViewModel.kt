package cx.lpm.mobile.feature.claudeaccount

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.claude.ClaudeAccountsStore
import cx.lpm.mobile.core.data.claude.ClaudeOrgQuestion
import cx.lpm.mobile.core.data.session.MacSessions
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.stateIn

/** The question waiting in any open session: the Mac's own, or a visited machine's. */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel
class ClaudeOrgQuestionViewModel @Inject constructor(private val sessions: MacSessions) :
    ViewModel() {
    val question: StateFlow<ClaudeOrgQuestion?> = sessions.visits
        .flatMapLatest { visits ->
            val open = (visits + sessions.live).map { it.store<ClaudeAccountsStore>().state }
            combine(open) { states -> states.firstNotNullOfOrNull { it.question } }
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), null)

    fun answer(yes: Boolean) {
        val shown = question.value ?: return
        sessions.all.map { it.store<ClaudeAccountsStore>() }
            .firstOrNull { it.state.value.question === shown }
            ?.answerQuestion(yes)
    }
}
