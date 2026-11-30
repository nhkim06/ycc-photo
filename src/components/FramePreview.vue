<script setup lang="ts">
import type { FrameDefinition } from '../configs/frames'
withDefaults(defineProps<{ frame: FrameDefinition; photos?: string[]; sample?: boolean }>(), { photos: () => [], sample: true })
const colors = ['#d9edff', '#ffdbdf', '#f8e8ae', '#dce5fb']
</script>

<template>
  <div class="frame-preview" :style="{ background: frame.color }" :aria-label="`${frame.name} 2×2 프레임 미리보기`" role="img">
    <div v-for="(slot, index) in frame.slots" :key="index" class="frame-photo" :class="{ 'sample-photo': !photos[index] }" :style="{ left: `${slot.x / 12}%`, top: `${slot.y / 18}%`, width: `${slot.width / 12}%`, height: `${slot.height / 18}%`, background: colors[index] }">
      <img v-if="photos[index]" :src="photos[index]" alt="" />
      <template v-else-if="sample"><span class="sample-spark">{{ ['✦', '♡', '✳', '✧'][index] }}</span><img class="sample-mascot" :class="`pose-${index}`" src="/mascot.png" alt="" /><span class="sample-grain"></span></template>
      <span v-else class="empty-slot">{{ String(index + 1).padStart(2, '0') }}</span>
    </div>
    <img class="frame-overlay" :src="frame.overlay" alt="" />
  </div>
</template>
