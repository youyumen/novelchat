<script setup lang="ts">
withDefaults(defineProps<{ src: string; size?: number; radius?: number }>(), { size: 44, radius: 5 })
</script>

<template>
  <img class="avatar" :src="src" :width="size" :height="size" :style="{ width: size + 'px', height: size + 'px', borderRadius: radius + 'px' }" alt="" />
</template>

<style scoped>
.avatar {
  display: block;
  flex: none;
  object-fit: cover;
}
</style>
