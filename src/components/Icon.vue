<script setup lang="ts">
/**
 * 单色线性图标，路径全部手写，不引第三方图标库。
 */
const props = withDefaults(defineProps<{ name: string; size?: number }>(), { size: 22 })

const paths: Record<string, string[]> = {
  home: ['M3 10.6 12 3.5l9 7.1', 'M5.2 9.4V20a1 1 0 0 0 1 1h4.3v-6h3v6h4.3a1 1 0 0 0 1-1V9.4'],
  grid: ['M4 4h6v6H4z', 'M14 4h6v6h-6z', 'M4 14h6v6H4z', 'M14 14h6v6h-6z'],
  link: ['M10 13.6a4 4 0 0 0 5.7 0l2.6-2.6a4 4 0 0 0-5.7-5.7L11.4 6.5', 'M14 10.4a4 4 0 0 0-5.7 0l-2.6 2.6a4 4 0 0 0 5.7 5.7l1.2-1.2'],
  check: ['M4.5 4.5h15v15h-15z', 'm8.2 12.2 2.7 2.7 5-5.4'],
  user: ['M12 12.2a4.1 4.1 0 1 0 0-8.2 4.1 4.1 0 0 0 0 8.2Z', 'M4.5 20.2c0-3.4 3.4-5.6 7.5-5.6s7.5 2.2 7.5 5.6'],
  plus: ['M12 5v14', 'M5 12h14'],
  back: ['M15 5l-7 7 7 7'],
  chevron: ['M9 5l7 7-7 7'],
  copy: ['M9 9h10v11H9z', 'M15 9V5H5v11h4'],
  lock: ['M6.5 10.5h11v9h-11z', 'M9 10.5V8a3 3 0 0 1 6 0v2.5'],
  unlock: ['M6.5 10.5h11v9h-11z', 'M9 10.5V8a3 3 0 0 1 5.8-1.1'],
  archive: ['M3.5 5.5h17v4h-17z', 'M5 9.5V19h14V9.5', 'M10 13h4'],
  trash: ['M4.5 6.5h15', 'M9.5 6.5V4.5h5v2', 'M6.5 6.5 8 20h8l1.5-13.5'],
  search: ['M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14Z', 'm16.2 16.2 4 4'],
  close: ['M6 6l12 12', 'M18 6 6 18'],
  download: ['M12 4v11', 'm7.5 11 4.5 4.5L16.5 11', 'M5 20h14'],
  upload: ['M12 20V9', 'm7.5 13 4.5-4.5L16.5 13', 'M5 4h14'],
  sync: ['M20 12a8 8 0 1 1-2.4-5.7', 'M20 4v4.6h-4.6'],
  shield: ['M12 3.2 19 6v6.2c0 4.3-2.9 7.4-7 8.6-4.1-1.2-7-4.3-7-8.6V6z'],
  key: ['M14.5 9.5a4.5 4.5 0 1 1-4.4 5.6L4 21l-1.5-1.5 6-6a4.5 4.5 0 0 1 6-4Z'],
  dot: ['M12 12h.01'],
  globe: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M3.2 12h17.6', 'M12 3.2c2.4 2.5 3.7 5.6 3.7 8.8s-1.3 6.3-3.7 8.8c-2.4-2.5-3.7-5.6-3.7-8.8s1.3-6.3 3.7-8.8Z'],
  mail: ['M3.5 6h17v12h-17z', 'm4 6.8 8 5.7 8-5.7'],
  list: ['M8 6h12', 'M8 12h12', 'M8 18h12', 'M4 6h.01', 'M4 12h.01', 'M4 18h.01'],
  edit: ['M4 20h4l10-10-4-4L4 16z', 'M13.5 6.5l4 4']
}
</script>

<template>
  <svg
    :width="props.size"
    :height="props.size"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    stroke-width="1.7"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
  >
    <path v-for="(d, i) in paths[props.name] ?? paths.dot" :key="i" :d="d" />
  </svg>
</template>
