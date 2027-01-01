<script setup>
useHead({ title: 'Друзья · mashiro' })
const { data, error, refresh } = useFriends()
const handle = ref('')
const message = ref('')
const busy = ref(false)
usePolling(() => { if (data.value) refresh() })

async function act(method, target) {
  if (busy.value) return false
  busy.value = true
  message.value = ''
  try {
    await $fetch('/auth/friends/' + encodeURIComponent(target), { method, retry: 0 })
    await refresh()
    return true
  } catch (error) {
    message.value = error.statusCode === 404 ? 'Такого профиля нет, или он приватный.'
      : error.statusCode === 429 ? 'Слишком много запросов. Подожди минуту.' : 'Не получилось. Попробуй ещё раз.'
    return false
  } finally {
    busy.value = false
  }
}

async function add() {
  // A pasted link works as well as a name.
  const name = handle.value.trim().toLowerCase().replace(/^.*\/u\//, '').replace(/^@/, '').replace(/[/?#].*$/, '')
  if (!/^[a-z0-9_]{3,24}$/.test(name)) {
    message.value = 'В имени от 3 до 24 знаков: латинские буквы, цифры и «_».'
    return
  }
  if (await act('POST', name)) {
    handle.value = ''
    message.value = 'Готово. @' + name + (data.value.friends.some(f => f.handle === name) ? ' теперь в друзьях.' : ' увидит твою заявку.')
  }
}
</script>

<template>
  <main class="pb-24">
    <div class="container-site">
      <PageHero title="Друзья" lead="Друзья видят на твоей странице только то, что ты им открыл.">
        <NuxtLink v-if="error?.statusCode === 401" to="/?login=theme" class="pill-white">Войти</NuxtLink>
        <button v-else-if="error && !data" class="pill-white" @click="refresh()">Повторить загрузку</button>
        <form v-else-if="data" class="w-full sm:w-100" @submit.prevent="add">
          <div class="flex rounded-full border border-white/10 bg-(--mashiro-tabs) p-1 focus-within:border-accent">
            <input v-model="handle" aria-label="Имя или ссылка на профиль" placeholder="@имя или ссылка" autocapitalize="off" autocomplete="off" spellcheck="false" maxlength="120"
              class="min-w-0 flex-1 bg-transparent px-4 outline-none placeholder:text-muted">
            <button class="pill-white !px-5 !py-2.5 text-sm" :disabled="busy || !handle.trim()">Добавить</button>
          </div>
          <p class="mt-2 min-h-5 text-sm" :class="message ? 'text-accent' : 'text-muted'" role="status">{{ message || 'Человек увидит в заявке твоё имя на сайте.' }}</p>
        </form>
      </PageHero>

      <div v-if="!data && !error" role="status" aria-label="Загружаем друзей" class="space-y-3"><div v-for="n in 3" :key="n" class="skeleton h-19 !rounded-3xl" /></div>
      <div v-if="data" class="space-y-10">
        <section v-if="data.incoming.length" class="rounded-3xl bg-panel p-2 sm:p-4">
          <div>
            <h2 class="px-2 pb-2 text-xl font-bold tracking-tight">Хотят добавить тебя</h2>
            <div v-for="user in data.incoming" :key="user.handle" class="flex flex-wrap items-center gap-3 p-2">
              <NuxtLink :to="'/u/' + user.handle" class="flex min-w-0 flex-1 basis-52 items-center gap-3 hover:text-accent">
                <UserAvatar :user="user" class="size-12 text-xl" /><b class="truncate">{{ user.name }}</b>
              </NuxtLink>
              <button class="pill-white !px-4 !py-2 text-sm" :disabled="busy" @click="act('POST', user.handle)">Принять</button>
              <button class="pill-quiet !px-4 !py-2" :disabled="busy" @click="act('DELETE', user.handle)">Отклонить</button>
            </div>
          </div>
        </section>
        <section class="rounded-3xl bg-panel p-2 sm:p-4">
          <div>
            <p v-if="!data.friends.length" class="px-3 py-6 text-muted">Пока никого. Узнай у друга его @имя в mashiro и добавь выше.</p>
            <NuxtLink v-for="user in data.friends" :key="user.handle" :to="'/u/' + user.handle" class="flex items-center gap-4 rounded-2xl p-3 hover:bg-white/5">
              <UserAvatar :user="user" class="size-13 text-xl" />
              <span class="min-w-0 flex-1">
                <b class="block truncate text-lg">{{ user.name }}</b>
                <span class="flex min-w-0 text-sm"><SocialPresence :user="user" /></span>
              </span>
              <SocialTrackCover v-if="user.track" :track="user.track" class="w-12 rounded-lg" />
            </NuxtLink>
          </div>
        </section>
        <section v-if="data.outgoing.length">
          <h2 class="mb-2 px-3 text-lg font-bold">Ждут ответа</h2>
          <div v-for="user in data.outgoing" :key="user.handle" class="flex items-center gap-3 px-3 py-2">
            <UserAvatar :user="user" class="size-10" /><span class="min-w-0 flex-1 truncate">{{ user.name }}</span>
            <button class="text-sm text-muted hover:text-accent" :disabled="busy" @click="act('DELETE', user.handle)">Отменить</button>
          </div>
        </section>
      </div>
    </div>
  </main>
</template>
