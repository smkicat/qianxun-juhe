import { strict as assert } from "node:assert";
import { isHiddenBatchChild } from "../src/lib/canvas/canvas-project-domain";
import { isNodeHiddenByCollapsedFrame, nodesOutsideCollapsedGroups } from "../src/lib/canvas/canvas-frame";
import { getCanvasNodesBounds } from "../src/lib/canvas/canvas-viewport";
import { buildCanvasOutline, filterCanvasOutline } from "../src/lib/canvas/canvas-node-outline";
import { CanvasNodeType, type CanvasNodeData } from "../src/types/canvas";

// CPU-only comparison of visibility filtering and fit-to-content bounds.
// Each group has one owner and nine children. Half the groups are folded.
function createGraph(): CanvasNodeData[] {
    return Array.from({ length: 10000 }, (_, index) => {
        const group = Math.floor(index / 10);
        const root = index % 10 === 0;
        const frame = group % 2 === 0;
        const collapsed = group % 4 < 2;
        const parent = "item-" + group * 10;
        const node: CanvasNodeData = {
            id: "item-" + index,
            type: root && frame ? CanvasNodeType.Frame : CanvasNodeType.Image,
            title: "image " + index,
            position: { x: (index % 100) * 300, y: Math.floor(index / 100) * 250 },
            width: 240, height: 160,
        };
        if (root && frame) node.metadata = { frame: { collapsed, expandedWidth: 240, expandedHeight: 160 } };
        else if (root) node.metadata = { isBatchRoot: true, imageBatchExpanded: !collapsed };
        else if (frame) node.parentId = parent;
        else node.metadata = { batchRootId: parent };
        return node;
    });
}

const times = { previous: [] as number[], indexed: [] as number[], cached: [] as number[], outlineSearch: [] as number[] };
function measure<T>(label: keyof typeof times, work: () => T): T {
    const start = performance.now();
    const value = work();
    times[label].push(Number((performance.now() - start).toFixed(2)));
    return value;
}

for (let round = 0; round < 5; round++) {
    const nodes = createGraph();
    const fit = (label: "previous" | "indexed" | "cached") => measure(label, () => {
        const visible = label === "previous"
            ? nodes.filter((node) => !isHiddenBatchChild(node, nodes) && !isNodeHiddenByCollapsedFrame(node, nodes))
            : nodesOutsideCollapsedGroups(nodes);
        return { ids: visible.map((node) => node.id), bounds: getCanvasNodesBounds(visible) };
    });
    const baseline = round % 2 === 0 ? fit("previous") : null;
    const current = fit("indexed");
    const previous = baseline ?? fit("previous");
    assert.equal(previous.ids.length, 5500);
    assert.deepEqual(current, previous);
    assert.deepEqual(fit("cached"), previous);
    const found = measure("outlineSearch", () => filterCanvasOutline(buildCanvasOutline(nodes).rows, "image 9999", "image", null));
    assert.deepEqual([...found.matches], ["item-9999"]);
}
for (const [key, values] of Object.entries(times)) {
    console.log(key, values.join(", "), "median_ms", [...values].sort((a, b) => a - b)[2]);
}
