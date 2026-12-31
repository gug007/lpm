package cx.lpm.mobile.feature.projects.talk

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.agents.AgentLaunchStore
import cx.lpm.mobile.core.data.dictation.DictationMeter
import cx.lpm.mobile.core.data.dictation.DictationState
import cx.lpm.mobile.core.data.dictation.DictationStore
import cx.lpm.mobile.core.data.projects.ProjectsStore
import cx.lpm.mobile.core.data.session.MacSession
import cx.lpm.mobile.core.data.talk.TalkState
import cx.lpm.mobile.core.data.talk.TalkStore
import cx.lpm.mobile.core.model.AgentModelOption
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.TalkStep
import cx.lpm.mobile.core.model.TalkVerb
import cx.lpm.mobile.core.model.TalkWhenChoice
import cx.lpm.mobile.core.model.part
import dagger.hilt.android.lifecycle.HiltViewModel
import javax.inject.Inject
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.stateIn

/** One row of a plan's Change menu: a project by name, or an agent by id. */
data class TalkChoice(val id: String, val title: String)

data class TalkUiState(
    /**
     * The button is on the list: the live Mac can turn a request into a plan. A Mac
     * that's away can't plan, but its sheet stays up through a dropped link.
     */
    val offered: Boolean = false,
    val talk: TalkState = TalkState(),
    /** Every project on the Mac, named as its list names them. */
    val projects: List<TalkChoice> = emptyList(),
    val agents: List<TalkChoice> = emptyList(),
    /** The models each agent offers, by agent id; none for an agent without a choice. */
    val models: Map<String, List<AgentModelOption>> = emptyMap(),
    /** Every service each project has, by project name, for a step's services menu. */
    val services: Map<String, List<String>> = emptyMap()
) {
    val open: Boolean get() = talk.open

    fun projectTitle(name: String): String = projects.firstOrNull { it.id == name }?.title ?: name

    /** Every project, the ones a part's sentence could mean first. */
    fun projectChoices(candidates: List<String>): List<TalkChoice> {
        val meant = candidates.mapNotNull { name -> projects.firstOrNull { it.id == name } }
        return (meant + projects).distinctBy { it.id }
    }

    fun agentLabel(id: String): String = agents.firstOrNull { it.id == id }?.title ?: id

    /** A send plan's tab, as the desktop names it: its project, then its own name. */
    fun tabTitle(key: String): String {
        val tab = talk.tabs.firstOrNull { it.key == key } ?: return "Which agent?"
        return "${projectTitle(tab.project)} · ${tab.label.ifEmpty { agentLabel(tab.agent) }}"
    }

    val tabs: List<TalkChoice> get() = talk.tabs.map { TalkChoice(it.key, tabTitle(it.key)) }

    /** A step's project and what it acts on, as one line. */
    fun stepLine(step: TalkStep): String {
        val project = projectTitle(step.project)
        if (step.verb == TalkVerb.Action) return "${step.label.ifEmpty { step.action }} · $project"
        val services = if (step.services.isEmpty()) {
            "every service"
        } else {
            step.services.joinToString(
                ", "
            )
        }
        return "$project · $services"
    }
}

/** The Talk button on the live Mac's projects list and its sheet (iOS `TalkButton`). */
@HiltViewModel
class TalkViewModel @Inject constructor(
    session: MacSession,
    private val dictation: DictationStore
) : ViewModel() {
    private val talk: TalkStore = session.store()

    val dictationState: StateFlow<DictationState> get() = dictation.state
    val dictationMeter: DictationMeter get() = dictation.meter
    val needsMicrophone: Boolean get() = dictation.needsMicrophone

    val uiState: StateFlow<TalkUiState> = combine(
        talk.state,
        session.store<ProjectsStore>().state,
        session.store<AgentLaunchStore>().state,
        session.state,
        session.link.views
    ) { t, p, agents, s, link ->
        val listed = p.projects
        TalkUiState(
            offered = t.offered(listed.isNotEmpty(), s.isReady, link.quietReconnect),
            talk = t,
            projects = listed.map { TalkChoice(it.name, it.label.ifEmpty { it.name }) },
            agents = agents.options.orEmpty().map { TalkChoice(it.id, it.label) },
            models = agents.options.orEmpty().associate { it.id to it.models.orEmpty() },
            services = listed.associate { project ->
                project.name to
                    project.allServices.map { it.name }
            }
        )
    }.stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), TalkUiState())

    fun begin() = talk.begin()

    /** The sentence goes with the sheet, so a take that's still running goes too. */
    fun close() {
        talk.close()
        abandonDictation()
    }

    /** Cancel: back to the plan a change was being said to, or the sheet shut. */
    fun cancel() {
        abandonDictation()
        talk.cancel()
    }

    fun editSentence() = talk.editSentence()

    fun sayAgain() = talk.sayAgain()

    fun startChange() = talk.startChange()

    /** After an answer, an empty field; true when the question was spoken, for a new take. */
    fun askAgain(): Boolean {
        val again = talk.state.value.spoken
        talk.askAgain()
        return again
    }

    fun setText(text: String) = talk.setText(text)

    fun makePlan() = talk.makePlan()

    fun setProject(name: String, part: Int?) = talk.setProject(name, part)

    fun setAgent(id: String, part: Int?) = talk.setAgent(id, part)

    fun setModel(value: String, part: Int?) = talk.setModel(value, part)

    fun setEffort(value: String, part: Int?) = talk.setEffort(value, part)

    fun setLabel(label: String, part: Int?) = talk.setLabel(label, part)

    fun setPrompt(prompt: String, part: Int?) = talk.setPrompt(prompt, part)

    fun setTab(key: String, part: Int?) = talk.setTab(key, part)

    fun setWhen(choice: TalkWhenChoice, part: Int?) = talk.setWhen(choice, part)

    fun setAt(at: Long, part: Int?) = talk.setAt(at, part)

    fun setStepVerb(index: Int, verb: TalkVerb, part: Int?) = talk.setStepVerb(index, verb, part)

    /** A service ticked or cleared in a step's list; `null` picks every service. */
    fun toggleStepService(index: Int, name: String?, part: Int?) {
        val step = talk.state.value.plan?.part(part)?.steps?.getOrNull(index) ?: return
        talk.toggleStepService(index, name, uiState.value.services[step.project].orEmpty(), part)
    }

    fun moveStep(from: Int, to: Int, part: Int?) = talk.moveStep(from, to, part)

    fun addStep(part: Int?) = talk.addStep(part)

    fun removeStep(index: Int, part: Int?) = talk.removeStep(index, part)

    fun dropPart(index: Int) = talk.dropPart(index)

    fun approve() = talk.approve()

    fun startDictation() = dictation.start(
        DICTATION_OWNER,
        SessionKey.Live,
        hint = DICTATION_HINT,
        insert = talk::insertDictated
    )

    fun stopDictation() = dictation.stop()

    fun cancelDictation() = dictation.cancel()

    fun resendDictation() = dictation.resend()

    fun refuseDictation() = dictation.refuse(DICTATION_OWNER)

    fun abandonDictation() = dictation.abandon(DICTATION_OWNER)

    companion object {
        const val DICTATION_OWNER = "talk"

        /** Asks the Mac's take to listen for the names a Talk sentence holds. */
        const val DICTATION_HINT = "talk"
    }
}
