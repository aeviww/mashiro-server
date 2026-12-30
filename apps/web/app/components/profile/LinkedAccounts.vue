<script setup>
import { methods } from './format.js'

defineProps({ accounts: Array, providers: Array, primaryId: Number, busy: Boolean, lastMethod: Boolean })
const emit = defineEmits(['link', 'primary', 'unlink'])
const pending = ref(null)
</script>

<template>
  <section>
    <h2>Связанные аккаунты</h2>
    <p>Имя и аватар берутся из основного аккаунта. Для входа можно использовать любой связанный аккаунт.</p>
    <article v-for="account in accounts" :key="account.id" class="border-b border-white/15 py-4">
      <div class="flex flex-wrap items-center gap-3">
        <UserAvatar :user="account" class="size-10" />
        <div class="min-w-0 flex-1 wrap-anywhere">{{ account.name }}<small>{{ methods[account.provider] }}</small></div>
        <span v-if="account.id === primaryId" class="text-sm text-accent">Основной</span>
      </div>
      <div v-if="pending === account.id" class="mt-3">
        <p>Отвязать {{ account.name }}? Этот аккаунт больше не будет открывать твой профиль.</p>
        <div class="mt-2 flex flex-wrap gap-2">
          <button type="button" class="action text-accent" :disabled="busy"
            @click="emit('unlink', account.id); pending = null">Да, отвязать</button>
          <button type="button" class="action" :disabled="busy" @click="pending = null">Отмена</button>
        </div>
      </div>
      <div v-else class="mt-3 flex flex-wrap gap-2">
        <button v-if="account.id !== primaryId" type="button" class="action" :disabled="busy"
          @click="emit('primary', account.id)">Сделать основным</button>
        <button type="button" class="action" :disabled="busy || lastMethod" @click="pending = account.id">Отвязать</button>
      </div>
    </article>
    <p v-if="lastMethod && accounts.length">Чтобы отвязать последний аккаунт, добавь другой способ входа.</p>
    <div class="mt-4 flex flex-wrap gap-3">
      <button v-for="provider in providers" :key="provider" class="action" :disabled="busy"
        @click="emit('link', provider)">Привязать {{ methods[provider] }}</button>
    </div>
  </section>
</template>
