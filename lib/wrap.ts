import { defineComponent } from 'vue';
import type { Component, VNode } from 'vue';
/**
 * A component for the app to draw, with the plugin's own parts inside. The app gives it one object under `prop` (the Event of
 * a tab or of a row on a card), and `render` draws the plugin's component from it
 */
export function wrap<T>(name: string, prop: string, render: (value: T) => VNode): Component {
    return defineComponent({
        name,
        props: {
            [prop]: { type: Object, required: true },
            refresh: { type: Function, required: false, default: undefined },
        },
        setup: (props) => () => render((props as Record<string, unknown>)[prop] as T),
    });
}
