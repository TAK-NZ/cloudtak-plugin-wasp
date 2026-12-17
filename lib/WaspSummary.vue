<template>
    <div class='card mb-2'>
        <div class='card-header py-2'>
            <div
                class='card-title'
                v-text='title'
            />
        </div>
        <div class='card-body py-2'>
            <div
                v-if='summary.structures'
                class='d-flex flex-wrap gap-2 mb-2'
            >
                <span
                    v-for='level in DAMAGE_ORDER'
                    :key='level'
                    class='badge text-white'
                    :style='`background-color: ${damageOf(level).colour}`'
                    :title='`${damageOf(level).label}: ${summary.damage[level] ?? 0} structures`'
                >
                    {{ damageOf(level).label }} {{ summary.damage[level] ?? 0 }}
                </span>
            </div>
            <div class='small text-secondary'>
                <strong class='text-reset'>{{ summary.structures }}</strong> {{ summary.structures === 1 ? 'structure' : 'structures' }}
                · Victims: <strong class='text-reset'>{{ summary.liveVictims }}</strong> live<span v-if='summary.reportsWithLiveVictims && summary.reportsWithLiveVictims !== summary.liveVictims'> in {{ inReports(summary.reportsWithLiveVictims) }}</span><span v-if='summary.fatalities'>, {{ summary.fatalities }} fatal</span>
                · Requests: <strong class='text-reset'>{{ summary.openRequests }}</strong> open<span v-if='summary.reportsWithOpenRequests && summary.reportsWithOpenRequests !== summary.openRequests'> in {{ inReports(summary.reportsWithOpenRequests) }}</span><span v-if='summary.closedRequests'>, {{ summary.closedRequests }} resolved</span>
            </div>
        </div>
    </div>
</template>
<script setup lang='ts'>
import { DAMAGE_ORDER, damageOf } from './labels.ts';
import type { Summary } from './event-reports.ts';
/** The counts of a set of reports: structures by damage level, live victims and open requests */
defineProps<{ title: string; summary: Summary }>();
const inReports = (n: number): string => `${n} ${n === 1 ? 'report' : 'reports'}`;
</script>
