import AssistantMarkdown from '@/Components/FleetAssistant/AssistantMarkdown';
import { A2UI_CATALOG_TYPES, renderA2uiNode } from '@/Components/FleetAssistant/a2ui/A2uiCatalog';
import { A2uiProcessor } from '@/Components/FleetAssistant/a2ui/A2uiProcessor';
import { useMemo } from 'react';

export default function A2uiSurface({
    envelope,
    fallbackText = '',
    isAdminOrManager = false,
    onNavigate,
    onPrompt,
}) {
    const { processor, surface } = useMemo(() => {
        if (!envelope || typeof envelope !== 'object' || !envelope.createSurface) {
            return { processor: null, surface: null };
        }

        const proc = new A2uiProcessor(A2UI_CATALOG_TYPES);
        proc.processMessage({ createSurface: envelope.createSurface });

        if (envelope.updateComponents) {
            proc.processMessage({ updateComponents: envelope.updateComponents });
        }
        if (envelope.updateDataModel) {
            proc.processMessage({ updateDataModel: envelope.updateDataModel });
        }

        const surf = proc.getSurface(envelope.createSurface.surfaceId);
        return { processor: proc, surface: surf };
    }, [envelope]);

    if (!surface || !surface.root || !surface.nodes.has(surface.root)) {
        return <AssistantMarkdown content={fallbackText} onNavigate={onNavigate} />;
    }

    return (
        <div data-a2ui-surface={surface.surfaceId} data-a2ui-catalog={surface.catalogId}>
            {renderA2uiNode({
                nodeId: surface.root,
                surface,
                processor,
                visited: new Set(),
                isAdminOrManager,
                onNavigate,
                onPrompt,
            })}
        </div>
    );
}
