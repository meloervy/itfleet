/**
 * A2UI v1.0 Adjacency-List & Data Model Processor for ITFleet Fleet Assistant.
 * Supports createSurface, updateComponents, updateDataModel, deleteSurface, and @path bindings.
 */
export class A2uiProcessor {
    constructor(allowedCatalog = null) {
        this.allowedCatalog = allowedCatalog;
        this.surfaces = new Map();
    }

    processMessage(message) {
        if (!message || typeof message !== 'object') {
            return;
        }

        if (message.createSurface) {
            const { surfaceId, catalogId = 'itfleet.itam.v1', root = null, components = [] } = message.createSurface;
            if (!surfaceId) return;

            const nodes = new Map();
            this.#upsertComponents(nodes, components);

            this.surfaces.set(surfaceId, {
                surfaceId,
                catalogId,
                root,
                nodes,
                dataModel: {},
            });
        }

        if (message.updateComponents) {
            const { surfaceId, components = [], root } = message.updateComponents;
            const surface = this.surfaces.get(surfaceId);
            if (surface) {
                this.#upsertComponents(surface.nodes, components);
                if (root) {
                    surface.root = root;
                }
            }
        }

        if (message.updateDataModel) {
            const { surfaceId, data = {}, path } = message.updateDataModel;
            const surface = this.surfaces.get(surfaceId);
            if (surface && data && typeof data === 'object') {
                if (path && typeof path === 'string') {
                    this.#setAtPath(surface.dataModel, path, data);
                } else {
                    surface.dataModel = { ...surface.dataModel, ...data };
                }
            }
        }

        if (message.deleteSurface?.surfaceId) {
            this.surfaces.delete(message.deleteSurface.surfaceId);
        }
    }

    getSurface(surfaceId) {
        return this.surfaces.get(surfaceId) || null;
    }

    resolveValue(value, dataModel) {
        if (value && typeof value === 'object' && !Array.isArray(value) && typeof value['@path'] === 'string') {
            return this.#getAtPath(dataModel, value['@path']);
        }
        return value;
    }

    #upsertComponents(nodes, components) {
        if (!Array.isArray(components)) return;

        for (const comp of components) {
            if (!comp || typeof comp !== 'object' || !comp.id || !comp.component) {
                continue;
            }
            if (this.allowedCatalog && !this.allowedCatalog.has(comp.component)) {
                continue;
            }
            nodes.set(comp.id, comp);
        }
    }

    #getAtPath(obj, pointer) {
        const segments = String(pointer)
            .split('/')
            .filter(Boolean);
        let current = obj;
        for (const key of segments) {
            if (current === null || current === undefined || typeof current !== 'object') {
                return undefined;
            }
            current = current[key];
        }
        return current;
    }

    #setAtPath(obj, pointer, value) {
        const segments = String(pointer)
            .split('/')
            .filter(Boolean);
        if (segments.length === 0) return;

        let target = obj;
        for (let i = 0; i < segments.length - 1; i++) {
            const seg = segments[i];
            if (!target[seg] || typeof target[seg] !== 'object') {
                target[seg] = {};
            }
            target = target[seg];
        }
        target[segments[segments.length - 1]] = value;
    }
}
