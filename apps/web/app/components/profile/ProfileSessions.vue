<script setup>
import { date, methods } from './format.js'

defineProps({ sessions: Array, busy: Boolean })
const emit = defineEmits(['revoke'])
</script>

<template>
  <section>
    <h2>Активные сессии сайта</h2>
    <div v-for="session in sessions" :key="session.id" class="row">
      <Icon :name="/Android|iPhone|iPad/.test(session.device) ? 'tabler:device-mobile' : 'tabler:device-desktop'" size="24" />
      <div class="min-w-0 flex-1">
        {{ session.device }}
        <small>{{ methods[session.method] || 'Вход' }} · {{ date(session.createdAt) }}</small>
        <small>До {{ date(session.expiresAt) }}</small>
      </div>
      <span v-if="session.current" class="text-sm text-accent">Текущая</span>
      <button v-else class="action" :disabled="busy" @click="emit('revoke', session.id)">Завершить</button>
    </div>
    <button v-if="sessions.length > 1" class="action mt-4" :disabled="busy" @click="emit('revoke', 'others')">
      Завершить остальные сессии
    </button>
  </section>
</template>
