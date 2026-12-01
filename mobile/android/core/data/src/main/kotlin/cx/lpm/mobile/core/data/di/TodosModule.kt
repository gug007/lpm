package cx.lpm.mobile.core.data.di

import cx.lpm.mobile.core.data.session.SessionStore
import cx.lpm.mobile.core.data.todos.TodosStore
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.components.SingletonComponent
import dagger.multibindings.IntoSet

/** The Mac's to-dos. */
@Module
@InstallIn(SingletonComponent::class)
object TodosModule {
    @Provides
    @IntoSet
    fun todosStoreFactory(): SessionStore.Factory = SessionStore.Factory(::TodosStore)
}
