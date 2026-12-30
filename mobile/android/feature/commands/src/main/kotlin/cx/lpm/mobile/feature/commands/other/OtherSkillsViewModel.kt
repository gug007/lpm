package cx.lpm.mobile.feature.commands.other

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import cx.lpm.mobile.core.data.commands.CommandOutcome
import cx.lpm.mobile.core.data.commands.LpmCommandsStore
import cx.lpm.mobile.core.data.session.MacSessions
import cx.lpm.mobile.core.model.CommandScope
import cx.lpm.mobile.core.model.Haptic
import cx.lpm.mobile.core.model.HapticCue
import cx.lpm.mobile.core.model.LpmCommandList
import cx.lpm.mobile.core.model.OtherSpot
import cx.lpm.mobile.core.model.SessionKey
import cx.lpm.mobile.core.model.next
import cx.lpm.mobile.feature.commands.CommandsWatch
import cx.lpm.mobile.feature.commands.ui.SkillsReading
import dagger.assisted.Assisted
import dagger.assisted.AssistedFactory
import dagger.assisted.AssistedInject
import dagger.hilt.android.lifecycle.HiltViewModel
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.flatMapLatest
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

/** The skills not made in lpm in one list's places (iOS `OtherSkillsScreen`). */
@OptIn(ExperimentalCoroutinesApi::class)
@HiltViewModel(assistedFactory = OtherSkillsViewModel.Factory::class)
class OtherSkillsViewModel @AssistedInject constructor(
    @Assisted val project: String,
    @Assisted val scope: CommandScope,
    @Assisted session: SessionKey,
    sessions: MacSessions
) : ViewModel() {
    internal val watch = CommandsWatch(sessions, session, project)

    val reading: StateFlow<SkillsReading> = watch.reading(viewModelScope)

    val list: StateFlow<LpmCommandList> = sessions.session(session)
        .flatMapLatest { s ->
            s?.store<LpmCommandsStore>()?.state?.map { state ->
                state.lists[project]?.list(scope) ?: LpmCommandList()
            } ?: flowOf(LpmCommandList())
        }
        .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000), LpmCommandList())

    /** Where the list's skills came from, and the ones updating. */
    val sources: StateFlow<SkillSourcesUi> = sessions.sourcesUi(session, scope, viewModelScope)

    private val mutableError = MutableStateFlow<String?>(null)

    /** A change the Mac refused. */
    val error: StateFlow<String?> = mutableError.asStateFlow()

    private val mutableHaptic = MutableStateFlow<HapticCue?>(null)

    /** What a finished update makes the phone feel. */
    val haptic: StateFlow<HapticCue?> = mutableHaptic.asStateFlow()

    val canChange: Boolean get() = watch.store?.otherSkillsAvailable == true

    /** A global one can be shared with the person's other computers and updated. */
    val canShare: Boolean
        get() = scope == CommandScope.Global && watch.store?.skillUpdatesAvailable == true

    /** The Mac can say what an update changes. */
    val canSeeChanges: Boolean get() = watch.store?.skillChangesAvailable == true

    fun retry() {
        watch.store?.load(project)
    }

    fun dismissError() {
        mutableError.value = null
    }

    fun move(name: String, spot: OtherSpot) {
        val store = watch.store ?: return
        change { store.moveOther(project, scope, name, spot) }
    }

    fun convert(name: String, onDone: () -> Unit) {
        val store = watch.store ?: return
        change(onDone) { store.convert(project, scope, name, toLpm = true) }
    }

    /** [onDone] runs either way, once the Mac answered. */
    fun share(name: String, shared: Boolean, onDone: () -> Unit) {
        val store = watch.store ?: return onDone()
        change(onDone, onFailed = onDone) { store.share(project, name, shared) }
    }

    fun update(names: List<String>) {
        val store = watch.store ?: return
        change(cue = true) { store.update(project, names) }
    }

    private fun change(
        onDone: () -> Unit = {},
        onFailed: () -> Unit = {},
        cue: Boolean = false,
        op: suspend () -> CommandOutcome<Unit>
    ) {
        viewModelScope.launch {
            when (val outcome = op()) {
                is CommandOutcome.Done -> {
                    if (cue) mutableHaptic.update { it.next(Haptic.Success) }
                    onDone()
                }

                is CommandOutcome.Failed -> {
                    if (cue) mutableHaptic.update { it.next(Haptic.Error) }
                    mutableError.value = outcome.error
                    onFailed()
                }
            }
        }
    }

    @AssistedFactory
    interface Factory {
        fun create(project: String, scope: CommandScope, session: SessionKey): OtherSkillsViewModel
    }
}
