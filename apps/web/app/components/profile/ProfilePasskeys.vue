<script setup>
import { date } from './format.js'

defineProps({ passkeys: Array, busy: Boolean, lastMethod: Boolean })
const emit = defineEmits(['register', 'remove'])
</script>

<template>
  <section>
    <h2>Ключи доступа</h2>
    <p class="hint">Вход по отпечатку пальца, лицу или PIN-коду устройства.</p>
    <div class="card">
      <div v-for="key in passkeys" :key="key.id" class="row">
        <Icon name="tabler:fingerprint" size="22" class="glyph" />
        <span class="flex-1">{{ key.device }}<small>Добавлен {{ date(key.createdAt) }}</small></span>
        <button v-if="!lastMethod" class="action" :disabled="busy" @click="emit('remove', key.id)">Удалить</button>
      </div>
      <button class="row choice" :disabled="busy" @click="emit('register')">
        <Icon name="tabler:plus" size="22" class="glyph" /> Добавить ключ доступа
      </button>
    </div>
  </section>
</template>
