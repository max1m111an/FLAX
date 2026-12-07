import { call } from "@/api/call.ts";
import { Project } from "@/services/projects.ts";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { AutomatonModel, StateModel, TransitionModel } from "@/types/Automaton.ts";
import { markDirty } from "@/services/dirtyState.ts";

/** Восстанавливает граф в редакторе и сопоставляет сохранённые идентификаторы с новыми. */
export async function restoreProject(project: Project): Promise<AutomatonModel> {
    const snapshot = project.model_data;
    if (snapshot.automatonType !== project.automaton_type) throw new Error("Тип проекта не совпадает с типом модели");
    const service = modelServiceRegistry.getService(snapshot.automatonType);
    const created: AutomatonModel = await service.createAutomaton(project.name);
    const automatonId = created.id;
    const ids = new Map<number, number>();
    const states: StateModel[] = [];
    const transitions: TransitionModel[] = [];
    function endpoints(edge: TransitionModel) {
        const from = ids.get(edge.from);
        const to = ids.get(edge.to);
        if (from === undefined || to === undefined) throw new Error("Переход ссылается на отсутствующее состояние");
        return { automatonId, from, to };
    }
    try {
        for (const state of created.states) await service.removeState(automatonId, state.id);
        for (const state of snapshot.states) {
            const restored = await service.addState(automatonId, { ...state, type: snapshot.automatonType });
            ids.set(state.id, restored.id);
            states.push(restored);
        }
        if (snapshot.automatonType === "FA") {
            for (const edge of snapshot.transitions) {
                transitions.push(...await call("fa_add_transition", { ...endpoints(edge), symbols: [ edge.symbol ] }));
            }
        } else {
            for (const edge of snapshot.transitions) {
                transitions.push(...await call("mealy_add_transition", { ...endpoints(edge), input: edge.symbol, output: edge.output }));
            }
        }
        return { ...created, states, transitions } as AutomatonModel;
    } catch (error) {
        await service.deleteAutomaton(automatonId);
        throw error;
    } finally {
        markDirty(automatonId, false);
    }
}
