<script setup>
import { date } from './format.js'

defineProps({ passkeys: Array, busy: Boolean, lastMethod: Boolean })
const emit = defineEmits(['register', 'remove'])
</script>

<template>
  <section>
    <h2>Ключи доступа</h2>
    <p>Входи с помощью отпечатка пальца, распознавания лица или PIN-кода устройства.</p>
    <div v-for="key in passkeys" :key="key.id" class="row">
      <Icon name="tabler:fingerprint" size="24" />
      <div class="flex-1">{{ key.device }}<small>Добавлен {{ date(key.createdAt) }}</small></div>
      <button class="action" :disabled="busy || lastMethod" @click="emit('remove', key.id)">Удалить</button>
    </div>
    <p v-if="lastMethod && passkeys.length">Чтобы удалить последний ключ, добавь другой способ входа.</p>
    <button class="action mt-4" :disabled="busy" @click="emit('register')">
      Добавить ключ доступа
    </button>
  </section>
</template>
