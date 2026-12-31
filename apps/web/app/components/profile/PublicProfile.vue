<script setup>
const props = defineProps({ settings: { type: Object, required: true }, busy: Boolean })
const emit = defineEmits(['save'])
const form = reactive({ handle: props.settings.handle, displayName: props.settings.displayName || '', bio: props.settings.bio })
const changes = computed(() => {
  const next = {}
  if (form.handle.trim() !== props.settings.handle) next.handle = form.handle.trim()
  if (form.displayName.trim() !== (props.settings.displayName || '')) next.displayName = form.displayName.trim() || null
  if (form.bio.trim() !== props.settings.bio) next.bio = form.bio.trim()
  return next
})
const changed = computed(() => Object.keys(changes.value).length > 0)
const invalid = computed(() => !/^[a-z0-9_]{3,24}$/.test(form.handle.trim()))
</script>

<template>
  <section>
    <h2>Страница</h2>
    <p class="hint">Имя из Яндекса или Discord сайт никому не показывает. Другие увидят только то, что написано здесь.</p>
    <form class="card" @submit.prevent="emit('save', changes)">
      <label class="field"><span>Имя</span>
        <input v-model="form.displayName" maxlength="40" :placeholder="'@' + settings.handle" autocomplete="off">
      </label>
      <label class="field"><span>Адрес</span>
        <span class="address">/u/<input v-model="form.handle" maxlength="24" autocapitalize="off" autocomplete="off" spellcheck="false" :aria-invalid="invalid"></span>
      </label>
      <label class="field"><span>О себе</span>
        <textarea v-model="form.bio" maxlength="200" rows="2" placeholder="Пара слов о себе или о музыке" />
      </label>
      <Transition name="reveal"><div v-if="changed || invalid" class="reveal"><div>
        <div class="flex flex-wrap items-center gap-4 pt-1 pb-5">
          <button class="pill-white !py-2.5 text-sm" :disabled="busy || invalid || !changed">Сохранить</button>
          <small v-if="invalid" class="!mt-0 !text-accent">Адрес: от 3 до 24 знаков, a–z, 0–9 и «_».</small>
          <small v-else-if="changes.handle" class="!mt-0">Старые ссылки на страницу перестанут работать.</small>
        </div>
      </div></div></Transition>
    </form>
    <div class="card">
      <label class="row cursor-pointer">
        <span class="flex-1">Показывать аватар<small>По ссылке на картинку можно узнать ID аккаунта в Discord.</small></span>
        <input type="checkbox" class="switch" :checked="settings.showAvatar" :disabled="busy"
          @click.prevent="emit('save', { showAvatar: !settings.showAvatar })">
      </label>
    </div>
  </section>
</template>
