<script setup lang="ts">
import { Camera, Sparkles, ScanLine, ImageDown, Heart, ShieldCheck, Check, Plus, Images as ImagesIcon } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'
import { useAccess } from '../composables/useAccess'
import FramePreview from '../components/FramePreview.vue'
import { getFrame } from '../configs/frames'
const { open } = useAccess()
</script>

<template>
  <div class="welcome-page">
    <section class="hero">
      <div class="hero-copy"><div class="hero-kicker"><span class="mini-pixel">▦</span> YONSEI COMPUTER CLUB <span class="kicker-divider">/</span> PHOTO BOOTH</div><h1>우리의 오늘을,<br /><span class="highlight-word">네 컷에<svg viewBox="0 0 340 15" aria-hidden="true"><path d="M4 10Q155-2 334 7M25 14Q183 3 312 12" /></svg></span> 저장.</h1><p class="hero-description">조금 어색해도, 조금 엉뚱해도 괜찮아.<br />지금 이 순간의 우리를 YCC 네 컷에 담아봐요.</p><div class="hero-actions"><button class="button button-primary button-hero" @click="open()"><Camera :size="21" /> 촬영 시작하기 <span class="button-shortcut">LET’S SNAP!</span></button><span class="no-login"><Check :size="15" /> 회원가입 없이, 가볍게</span></div><div class="hero-perks"><span><ImagesIcon /> 8번의 찰칵, 4장의 추억</span><span><ImageDown :size="16" /> 인화도 가능한 고화질</span><span><ScanLine :size="16" /> QR로 간편 저장</span></div></div>
      <div class="hero-art" aria-label="YCC 포토 프레임과 마스코트 미리보기"><div class="orbit orbit-one"></div><div class="orbit orbit-two"></div><div class="art-pixel plus-one">✦</div><div class="art-pixel plus-two">✳</div><div class="art-cross"><Plus :size="24" /></div><div class="memory-label"><span>♡</span> GOOD TIMES,<br />GREAT COMPANY.</div><div class="hero-frame frame-back"><FramePreview :frame="getFrame('classic-pink')" /></div><div class="hero-frame frame-front"><FramePreview :frame="getFrame('computer')" /></div><div class="mascot-sticker"><img src="/mascot.png" alt="귀여운 YCC 마스코트" /><span>say cheese!</span></div><div class="art-stamp">4 CUTS<br /><strong>∞</strong><br />MEMORIES</div><div class="art-caption"><span>✦</span> 오늘의 우리, 저장 완료 <span class="blinking-cursor">_</span></div></div>
    </section>
    <div class="ticker" aria-hidden="true"><div><span>ONE DAY, FOUR MOMENTS</span><Sparkles :size="18" /><span>찍고, 고르고, 간직하고.</span><Sparkles :size="18" /><span>YCC PHOTO CLUB</span><Sparkles :size="18" /><span>오늘은 우리 모두 주인공</span><Sparkles :size="18" /><span>ONE DAY, FOUR MOMENTS</span><Sparkles :size="18" /></div></div>
    <section class="how-section"><div class="section-label"><span class="eyebrow">HOW TO MAKE A MEMORY</span><h2>좋은 추억은, 이렇게 간단하게.</h2><p>카메라 앞에 모이면 준비 끝!</p></div><div class="how-cards"><div class="how-card"><div class="how-card-top"><span class="how-icon"><Sparkles :size="23" /></span><span class="how-index">01</span></div><h3>우리 취향의 프레임</h3><p>깔끔하게, 귀엽게, 혹은 엉뚱하게.<br />오늘의 분위기를 골라보세요.</p></div><div class="how-card"><div class="how-card-top"><span class="how-icon"><Camera :size="23" /></span><span class="how-index">02</span></div><h3>포즈는 자유, 추억은 네 컷</h3><p>8장을 찍고 가장 마음에 드는 4장으로.<br />우리다운 순간만 모아봐요.</p></div><div class="how-card"><div class="how-card-top"><span class="how-icon"><ScanLine :size="23" /></span><span class="how-index">03</span></div><h3>내 폰에 쏙, 추억은 오래</h3><p>QR로 바로 저장하고 나눠요.<br />4×6인치 사진으로 인화해도 좋아요.</p></div></div></section>
    <section class="frame-teaser"><div><p class="eyebrow">FIND YOUR FRAME</p><h2>오늘은 어떤 무드야?</h2><p>우리의 개성만큼 다양한 프레임을 만나보세요.</p><RouterLink to="/frames" class="text-link">프레임 구경하기 <Plus :size="17" /></RouterLink></div><div class="teaser-frames"><RouterLink v-for="id in ['classic-blue', 'computer', 'christmas', 'chaos']" :key="id" to="/frames" :aria-label="`${getFrame(id).name} 프레임 보기`"><FramePreview :frame="getFrame(id)" /><span>{{ getFrame(id).name }}</span></RouterLink></div></section>
    <div class="privacy-banner"><ShieldCheck :size="19" /><p>사진은 안전하게, 추억은 오래. <span>완성된 사진은 24시간 동안만 보관해요.</span></p><Heart :size="17" /></div>
  </div>
</template>

