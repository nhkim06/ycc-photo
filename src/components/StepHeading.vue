<script setup lang="ts">
defineProps<{ eyebrow: string; title: string; description: string }>()
</script>
<template><div class="step-heading"><p class="eyebrow">{{ eyebrow }}</p><h1>{{ title }}</h1><p class="step-description">{{ description }}</p></div></template>
