<template>
    <div class='wasp-report'>
        <TablerInlineAlert
            v-if='syncProblem'
            :severity='syncProblem.severity'
            :title='syncProblem.title'
            :description='syncProblem.description'
        />
        <!-- Header, as ATAK's dashboard: the damage level and kind, then the status of the latest search -->
        <div class='d-flex align-items-center gap-2 flex-wrap mb-1'>
            <WaspIcon
                v-if='icon'
                :api='api'
                :name='icon'
                :size='36'
            />
            <span
                v-if='wasp.fields.damageLevel'
                class='badge text-white fs-4'
                :style='`background-color: ${damageOf(wasp.fields.damageLevel).colour}`'
                v-text='damageOf(wasp.fields.damageLevel).title'
            />
            <span
                v-else
                class='fs-4 fw-bold'
                v-text='kind'
            />
            <span
                class='ms-auto text-secondary small'
                :title='updatedTitle'
            >
                {{ ago(wasp.updated) }}<template v-if='wasp.updatedBy'> by {{ wasp.updatedBy }}</template>
            </span>
        </div>

        <button
            v-if='status'
            type='button'
            class='btn btn-link p-0 mb-2 fw-bold text-start text-decoration-none shadow-none'
            :style='`color: ${status.colour}`'
            title='Show the search marking'
            @click='section = "search"'
            v-text='status.text'
        />
        <div
            v-if='!embedded'
            class='btn-list mb-3'
        >
            <button
                type='button'
                class='btn'
                :disabled='!coordinates'
                @click='show'
            >
                Show on map
            </button>
            <button
                type='button'
                class='btn'
                @click='router.push(`/cot/${id}`)'
            >
                Feature details
            </button>
        </div>

        <!-- The parts ATAK has: the object, its search, its requests and its victims -->
        <WaspTabs
            v-model='section'
            :tabs='sections'
        />

        <!-- The object -->
        <template v-if='section === "info"'>
            <div
                v-if='editable && !editing'
                class='mb-2 d-flex align-items-center gap-2'
            >
                <!-- A pencil and a trash can, side by side, as the app's own pages have them -->
                <TablerIconButton
                    title='Edit marker'
                    @click='startEdit'
                >
                    <IconPencil
                        :size='24'
                        stroke='1'
                    />
                </TablerIconButton>
                <!-- The app's own trash can and its confirmation, as on its other pages -->
                <TablerDelete
                    v-model:open='deleteOpen'
                    displaytype='icon'
                    title='Delete marker'
                    :size='24'
                    @delete='deleteObject'
                />
            </div>
            <TablerInlineAlert
                v-if='deleteError'
                severity='danger'
                title='Something went wrong'
                :description='deleteError'
            />
            <WaspEditForm
                v-if='editing'
                :wasp='wasp'
                :busy='editBusy'
                :error='editFormError'
                @submit='saveEdit'
                @cancel='editing = false'
            />
            <template v-if='!editing'>
                <div
                    v-if='wasp.kind === "structure"'
                    class='row g-2 mb-2'
                >
                    <div
                        class='d-flex flex-column'
                        :class='wasp.entry ? "col-6" : "col-12"'
                    >
                        <div class='small text-secondary mb-1'>
                            {{ kind }}
                        </div>
                        <div
                            class='border rounded p-2 flex-grow-1'
                            style='white-space: pre-line'
                            v-text='summaryLine'
                        />
                    </div>
                    <div
                        v-if='wasp.entry'
                        class='col-6 d-flex flex-column'
                    >
                        <div class='small text-secondary mb-1'>
                            Entry
                        </div>
                        <div class='border rounded p-2 flex-grow-1 d-flex flex-column align-items-center gap-1'>
                            <WaspEntryBox
                                :model-value='entryWall'
                                class='flex-shrink-0'
                            />
                            <div class='small text-center'>
                                <div v-if='entryWall'>
                                    Wall {{ entryWall }}
                                </div>
                                <div v-else-if='wasp.entry?.wall'>
                                    {{ wasp.entry.wall }}
                                </div>
                                <div
                                    v-if='wasp.entry?.level !== undefined'
                                    v-text='levelName(wasp.entry.level, naming)'
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <div class='small text-secondary mb-1'>
                    Details
                </div>
                <div class='border rounded p-2 mb-2 d-flex gap-2'>
                    <div
                        class='flex-grow-1'
                        style='white-space: pre-wrap; min-width: 0; overflow-wrap: anywhere'
                        v-text='wasp.notes || "No details"'
                    />
                    <div
                        v-if='hasHazardField'
                        class='text-center flex-shrink-0'
                    >
                        <WaspGlyph
                            :name='hazardText ? "hazard" : "no-hazard"'
                            :size='36'
                        />
                        <div
                            class='small'
                            style='max-width: 7rem; overflow-wrap: anywhere'
                            v-text='hazardText || "No hazard"'
                        />
                    </div>
                </div>

                <div
                    v-if='facts.length'
                    class='card mb-2'
                >
                    <div class='card-body py-2'>
                        <dl class='row mb-0'>
                            <template
                                v-for='fact in facts'
                                :key='fact.label'
                            >
                                <dt
                                    class='col-5 text-secondary fw-normal'
                                    v-text='fact.label'
                                />
                                <dd
                                    class='col-7 mb-1'
                                    v-text='fact.value'
                                />
                            </template>
                        </dl>
                    </div>
                </div>

                <WaspFloors
                    v-if='wasp.floors.length'
                    :floors='wasp.floors'
                    :naming='naming'
                    :entry-level='wasp.entry?.level'
                />
                <WaspPhotos
                    :id='id'
                    :api='api'
                    :hashes='attachments ?? []'
                    :mission='mission'
                    :readonly='readonly'
                />

                <!-- A victim object is its own record -->
                <div
                    v-if='wasp.subject'
                    class='card mb-2'
                >
                    <div class='list-group list-group-flush'>
                        <div class='list-group-item d-flex gap-2 py-2'>
                            <WaspGlyph
                                name='victim'
                                :state='wasp.subject.state'
                                :size='32'
                            />
                            <div class='min-w-0'>
                                <div class='fw-bold'>
                                    {{ victimState(wasp.subject.state) || "Victim" }}
                                    <span
                                        v-if='wasp.subject.first || wasp.subject.last'
                                        class='fw-normal'
                                    >, {{ [wasp.subject.first, wasp.subject.last].filter(Boolean).join(" ") }}</span>
                                </div>
                                <div
                                    class='small text-secondary'
                                    v-text='details(wasp.subject)'
                                />
                                <div
                                    v-if='wasp.subject.rescueLocation'
                                    class='small'
                                >
                                    Taken to {{ wasp.subject.rescueLocation }}
                                </div>
                                <div
                                    v-if='wasp.subject.notes'
                                    class='small'
                                    v-text='wasp.subject.notes'
                                />
                                <div
                                    v-if='editable'
                                    class='d-flex align-items-center gap-2 mt-2'
                                >
                                    <TablerIconButton
                                        title='Edit victim'
                                        :disabled='!!victimForm'
                                        @click='openVictimForm("edit", "subject")'
                                    >
                                        <IconPencil
                                            :size='24'
                                            stroke='1'
                                        />
                                    </TablerIconButton>
                                    <button
                                        type='button'
                                        class='btn'
                                        @click='toggleStatus("subject")'
                                    >
                                        Update Status
                                    </button>
                                </div>
                                <WaspVictimForm
                                    v-if='victimForm?.mode === "edit" && victimForm.uid === "subject"'
                                    :title='`Victim Information: ${wasp.subject.callsign ?? "Victim"}`'
                                    submit-label='Save'
                                    :initial='valuesOf(wasp.subject)'
                                    :busy='victimBusy'
                                    :error='victimError'
                                    @submit='saveVictim'
                                    @cancel='victimForm = undefined'
                                />
                                <WaspVictimStatus
                                    v-if='statusFor === "subject"'
                                    :victim='wasp.subject'
                                    :inside='false'
                                    :busy='statusBusy'
                                    :error='statusError'
                                    @submit='updateStatus(wasp.subject, false, $event)'
                                    @cancel='statusFor = undefined'
                                />
                            </div>
                        </div>
                    </div>
                </div>
            </template>
        </template>

        <!-- The search, as ATAK marks it on a structure, with the searches so far -->
        <template v-else-if='section === "search"'>
            <WaspSearchX
                :wasp='wasp'
                :now='now'
            />

            <!-- ATAK's workflow button: go into the structure, then come out and say how much was searched -->
            <div
                v-if='editable'
                class='mb-2'
            >
                <template v-if='searchRunning'>
                    <button
                        v-if='!ending'
                        type='button'
                        class='btn btn-primary'
                        :disabled='busy'
                        @click='ending = true'
                    >
                        Exit Building
                    </button>
                    <div
                        v-else
                        class='card card-body py-2'
                    >
                        <div class='fw-bold mb-1'>
                            End the search
                        </div>
                        <label class='form-check mb-1'>
                            <input
                                v-model='endAs'
                                class='form-check-input'
                                type='radio'
                                value='COMPLETE'
                            >
                            <span class='form-check-label'>Complete</span>
                        </label>
                        <label class='form-check'>
                            <input
                                v-model='endAs'
                                class='form-check-input'
                                type='radio'
                                value='PARTIAL'
                            >
                            <span class='form-check-label'>Partial</span>
                        </label>
                        <div class='btn-list mt-2'>
                            <button
                                type='button'
                                class='btn btn-primary'
                                :disabled='busy'
                                @click='exit'
                            >
                                {{ busy ? "Ending" : "End Search" }}
                            </button>
                            <button
                                type='button'
                                class='btn'
                                :disabled='busy'
                                @click='ending = false'
                            >
                                Cancel
                            </button>
                        </div>
                    </div>
                </template>
                <button
                    v-else
                    type='button'
                    class='btn btn-primary'
                    :disabled='busy'
                    @click='enter'
                >
                    {{ busy ? "Entering" : wasp.searches.length ? "Re-Enter Building" : "Enter Building" }}
                </button>
                <TablerInlineAlert
                    v-if='searchError'
                    severity='danger'
                    title='Something went wrong'
                    :description='searchError'
                />
            </div>
            <div
                v-if='wasp.searches.length'
                class='card mb-2'
            >
                <div class='card-header py-2'>
                    <div class='card-title'>
                        Searches
                    </div>
                </div>
                <div class='list-group list-group-flush'>
                    <div
                        v-for='(s, i) in wasp.searches'
                        :key='i'
                        class='list-group-item py-2'
                    >
                        <div class='fw-bold'>
                            {{ humanise(s.status) || "Not set" }}<span
                                v-if='s.team'
                                class='fw-normal text-secondary'
                            > by {{ s.team }}</span>
                        </div>
                        <div
                            class='small text-secondary'
                            v-text='searchTimes(s)'
                        />
                        <div
                            v-if='s.completedAreas'
                            class='small'
                            v-text='s.completedAreas'
                        />
                    </div>
                </div>
            </div>
        </template>

        <!-- Requests -->
        <template v-else-if='section === "requests"'>
            <div
                v-if='editable && requesting !== "object"'
                class='mb-2'
            >
                <button
                    type='button'
                    class='btn'
                    @click='startRequest("object")'
                >
                    Add Request
                </button>
            </div>
            <WaspRequestForm
                v-if='requesting === "object"'
                :title='`Create Request: ${wasp.callsign ?? ""}`'
                :busy='requestBusy'
                :error='requestError'
                @submit='sendRequest($event)'
                @cancel='requesting = undefined'
            />
            <div
                v-if='!allRequests.length'
                class='text-center text-secondary py-3'
            >
                No requests.
            </div>
            <TablerInlineAlert
                v-if='editError'
                severity='danger'
                title='Something went wrong'
                :description='editError'
            />
            <div
                v-if='allRequests.length'
                class='card mb-2'
            >
                <div class='list-group list-group-flush'>
                    <div
                        v-for='(r, i) in allRequests'
                        :key='i'
                        class='list-group-item d-flex gap-2 py-2'
                    >
                        <WaspGlyph
                            :name='isResolved(r) ? "resolved" : "request"'
                            :size='32'
                        />
                        <div
                            class='flex-grow-1'
                            style='min-width: 0'
                        >
                            <div
                                class='fw-bold'
                                :class='isResolved(r) ? "text-decoration-line-through" : ""'
                                v-text='r.need || r.notes || "Request"'
                            />
                            <div
                                v-if='r.need && r.notes'
                                class='small'
                                v-text='r.notes'
                            />
                            <div
                                class='small text-secondary'
                                v-text='requestTimes(r)'
                            />
                            <div
                                v-if='r.from'
                                class='small text-secondary'
                            >
                                For {{ r.from }}
                            </div>
                            <!-- Resolving goes to everyone, and ATAK cannot undo it, so it asks first -->
                            <div
                                v-if='confirming === r.uid && !isResolved(r)'
                                class='mt-2'
                            >
                                <div class='small mb-1'>
                                    Mark this request as resolved by you? It is sent to everyone who has this marker.
                                </div>
                                <div class='btn-list'>
                                    <button
                                        type='button'
                                        class='btn btn-primary'
                                        :disabled='!!saving'
                                        @click='resolve(r)'
                                    >
                                        {{ saving === r.uid ? "Resolving" : "Resolve" }}
                                    </button>
                                    <button
                                        type='button'
                                        class='btn'
                                        :disabled='!!saving'
                                        @click='confirming = undefined'
                                    >
                                        Cancel
                                    </button>
                                </div>
                            </div>
                        </div>
                        <div
                            v-if='!isResolved(r) && canResolve && r.uid && confirming !== r.uid'
                            class='flex-shrink-0 align-self-center'
                        >
                            <button
                                type='button'
                                class='btn'
                                :disabled='!!saving'
                                @click='ask(r)'
                            >
                                Resolve
                            </button>
                        </div>
                    </div>
                </div>
            </div>
        </template>

        <!-- Victims -->
        <template v-else>
            <div
                v-if='editable && wasp.counts'
                class='card card-body py-2 mb-2'
            >
                <div class='d-flex align-items-center gap-2'>
                    <WaspGlyph
                        name='victim'
                        state='POTENTIAL'
                        :size='32'
                    />
                    <div class='flex-grow-1'>
                        <div class='fw-bold'>
                            Potential
                        </div>
                        <div class='small text-secondary'>
                            People reported but not found one by one
                        </div>
                    </div>
                    <button
                        type='button'
                        class='btn'
                        aria-label='One potential victim less'
                        :disabled='potentialShown <= 0'
                        @click='stepPotential(-1)'
                    >
                        -
                    </button>
                    <span
                        class='fs-3 text-center'
                        style='min-width: 2rem'
                        v-text='potentialShown'
                    />
                    <button
                        type='button'
                        class='btn'
                        aria-label='One potential victim more'
                        @click='stepPotential(1)'
                    >
                        +
                    </button>
                </div>
                <!-- ATAK's Confirm: one of the potential victims has been found, and is described -->
                <button
                    type='button'
                    class='btn mt-2'
                    :disabled='potentialShown <= 0 || !!victimForm'
                    @click='openVictimForm("confirm")'
                >
                    Confirm a potential victim
                </button>
                <TablerInlineAlert
                    v-if='potentialError'
                    severity='danger'
                    title='Something went wrong'
                    :description='potentialError'
                />
            </div>
            <div
                v-if='editable && wasp.counts'
                class='d-flex flex-wrap gap-2 mb-2'
            >
                <button
                    type='button'
                    class='btn'
                    :disabled='!!victimForm'
                    @click='openVictimForm("add")'
                >
                    Add Victim <span class='text-secondary small ms-1'>Entire structure</span>
                </button>
                <button
                    type='button'
                    class='btn'
                    :disabled='!!victimForm || bulkOpen'
                    @click='openBulk'
                >
                    Bulk Add
                </button>
            </div>
            <WaspBulkAdd
                v-if='bulkOpen'
                :busy='victimBusy'
                :error='victimError'
                @submit='saveBulk'
                @cancel='bulkOpen = false'
            />
            <WaspVictimForm
                v-if='victimForm && victimForm.mode !== "edit"'
                :title='victimForm.mode === "confirm" ? "Confirm a potential victim" : "Add Victim"'
                :submit-label='victimForm.mode === "confirm" ? "Confirm" : "Add"'
                :busy='victimBusy'
                :error='victimError'
                @submit='saveVictim'
                @cancel='victimForm = undefined'
            />
            <div
                v-if='wasp.counts'
                class='card mb-2'
            >
                <div class='card-body py-2'>
                    <div class='row text-center g-2'>
                        <div
                            v-for='item in countItems'
                            :key='item.label'
                            class='col-6 col-md-3'
                        >
                            <div
                                class='fs-2 fw-bold'
                                :class='item.value ? "" : "text-secondary"'
                                v-text='item.value'
                            />
                            <div
                                class='small text-secondary'
                                v-text='item.label'
                            />
                        </div>
                    </div>
                </div>
            </div>
            <div
                v-if='!wasp.victims.length'
                class='text-center text-secondary py-3'
            >
                No victims are recorded one by one.
            </div>
            <div
                v-else
                class='card mb-2'
            >
                <div class='list-group list-group-flush'>
                    <div
                        v-for='(v, i) in wasp.victims'
                        :key='i'
                        class='list-group-item d-flex gap-2 py-2'
                    >
                        <WaspGlyph
                            name='victim'
                            :state='v.state'
                            :size='32'
                        />
                        <div style='min-width: 0'>
                            <div class='fw-bold'>
                                {{ v.callsign || victimState(v.state) || "Victim" }}
                                <span
                                    v-if='v.first || v.last'
                                    class='fw-normal'
                                >, {{ [v.first, v.last].filter(Boolean).join(" ") }}</span>
                            </div>
                            <div class='small text-secondary'>
                                {{ [victimState(v.state), ago(v.updated)].filter(Boolean).join(", ") }}
                            </div>
                            <div
                                class='small text-secondary'
                                v-text='details(v)'
                            />
                            <div
                                v-if='v.rescueLocation'
                                class='small'
                            >
                                Taken to {{ v.rescueLocation }}
                            </div>
                            <div
                                v-if='v.notes'
                                class='small'
                                v-text='v.notes'
                            />
                            <div
                                v-for='(r, j) in v.requests'
                                :key='j'
                                class='small d-flex align-items-center gap-1 mt-1'
                            >
                                <WaspGlyph
                                    :name='isResolved(r) ? "resolved" : "request"'
                                    :size='16'
                                />
                                <span v-text='r.need || r.notes || "Request"' />
                            </div>
                            <!-- The photos of this victim, which are the photos of the marker that carry its uid -->
                            <WaspPhotos
                                v-if='v.uid'
                                :id='id'
                                compact
                                :api='api'
                                :hashes='attachments ?? []'
                                :mission='mission'
                                :readonly='readonly'
                                :victim='v.uid'
                            >
                                <template #actions='{ pick, busy: photoBusy, canAdd }'>
                                    <!-- What can be done with the victim: words for the two that need them, icons for the rest -->
                                    <div
                                        v-if='editable'
                                        class='d-flex flex-wrap align-items-center gap-2 mt-2'
                                    >
                                        <button
                                            type='button'
                                            class='btn'
                                            @click='toggleStatus(v.uid)'
                                        >
                                            Update Status
                                        </button>
                                        <button
                                            type='button'
                                            class='btn'
                                            @click='startRequest(v.uid)'
                                        >
                                            Request
                                        </button>
                                        <div class='ms-auto d-flex align-items-center'>
                                            <TablerIconButton
                                                title='Edit victim'
                                                :disabled='!!victimForm'
                                                @click='openVictimForm("edit", v.uid)'
                                            >
                                                <IconPencil
                                                    :size='24'
                                                    stroke='1'
                                                />
                                            </TablerIconButton>
                                            <TablerIconButton
                                                v-if='canAdd'
                                                :title='photoBusy ? "Adding a photo" : "Add a photo of this victim"'
                                                :disabled='photoBusy'
                                                @click='pick'
                                            >
                                                <IconCamera
                                                    :size='24'
                                                    stroke='1'
                                                />
                                            </TablerIconButton>
                                            <TablerDelete
                                                :open='removeFor === v.uid'
                                                displaytype='icon'
                                                title='Delete victim'
                                                :size='24'
                                                @update:open='(open: boolean) => (removeFor = open ? v.uid : undefined)'
                                                @delete='remove(v.uid)'
                                            />
                                        </div>
                                    </div>
                                </template>
                            </WaspPhotos>
                            <template v-if='editable && v.uid'>
                                <TablerInlineAlert
                                    v-if='removeError && removeErrorFor === v.uid'
                                    severity='danger'
                                    title='Something went wrong'
                                    :description='removeError'
                                />
                                <WaspVictimForm
                                    v-if='victimForm?.mode === "edit" && victimForm.uid === v.uid'
                                    :title='`Victim Information: ${v.callsign ?? "Victim"}`'
                                    submit-label='Save'
                                    :initial='valuesOf(v)'
                                    :busy='victimBusy'
                                    :error='victimError'
                                    @submit='saveVictim'
                                    @cancel='victimForm = undefined'
                                />
                                <WaspRequestForm
                                    v-if='requesting === v.uid'
                                    class='mt-2'
                                    :title='`Create Request: ${v.callsign ?? "Victim"}`'
                                    :busy='requestBusy'
                                    :error='requestError'
                                    @submit='sendRequest($event, v.uid)'
                                    @cancel='requesting = undefined'
                                />
                                <WaspVictimStatus
                                    v-if='statusFor === v.uid'
                                    :victim='v'
                                    :inside='true'
                                    :busy='statusBusy'
                                    :error='statusError'
                                    @submit='updateStatus(v, true, $event)'
                                    @cancel='statusFor = undefined'
                                />
                            </template>
                        </div>
                    </div>
                </div>
            </div>
            <div
                v-if='editable && wasp.victims.length'
                class='small text-secondary mb-2'
            >
                A deleted victim is taken off this marker for everyone who reads it here. An ATAK device that already has the victim
                keeps it until it is removed there too.
            </div>
        </template>

        <div
            v-if='wasp.warnings.length'
            class='small text-warning'
        >
            {{ wasp.warnings.join(". ") }}
        </div>
    </div>
</template>

<script setup lang='ts'>
import { computed, onBeforeUnmount, ref, watch } from 'vue';
import { useRouter } from 'vue-router';
import { TablerDelete, TablerInlineAlert, TablerIconButton } from '@tak-ps/vue-tabler';
import type { PluginAPI } from '@tak-ps/cloudtak';
import WaspGlyph from './WaspGlyph.vue';
import WaspIcon from './WaspIcon.vue';
import WaspSearchX from './WaspSearchX.vue';
import WaspTabs from './WaspTabs.vue';
import type { WaspTab } from './WaspTabs.vue';
import { IconCamera, IconInfoCircle, IconPencil } from '@tabler/icons-vue';
import WaspVictimStatus from './WaspVictimStatus.vue';
import WaspVictimForm from './WaspVictimForm.vue';
import WaspBulkAdd from './WaspBulkAdd.vue';
import type { BulkCounts } from './WaspVictimCounts.vue';
import WaspEditForm from './WaspEditForm.vue';
import { OTHER_KINDS } from './other-kinds.ts';
import WaspRequestForm from './WaspRequestForm.vue';
import WaspFloors from './WaspFloors.vue';
import WaspPhotos from './WaspPhotos.vue';
import WaspEntryBox from './WaspEntryBox.vue';
import { levelName } from './floors.ts';
import { useFloorNaming } from './settings.ts';
import { ago, atakAgo, atakTime, damageOf, humanise, rescueState, typeLabel, victimState } from './labels.ts';
import { hostTime } from './hostTime.ts';
import { openRequests } from './filters.ts';
import { latestSearch, searchStatus } from './search.ts';
import { useNow } from './now.ts';
import { requestedSection } from './state.ts';
import type { Section, SyncState } from './state.ts';
import { canWrite, removeFeature } from './host.ts';
import { LIST_ROUTE } from './constants.ts';
import { addRequest, addVictims, BLANK_VICTIM, editObject, editVictim, enterSearch, exitSearch, removeVictim, resolveRequest, setPotentialVictims, updateVictimStatus } from './edit.ts';
import type { ObjectValues, VictimStatusChange, VictimValues } from './edit.ts';
import type { WaspObject, WaspRequest, WaspSearch, WaspVictim } from './schema.ts';

const props = defineProps<{
    api: PluginAPI;
    id: string;
    /** The object as the stored feature has it */
    report: WaspObject;
    /** [lng, lat] of the marker, to show it on the map */
    coordinates?: [number, number];
    /** Drawn inside the marker's own page, which has its own map actions */
    embedded?: boolean;
    /** The marker's picture, as the app names an icon */
    icon?: string;
    /** The hashes of the files the marker carries, and the Data Sync it is filed in */
    attachments?: string[];
    mission?: string;
    /** Whether the Data Sync has the marker */
    sync?: SyncState;
    /** Show the report without any way to change it, for a page that has no marker of it, such as the Event Board */
    readonly?: boolean;
    /** Resolves a request in the way that page can, instead of on the marker. It makes Resolve available even when the report is read only */
    resolver?: (requestUid: string) => Promise<void>;
}>();

const router = useRouter();

/** A marker the Data Sync does not have yet. The host retries it, and keeps the reason it gave */
const syncProblem = computed(() => {
    const sync = props.sync;
    if (!sync || sync.synced !== false) return undefined;
    if (sync.error) {
        return {
            severity: 'danger' as const,
            title: 'Not sent to the Data Sync',
            description: `${sync.error}${sync.attempts ? ` (${sync.attempts} attempts)` : ''}. Other devices do not see this marker.`,
        };
    }
    return { severity: 'warning' as const, title: 'Waiting to be sent to the Data Sync', description: 'Other devices do not see this marker yet.' };
});
/** The object after a change made here, until the stored copy has caught up with it */
const changed = ref<WaspObject | undefined>();
const wasp = computed(() => changed.value ?? props.report);
// The full time, in the time zone and on the clock of the settings of the app when it has them
const updatedTitle = computed(() => wasp.value.updated ? (hostTime(wasp.value.updated, 'full') ?? wasp.value.updated.toLocaleString()) : undefined);
watch(() => props.report, () => { changed.value = undefined; });
const now = useNow();
const editable = canWrite(props.api) && !props.readonly;
/** A request can be resolved on the marker, or by the page that gave a way to */
const canResolve = editable || !!props.resolver;
/** The request being resolved, and the ones resolved here, shown at once rather than when the stored copy catches up */
const saving = ref<string | undefined>();
const resolvedHere = ref<Record<string, { at: Date; by?: string }>>({});
const editError = ref('');
/** The request the user has tapped Resolve on and has not yet confirmed */
const confirming = ref<string | undefined>();

const searchRunning = computed(() => latestSearch(wasp.value)?.status === 'INCOMPLETE');
const busy = ref(false);
const ending = ref(false);
const endAs = ref<'COMPLETE' | 'PARTIAL'>('COMPLETE');
const searchError = ref('');

/** The victim whose status is being changed, by uid (`subject` for a victim object), and how that is going */
/** The request form that is open: `object`, or the uid of a victim */
const requesting = ref<string | undefined>();
const requestBusy = ref(false);
const requestError = ref('');

function startRequest(where: string | undefined) {
    requestError.value = '';
    requesting.value = where;
}

async function sendRequest(request: { need: string; notes: string }, victimUid?: string) {
    if (requestBusy.value) return;
    requestBusy.value = true;
    requestError.value = '';
    try {
        const result = await addRequest(props.api, props.id, request, victimUid);
        if (result) changed.value = result;
        requesting.value = undefined;
    } catch (err) {
        requestError.value = err instanceof Error ? err.message : String(err);
    } finally {
        requestBusy.value = false;
    }
}

/**
 * The potential count someone entered, apart from the victims marked potential one by one. Each tap changes what is shown
 * at once, and a pause after the last tap sends the number, so five taps are one change and not five
 */
const potentialDraft = ref<number | undefined>();
const potentialError = ref('');
let potentialTimer: ReturnType<typeof setTimeout> | undefined;
const potentialStored = computed(() => {
    const c = wasp.value.counts;
    return c ? c.potentialVictims - wasp.value.victims.filter((v) => v.state === 'POTENTIAL').length : 0;
});
const potentialShown = computed(() => potentialDraft.value ?? potentialStored.value);

function stepPotential(by: number) {
    potentialError.value = '';
    potentialDraft.value = Math.max(0, potentialShown.value + by);
    if (potentialTimer) clearTimeout(potentialTimer);
    potentialTimer = setTimeout(sendPotential, 700);
}

async function sendPotential() {
    potentialTimer = undefined;
    const count = potentialDraft.value;
    if (count === undefined) return;
    try {
        const result = await setPotentialVictims(props.api, props.id, count);
        if (result) changed.value = result;
        // Another tap while this was going out keeps its own number
        if (potentialDraft.value === count) potentialDraft.value = undefined;
    } catch (err) {
        potentialError.value = err instanceof Error ? err.message : String(err);
        potentialDraft.value = undefined;
    }
}

onBeforeUnmount(() => {
    // A change that is still waiting to be sent is sent, not lost
    if (potentialTimer) {
        clearTimeout(potentialTimer);
        void sendPotential();
    }
});

/** A victim's record as the form takes it. What nobody entered is Unknown */
function valuesOf(v: WaspVictim): VictimValues {
    const known = <T extends string>(value: string | undefined, options: readonly T[]): T => (options.includes(value as T) ? (value as T) : options[0]);
    return {
        state: known(v.state, ['CONFIRMED', 'POTENTIAL', 'RESCUED', 'FATAL_POTENTIAL', 'FATAL_CONFIRMED', 'FATAL_REMOVED'] as const),
        movement: known(v.movement, ['UNKNOWN', 'AMBULATORY', 'NON_AMBULATORY'] as const),
        age: known(v.age, ['UNKNOWN', 'ADULT', 'CHILD'] as const),
        sex: known(v.sex, ['UNKNOWN', 'MALE', 'FEMALE'] as const),
        triage: known(v.triage, ['UNKNOWN', 'IMMEDIATE', 'DELAYED', 'MINIMAL', 'EXPECTANT'] as const),
        notes: v.notes ?? '',
    };
}
/** The victim form that is open: confirming a potential victim, adding one, or editing one by uid (`subject` for a victim object) */
const victimForm = ref<{ mode: 'confirm' | 'add' | 'edit'; uid?: string } | undefined>();
const bulkOpen = ref(false);
const victimBusy = ref(false);
const victimError = ref('');
async function openVictimForm(mode: 'confirm' | 'add' | 'edit', uid?: string) {
    victimError.value = '';
    bulkOpen.value = false;
    // A potential count that is still waiting to be sent goes first, so Confirm takes one off the right number
    if (mode === 'confirm' && potentialTimer) {
        clearTimeout(potentialTimer);
        await sendPotential();
    }
    victimForm.value = { mode, uid };
}
function openBulk() {
    victimError.value = '';
    victimForm.value = undefined;
    bulkOpen.value = true;
}
async function saveVictim(values: VictimValues) {
    const form = victimForm.value;
    if (!form || victimBusy.value) return;
    victimBusy.value = true;
    victimError.value = '';
    try {
        const result = form.mode === 'edit'
            ? await editVictim(props.api, props.id, form.uid === 'subject' ? undefined : form.uid, values)
            : await addVictims(props.api, props.id, [values], form.mode === 'confirm' ? -1 : 0);
        if (result) changed.value = result;
        victimForm.value = undefined;
    } catch (err) {
        victimError.value = err instanceof Error ? err.message : String(err);
    } finally {
        victimBusy.value = false;
    }
}
/** The victim whose Delete was tapped and has not been confirmed, and the one being removed */
/** The victim whose trash can was tapped, which the app's confirmation is open for, and the one being removed */
const removeFor = ref<string | undefined>();
const removing = ref<string | undefined>();
const removeError = ref('');
const removeErrorFor = ref<string | undefined>();
async function remove(uid: string) {
    if (removing.value) return;
    removing.value = uid;
    removeError.value = '';
    try {
        const result = await removeVictim(props.api, props.id, uid);
        if (result) changed.value = result;
    } catch (err) {
        removeError.value = err instanceof Error ? err.message : String(err);
        removeErrorFor.value = uid;
    } finally {
        removing.value = undefined;
        // The confirmation closes. A victim that went has taken its row with it
        removeFor.value = undefined;
    }
}
async function saveBulk(counts: BulkCounts) {
    if (victimBusy.value) return;
    victimBusy.value = true;
    victimError.value = '';
    try {
        const make = (state: VictimValues['state'], n: number): VictimValues[] => Array.from({ length: n }, () => ({ ...BLANK_VICTIM, state }));
        const victims = [
            ...make('CONFIRMED', counts.confirmed),
            ...make('FATAL_POTENTIAL', counts.fatalPotential),
            ...make('FATAL_CONFIRMED', counts.fatalConfirmed),
        ];
        const result = await addVictims(props.api, props.id, victims, counts.potential);
        if (result) changed.value = result;
        bulkOpen.value = false;
    } catch (err) {
        victimError.value = err instanceof Error ? err.message : String(err);
    } finally {
        victimBusy.value = false;
    }
}
const naming = useFloorNaming();
/** The wall of the best entry when it is one of the four the box draws */
const entryWall = computed(() => (['A', 'B', 'C', 'D'].includes(wasp.value.entry?.wall ?? '') ? wasp.value.entry?.wall : undefined));

/** Deleting the object, after asking */
const deleteOpen = ref(false);
const deleting = ref(false);
const deleteError = ref('');
async function deleteObject() {
    if (deleting.value) return;
    deleting.value = true;
    deleteError.value = '';
    try {
        await removeFeature(props.api, props.id);
        // The page of a marker that is gone has nothing to show. The plugin's own page goes back to its list
        await router.push(props.embedded ? '/' : { name: LIST_ROUTE });
    } catch (err) {
        deleteError.value = err instanceof Error ? err.message : String(err);
        deleting.value = false;
        deleteOpen.value = false;
    }
}
const editing = ref(false);
const editBusy = ref(false);
const editFormError = ref('');

function startEdit() {
    editFormError.value = '';
    editing.value = true;
}

async function saveEdit(values: ObjectValues) {
    if (editBusy.value) return;
    editBusy.value = true;
    editFormError.value = '';
    try {
        const result = await editObject(props.api, props.id, values);
        if (result) changed.value = result;
        editing.value = false;
    } catch (err) {
        editFormError.value = err instanceof Error ? err.message : String(err);
    } finally {
        editBusy.value = false;
    }
}

const statusFor = ref<string | undefined>();
const statusBusy = ref(false);
const statusError = ref('');

function toggleStatus(key: string | undefined) {
    statusError.value = '';
    statusFor.value = statusFor.value === key ? undefined : key;
}

async function updateStatus(victim: WaspVictim, inside: boolean, change: VictimStatusChange) {
    if (statusBusy.value) return;
    statusBusy.value = true;
    statusError.value = '';
    try {
        const result = await updateVictimStatus(props.api, props.id, inside ? victim.uid : undefined, change);
        if (result) changed.value = result;
        statusFor.value = undefined;
    } catch (err) {
        statusError.value = err instanceof Error ? err.message : String(err);
    } finally {
        statusBusy.value = false;
    }
}

async function searchEdit(run: () => Promise<WaspObject | undefined>) {
    if (busy.value) return;
    busy.value = true;
    searchError.value = '';
    try {
        const result = await run();
        if (result) changed.value = result;
        ending.value = false;
    } catch (err) {
        searchError.value = err instanceof Error ? err.message : String(err);
    } finally {
        busy.value = false;
    }
}

const enter = () => searchEdit(() => enterSearch(props.api, props.id));
const exit = () => searchEdit(() => exitSearch(props.api, props.id, endAs.value));
const section = ref<Section>('info');

const kind = computed(() => typeLabel(wasp.value));

/**
 * Only these can record hazards, so a victim or a shelter has no hazard icon, and neither has an other marker whose type has no
 * hazards in ATAK, such as a fire hydrant. Hazards already on a marker stay visible
 */
const hasHazardField = computed(() => {
    const w = wasp.value;
    if (w.kind === 'other') return !!OTHER_KINDS[w.fields.yamlCotType ?? '']?.hazard || !!w.hazards;
    return ['structure', 'vehicle', 'hazard'].includes(w.kind);
});

/** What the hazard icon says: the hazards typed into the object, or for a hazard marker its own type */
const hazardText = computed(() => {
    if (wasp.value.hazards) return wasp.value.hazards;
    return wasp.value.kind === 'hazard' ? humanise(entered(wasp.value.fields.hazardType)) || 'Hazard' : '';
});
const status = computed(() => searchStatus(wasp.value, now.value));

/** A request on the object, or on a victim in it, with the victim named so it can be told apart */
type ListedRequest = WaspRequest & { from?: string };
const allRequests = computed<ListedRequest[]>(() => [
    ...wasp.value.requests,
    ...wasp.value.victims.flatMap((v) => v.requests.map((r) => ({ ...r, from: v.callsign || humanise(v.state) || 'Victim' }))),
]);

/**
 * ATAK offers the Victims tab on a structure, a vehicle and a shelter, and on an `other` marker only when its type is one that
 * can hold victims (a casualty collection point, a bridge, an airstrip, but not a fire hydrant). A hazard and a victim have the
 * object and its requests only. Victims already on an object stay visible whatever its kind
 */
const holdsVictims = computed(() => {
    const w = wasp.value;
    if (w.victims.length > 0) return true;
    if (w.kind === 'structure' || w.kind === 'vehicle' || w.kind === 'shelter') return true;
    return w.kind === 'other' && !!OTHER_KINDS[w.fields.yamlCotType ?? '']?.victims;
});

const sections = computed(() => {
    const out: WaspTab[] = [
        { key: 'info', label: kind.value, icon: IconInfoCircle },
        { key: 'requests', label: 'Requests', glyph: 'request', count: openRequests(wasp.value) },
    ];
    // Only a structure is searched, and ATAK's search sits between its details and its requests
    if (wasp.value.kind === 'structure') out.splice(1, 0, { key: 'search', label: 'Search', glyph: 'search' });
    if (holdsVictims.value) out.push({ key: 'victims', label: 'Victims', glyph: 'victim', count: wasp.value.victims.length });
    return out;
});
// Something outside, like the radial menu, may ask for a part of this report, before it is open or while it is
watch(requestedSection, (asked) => {
    if (!asked || asked.id !== props.id) return;
    if (sections.value.some((s) => s.key === asked.section)) section.value = asked.section;
    requestedSection.value = undefined;
}, { immediate: true });

const countItems = computed(() => {
    const c = wasp.value.counts;
    if (!c) return [];
    return [
        { label: 'Confirmed victims', value: c.confirmedVictims },
        { label: 'Potential victims', value: c.potentialVictims },
        { label: 'Confirmed casualties', value: c.confirmedCasualties },
        { label: 'Potential casualties', value: c.potentialCasualties },
    ];
});

const LABELS: Record<string, string> = {
    type: 'Type',
    constructionType: 'Construction',
    vehicleType: 'Vehicle type',
    make: 'Make',
    model: 'Model',
    year: 'Year',
    license: 'Licence',
    characteristics: 'Characteristics',
    damage: 'Damage',
    hazardType: 'Hazard',
    healthState: 'Health',
    subtype: 'Subtype',
};

/** WASP writes UNKNOWN, EMPTY and NOT_SET for values nobody entered, which only adds noise */
const PLACEHOLDERS = new Set(['UNKNOWN', 'EMPTY', 'NOT_SET', 'null']);
const entered = (value: string | undefined): string | undefined => (value && !PLACEHOLDERS.has(value) ? value : undefined);

/** ATAK's one-line summary of a structure: `Residential single, 3 Floors - Wood` */
const summaryLine = computed(() => {
    const f = wasp.value.fields;
    if (wasp.value.kind !== 'structure') return typeLabel(wasp.value);
    const type = f.type === 'RESIDENTIAL_MULTI' ? 'Res-Multi' : f.type === 'RESIDENTIAL_SINGLE' ? 'Res-Single' : 'Not set';
    const up = wasp.value.floors.filter((x) => x.aboveGround).length;
    const down = wasp.value.floors.length - up;
    const floors = [up ? `${up} ${up === 1 ? 'Floor' : 'Floors'}` : '', down ? `${down} ${down === 1 ? 'Basement' : 'Basements'}` : ''].filter(Boolean).join(', ');
    const construction = entered(f.constructionType) ? humanise(f.constructionType) : '';
    return [type, [floors, construction].filter(Boolean).join(' - ')].filter(Boolean).join('\n');
});


/** The remaining values of the object, with enum values made readable. Never the person fields of a victim */
const facts = computed(() => {
    const out: { label: string; value: string }[] = [];
    for (const [key, value] of Object.entries(wasp.value.fields)) {
        // The structure's type and construction are in its summary
        if (key === 'damageLevel' || key === 'yamlCotType' || !entered(value)) continue;
        if (wasp.value.kind === 'structure' && (key === 'type' || key === 'constructionType')) continue;
        if (wasp.value.kind === 'hazard' && key === 'hazardType') continue;
        const known = key in LABELS;
        const isEnum = /^[A-Z0-9_]+$/.test(value);
        out.push({ label: LABELS[key] ?? humanise(key.replace(/([A-Z])/g, '_$1')), value: known && !isEnum ? value : humanise(value) });
    }
    return out;
});

function details(v: WaspVictim): string {
    const triage = entered(v.triage);
    return [
        triage && `Triage ${humanise(triage).toLowerCase()}`,
        entered(v.movement) && humanise(v.movement),
        entered(v.age) && humanise(v.age),
        entered(v.sex) && humanise(v.sex),
        entered(v.rescue) && rescueState(v.rescue),
    ].filter(Boolean).join(', ');
}

function isResolved(r: WaspRequest): boolean {
    return !!r.resolved || (!!r.uid && r.uid in resolvedHere.value);
}

function ask(r: WaspRequest) {
    editError.value = '';
    confirming.value = r.uid;
}

async function resolve(r: WaspRequest) {
    if (!r.uid || saving.value) return;
    saving.value = r.uid;
    editError.value = '';
    try {
        if (props.resolver) await props.resolver(r.uid);
        else await resolveRequest(props.api, props.id, r.uid);
        resolvedHere.value = { ...resolvedHere.value, [r.uid]: { at: new Date() } };
        confirming.value = undefined;
    } catch (err) {
        editError.value = err instanceof Error ? err.message : String(err);
    } finally {
        saving.value = undefined;
    }
}

function requestTimes(r: WaspRequest): string {
    return [
        r.requested && `Requested ${atakAgo(r.requested, now.value)}`,
        r.resolved && `resolved ${atakAgo(r.resolved, now.value)}${r.resolvedBy ? ` by ${r.resolvedBy}` : ''}`,
        !r.resolved && r.uid && resolvedHere.value[r.uid] && 'resolved just now',
    ].filter(Boolean).join(', ');
}

function searchTimes(s: WaspSearch): string {
    return [s.started && `Started ${atakTime(s.started)}`, s.ended && `ended ${atakTime(s.ended)}`].filter(Boolean).join(', ');
}

function show() {
    if (!props.coordinates) return;
    const map = props.api.map;
    map.flyTo({ center: props.coordinates, zoom: Math.max(map.getZoom(), 17) });
    // On a phone the menu covers the map
    if (window.matchMedia('(max-width: 768px)').matches) router.push('/');
}
</script>
