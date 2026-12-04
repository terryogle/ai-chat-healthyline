<script setup lang="ts">
/**
 * "What's included": the contents of a box, one item per line.
 * It is the lower part of the card (Home slider) or of the framed block (tab)
 * of its box: the frame goes around the box and its list.
 * The lines are the ones written in `src/data/boxes.ts`, shown as they stand.
 */
defineProps<{
  /** Name of the box the list belongs to (for screen readers). */
  name: string;
  items: string[];
}>();

/**
 * A quantity stays in one piece: in "Jet Pillow × 2" the "× 2" never breaks
 * at the end of a line (a lone "2" on the next line reads badly). The space
 * after the "×" becomes a no-break space; nothing else of the line changes.
 */
function onScreen(item: string): string {
  return item.replace(/×\s+(?=\d)/g, '×\u00a0');
}
</script>

<template>
  <div class="tt-deal-includes" role="group" :aria-label="`What’s included: ${name}`">
    <div class="tt-deal-includes-title" aria-hidden="true">What’s included</div>
    <div class="tt-deal-includes-list" role="list">
      <div v-for="(item, index) in items" :key="index" class="tt-deal-includes-item" role="listitem">{{ onScreen(item) }}</div>
    </div>
  </div>
</template>

<style lang="scss">
.tt-deal-includes {
  display: flex;
  flex-direction: column;
  gap: 5px;
  min-width: 0;
  margin: 0;
  padding: 0 6px;
  box-sizing: border-box;
  text-align: left;

  .tt-deal-includes-title {
    margin: 0;
    padding: 0;
    font-size: 10.5px;
    font-weight: 800;
    line-height: 1.3;
    letter-spacing: 0.6px;
    text-transform: uppercase;
    color: #7b1f25;
  }

  .tt-deal-includes-list {
    display: flex;
    flex-direction: column;
    gap: 3px;
    margin: 0;
    padding: 0 0 0 4px;
  }

  .tt-deal-includes-item {
    position: relative;
    margin: 0;
    padding: 0 0 0 12px;
    font-size: 12px;
    font-weight: 500;
    line-height: 1.4;
    color: #334155;
    overflow-wrap: anywhere;

    &::before {
      content: '';
      position: absolute;
      top: 0.7em;
      left: 0;
      width: 5px;
      height: 5px;
      margin-top: -2.5px;
      border-radius: 50%;
      background: #7b1f25;
      opacity: 0.75;
    }
  }
}
</style>
