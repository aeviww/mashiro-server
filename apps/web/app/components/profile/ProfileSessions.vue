<script setup>
import { date, methods } from './format.js'

defineProps({ sessions: Array, busy: Boolean })
const emit = defineEmits(['revoke'])
</script>

<template>
  <section>
    <div class="flex flex-wrap items-center justify-between gap-3">
      <h2>Где выполнен вход</h2>
      <button v-if="sessions.length > 1" class="action" :disabled="busy" @click="emit('revoke', 'others')">Завершить остальные</button>
    </div>
    <TransitionGroup tag="div" name="list" class="card relative">
      <div v-for="session in sessions" :key="session.id" class="row w-full">
        <Icon :name="/Android|iPhone|iPad/.test(session.device) ? 'tabler:device-mobile' : 'tabler:device-desktop'" size="22" class="glyph" />
        <span class="min-w-0 flex-1">{{ session.device }}
          <small>{{ methods[session.method] || 'Вход' }}, {{ date(session.createdAt) }}. Действует до {{ date(session.expiresAt) }}.</small></span>
        <span v-if="session.current" class="text-sm text-accent">Это устройство</span>
        <button v-else class="action" :disabled="busy" @click="emit('revoke', session.id)">Завершить</button>
      </div>
    </TransitionGroup>
  </section>
</template>
