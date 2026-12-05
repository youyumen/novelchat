<template>
  <div class="group"><slot /></div>
</template>

<style scoped>
.group {
  background: var(--wx-cell-bg);
  margin-bottom: 8px;
}
.group:last-child {
  margin-bottom: 0;
}
</style>
