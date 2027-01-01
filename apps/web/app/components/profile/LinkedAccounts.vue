<script setup>
import { methods } from './format.js'

const props = defineProps({ accounts: Array, providers: Array, primaryId: Number, busy: Boolean, lastMethod: Boolean })
const emit = defineEmits(['link', 'primary', 'unlink'])
const free = computed(() => props.providers.filter(provider => !props.accounts.some(account => account.provider === provider)))
const icons = { yandex: 'fa6-brands:yandex', discord: 'fa6-brands:discord' }
</script>

<template>
  <section>
    <h2>Аккаунты</h2>
    <p class="hint">Войти можно через любой. К профилю привязывается один аккаунт Яндекса и один Discord.</p>
    <div class="card">
      <div v-for="account in accounts" :key="account.id" class="row flex-wrap">
        <UserAvatar :user="account" class="size-10" />
        <span class="min-w-40 flex-1 wrap-anywhere">{{ account.name }}
          <small>{{ methods[account.provider] }}{{ account.id === primaryId && accounts.length > 1 ? ', основной' : '' }}</small></span>
        <button v-if="account.id !== primaryId" class="action" :disabled="busy" @click="emit('primary', account.id)">Сделать основным</button>
        <button v-if="!lastMethod" class="action" :disabled="busy" @click="emit('unlink', account)">Отвязать</button>
      </div>
      <div v-for="provider in free" :key="provider" class="row">
        <span class="grid size-10 shrink-0 place-items-center rounded-full bg-white/7 text-muted"><Icon :name="icons[provider]" size="18" /></span>
        <span class="flex-1">{{ methods[provider] }}<small>Не привязан</small></span>
        <button class="action" :disabled="busy" @click="emit('link', provider)">Привязать</button>
      </div>
    </div>
    <p v-if="lastMethod && accounts.length" class="hint mt-3">Это единственный способ входа. Чтобы отвязать его, сначала добавь другой.</p>
  </section>
</template>
