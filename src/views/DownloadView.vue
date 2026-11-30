<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue'
import { useRoute } from 'vue-router'
import { Download, LoaderCircle, ImageOff, ShieldCheck, Share2, RefreshCw } from 'lucide-vue-next'
import { getPhoto, ApiError, downloadBlob, formatExpiry } from '../services/api'
const route = useRoute()
const loading = ref(true)
const saving = ref(false)
const imageUrl = ref('')
const expiresAt = ref('')
const error = ref('')
const expired = ref(false)
const saved = ref(false)
let expiryTimer: ReturnType<typeof setTimeout> | undefined
let disposed = false
let imageBlob: Blob | null = null
async function load() {
  loading.value = true
  error.value = ''
  try {
    const photo = await getPhoto(String(route.params.token))
    if (disposed) return
    imageUrl.value = photo.imageUrl
    expiresAt.value = photo.expiresAt
    const remaining = new Date(photo.expiresAt).getTime() - Date.now()
    if (remaining <= 0) { expired.value = true; return }
    clearTimeout(expiryTimer)
    expiryTimer = setTimeout(() => { expired.value = true; imageUrl.value = ''; imageBlob = null }, remaining)
  } catch (e) {
    expired.value = e instanceof ApiError && [404, 410].includes(e.status)
    error.value = e instanceof Error ? e.message : '사진을 불러오지 못했어요.'
  } finally { loading.value = false }
}
async function blob() {
  if (!imageBlob) {
    const fresh = await getPhoto(String(route.params.token))
    const response = await fetch(fresh.imageUrl, { cache: 'no-store' })
    if (!response.ok) throw new Error('사진을 저장하지 못했어요. 이미지를 길게 눌러 저장해 주세요.')
    imageBlob = await response.blob()
  }
  return imageBlob
}
async function save(share = false) {
  saving.value = true
  error.value = ''
  try {
    if (expired.value || Date.now() >= new Date(expiresAt.value).getTime()) { expired.value = true; return }
    const image = await blob()
    const file = new File([image], 'YCC-photo-4x6.png', { type: 'image/png' })
    if (share && navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], title: 'YCC PHOTO CLUB' })
    else downloadBlob(image)
    saved.value = true
  } catch (e) { if (!(e instanceof DOMException && e.name === 'AbortError')) error.value = e instanceof Error ? e.message : '이미지를 길게 눌러 저장해 주세요.' }
  finally { saving.value = false }
}
onMounted(load)
onUnmounted(() => { disposed = true; clearTimeout(expiryTimer); imageBlob = null })
</script>

<template><section class="mobile-download"><div v-if="loading" class="download-empty"><LoaderCircle class="spin" :size="38" /><h1>우리의 네 컷을 불러오는 중</h1><p class="muted">잠시만 기다려 주세요.</p></div><div v-else-if="expired" class="download-empty"><ImageOff :size="46" /><p class="eyebrow">UNTIL OUR NEXT MEMORY</p><h1>사진 보관 기간이 만료되었어요</h1><p>사진 보관 기간이 만료되었습니다.<br />사진은 개인정보 보호를 위해 24시간 후 자동 삭제됩니다.</p><p class="muted">존재하지 않는 다운로드 링크도 확인할 수 없어요.</p></div><div v-else-if="!imageUrl" class="download-empty"><ImageOff :size="42" /><h1>사진을 불러오지 못했어요</h1><p class="error-message" role="alert">{{ error }}</p><button class="button button-primary" @click="load"><RefreshCw :size="17" /> 다시 시도하기</button></div><template v-else><p class="eyebrow">A LITTLE MOMENT, A FOREVER MEMORY.</p><h1>우리의 오늘을, 간직해요.</h1><p class="muted">YCC에서 함께한 소중한 네 컷</p><div class="mobile-result"><img :src="imageUrl" alt="다운로드할 YCC 인생네컷 사진" @error="error = '사진 링크를 새로 불러와 주세요.'" /></div><p v-if="error" class="error-message" role="alert">{{ error }} <button class="text-link" @click="load">다시 불러오기</button></p><button class="button button-primary full-width" :disabled="saving" @click="save()"><LoaderCircle v-if="saving" class="spin" :size="20" /><Download v-else :size="20" /> {{ saving ? '사진을 준비하고 있어요' : '고화질 사진 저장하기' }}</button><button class="button button-secondary full-width" :disabled="saving" @click="save(true)"><Share2 :size="18" /> 공유하거나 사진 앱에 저장</button><p v-if="saved" class="save-success" role="status">사진을 저장한 후 갤러리나 다운로드 폴더를 확인해 주세요.</p><p class="mobile-save-help">iPhone에서는 공유 메뉴의 ‘이미지 저장’을 선택해 주세요.<br />저장이 안 된다면 이미지를 길게 눌러 저장할 수 있어요.</p><div class="mobile-expiry"><ShieldCheck :size="17" /><span>{{ formatExpiry(expiresAt) }}까지 다운로드<br /><small>1200×1800px · 4×6인치 · 300 DPI</small></span></div></template></section></template>
