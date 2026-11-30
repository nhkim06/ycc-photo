<script setup lang="ts">
import { Camera } from 'lucide-vue-next'
import { useRouter } from 'vue-router'
import { BOOTH_CONFIG } from '../configs/booth'
import FramePreview from '../components/FramePreview.vue'
import { getFrame } from '../configs/frames'

const router = useRouter()
</script>

<template>
  <section class="welcome-page">
    <div class="welcome-copy">
      <p class="welcome-label">YCC - Photo Booth</p>
      <h1>우리의 오늘을,<br /><span>네 컷에</span> 저장.</h1>
      <p class="welcome-description">{{ BOOTH_CONFIG.captureCount }}장을 찍고, 마음에 드는 4장으로 완성해요.</p>
      <button class="button button-primary button-start" @click="router.push('/frames')"><Camera :size="22" /> 촬영 시작하기</button>
      <p class="welcome-note">4×6인치 고화질 사진 · QR로 간편 저장</p>
    </div>
    <div class="welcome-art" aria-label="YCC 프레임 미리보기">
      <FramePreview :frame="getFrame('computer')" />
    </div>
  </section>
</template>
