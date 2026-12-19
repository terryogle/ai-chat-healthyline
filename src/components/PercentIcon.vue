<script setup lang="ts">
/**
 * Small outline icon of a percent sign: the mark of the line "Up to 75% off"
 * in the sale pill of the launcher. It is a picture only.
 */
withDefaults(defineProps<{ size?: number }>(), { size: 16 });
</script>

<template>
  <svg
    class="tt-percent-icon"
    xmlns="http://www.w3.org/2000/svg"
    :width="size"
    :height="size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="2"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    focusable="false"
  >
    <line x1="19" y1="5" x2="5" y2="19" />
    <circle cx="6.5" cy="6.5" r="2.5" />
    <circle cx="17.5" cy="17.5" r="2.5" />
  </svg>
</template>

<style lang="scss">
.tt-percent-icon {
  flex-shrink: 0;
}
</style>
