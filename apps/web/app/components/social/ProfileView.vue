<script setup>
const props = defineProps({ user: { type: Object, required: true }, own: Boolean })
const owner = computed(() => props.own && props.user.relation === 'self')
const empty = computed(() => !props.user.track && !props.user.history && !props.user.stats)
</script>

<template>
  <div class="pt-6">
    <SocialBanner :user="user" />
    <header class="relative flex flex-wrap items-end gap-x-6 gap-y-4 px-1 sm:px-7">
      <div class="-mt-12 shrink-0 rounded-full bg-page p-1.5 sm:-mt-16">
        <UserAvatar :user="user" class="size-24 bg-control! text-4xl sm:size-36 sm:text-6xl" />
      </div>
      <div class="min-w-0 flex-1 basis-60 pt-3">
        <slot name="title"><h1 class="page-title wrap-anywhere">{{ user.name }}</h1></slot>
        <p class="mt-1 flex flex-wrap gap-x-4 gap-y-1 text-muted">
          <span v-if="user.name !== '@' + user.handle">@{{ user.handle }}</span>
          <SocialPresence v-if="!user.track" :user="user" />
        </p>
      </div>
      <div class="flex flex-wrap gap-3"><slot /></div>
    </header>
    <p v-if="user.bio" class="mt-5 max-w-[60ch] px-1 text-lg text-zinc-200 wrap-anywhere sm:px-7">{{ user.bio }}</p>
  </div>

  <Transition name="reveal">
    <div v-if="user.track" class="reveal"><div>
      <Transition name="swap" mode="out-in"><SocialRecord :key="user.track.id" :track="user.track" class="mt-8" /></Transition>
    </div></div>
  </Transition>
  <SocialFacts v-if="!user.limited && user.stats" :stats="user.stats" class="mt-8" />

  <p v-if="user.limited" class="mt-10 flex items-center gap-2 text-muted">
    <Icon name="tabler:lock" class="shrink-0" size="18" /> Остальное видно только друзьям.
  </p>
  <div v-else-if="user.history || user.stats" class="mt-12 grid items-start gap-12 md:gap-16"
    :class="{ 'md:grid-cols-2': user.history && user.stats }">
    <section v-if="user.stats" class="min-w-0">
      <h2 class="mb-5 text-2xl font-bold tracking-tight">Статистика</h2>
      <SocialListeningStats :stats="user.stats" />
    </section>
    <section v-if="user.history" class="min-w-0">
      <h2 class="mb-5 text-2xl font-bold tracking-tight">Последние треки</h2>
      <p v-if="!user.history.length" class="text-muted">Здесь появятся треки, которые звучали дольше 30 секунд.</p>
      <TransitionGroup tag="ul" name="list" class="relative -mx-2">
        <li v-for="item in user.history" :key="item.playedAt + item.track.id" class="w-full">
          <a :href="trackUrl(item.track)" target="_blank" rel="noopener" class="flex items-center gap-3 rounded-xl p-2 hover:bg-panel">
            <SocialTrackCover :track="item.track" class="w-12 rounded-lg" />
            <span class="min-w-0 flex-1">
              <b class="block truncate font-semibold">{{ item.track.title }}</b>
              <span class="block truncate text-sm text-muted">{{ item.track.artist }}</span>
            </span>
            <time class="shrink-0 text-xs text-muted" :datetime="item.playedAt">{{ ago(item.playedAt) }}</time>
          </a>
        </li>
      </TransitionGroup>
    </section>
  </div>
  <div v-else-if="empty && owner" class="mt-12 rounded-3xl bg-panel p-6 sm:p-9">
    <h2 class="text-2xl font-bold tracking-tight">Здесь может быть твоя музыка</h2>
    <p class="mt-2 max-w-[60ch] text-muted">Сейчас сайт ничего о тебе не собирает. Выбери, что показывать на странице и кому.</p>
    <NuxtLink to="/settings#privacy" class="pill-white mt-6">Выбрать</NuxtLink>
  </div>
</template>
