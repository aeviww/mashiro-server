<script setup>
definePageMeta({ key: route => route.path })
const route = useRoute()
const { data: session } = useSession()
const { data: user, error, refresh } = useFetch('/auth/users/' + encodeURIComponent(route.params.handle), { server: false, retry: 0 })
useHead({
  title: () => (user.value?.name || 'Профиль') + ' · mashiro',
  // Being open to people with a link is not the same as being in a search engine.
  meta: [{ name: 'robots', content: 'noindex, nofollow' }],
})
usePolling(() => { if (user.value) refresh() })
</script>

<template>
  <main class="pb-24">
    <div class="container-site">
      <PageHero v-if="error?.statusCode === 404" title="Страница не найдена" lead="Такого профиля нет, или его владелец закрыл доступ.">
        <NuxtLink to="/" class="pill-quiet">На главную</NuxtLink>
      </PageHero>
      <PageHero v-else-if="error && !user" title="Профиль не загрузился" lead="Сервис аккаунтов не ответил.">
        <button class="pill-white" @click="refresh()">Повторить</button>
      </PageHero>
      <SocialProfileSkeleton v-else-if="!user" />
      <SocialProfileView v-else :user="user">
        <NuxtLink v-if="user.relation === 'self'" to="/profile" class="pill-quiet">Это твоя страница</NuxtLink>
        <SocialFriendButton v-else :user="user" :signed-in="!!session?.user" @changed="refresh()" />
      </SocialProfileView>
    </div>
  </main>
</template>
