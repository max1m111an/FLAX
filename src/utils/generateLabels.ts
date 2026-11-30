import { StateModel } from "@/types/Automaton.ts";


/*
* Метод, который возвращает уникальный номер состояния с префиксом q*/
export function getNextStateLabel(states: StateModel[]) {
    const existingLabels = new Set(states.map((state) => state.label));
    let index = 0;

    while (existingLabels.has(`q${index}`)) {
        index++;
    }

    return `q${index}`;
}