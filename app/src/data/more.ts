import { computed } from '@preact/signals';
import { moreOf } from '../model/more';
import { buckets } from './store';

/** Areas of life, findings, briefings and screen time. Read only where they are shown. */
export const more = computed(() => moreOf(buckets.value));
