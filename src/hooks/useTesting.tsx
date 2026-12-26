import { useEffect, useRef, useState } from "react";
import { useCurrentTab, useTabs } from "@/context/TabsContext.tsx";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { TraceHighlight } from "@/types/Tabs.ts";
import { RunStep, Trace } from "@/types/Testing.ts";
import { TransitionModel } from "@/types/Automaton.ts";
import { useSnackbar } from "@/context/SnackbarContext.tsx";
import { EPS } from "@/configs/CommonConst.ts";
import { compactTestInput, splitTestInput } from "@/utils/testTokens.ts";

/**
 * Находит все переходы на графе, соответствующие конкретному шагу трассы.
 */
const findMatchingTransitionIds = (
    transitions: TransitionModel[],
    step: RunStep,
): number[] =>
    transitions
        .filter((t) => {
            if (t.from !== step.from || t.to !== step.to) return false;
            const trigger = "input" in t ? t.input : t.symbol;
            return trigger === step.symbol;
        })
        .map((t) => t.id);


/**
 * Считает число не-eps шагов трассы, то есть число поглощённых цепочек.
 * @param trace Прогон автомата.
 * @returns Количество реальных шагов.
 */
const countRealSteps = (trace: { steps: RunStep[] }): number =>
    (trace.steps ?? []).filter((step) => step.symbol !== EPS).length;

/**
 * Берёт префикс шагов трассы по числу поглощённых цепочек.
 * В префикс включаются все шаги до `consumed`-й реальной цепочки вместе с
 * последующими eps-переходами. Если цепочек в трассе меньше, возвращаются все шаги.
 * @param steps Шаги трассы.
 * @param consumed Число поглощённых цепочек.
 * @returns Шаги, которые нужно показать на текущем шаге.
 */
const tracePrefix = (steps: RunStep[], consumed: number): RunStep[] => {
    let real = 0;
    let endIdx = -1;

    for (let i = 0; i < steps.length; i++) {
        if (steps[i].symbol !== EPS) {
            real++;
        }
        if (real <= consumed) {
            endIdx = i;
        }
        if (real === consumed) {
            let j = i + 1;
            while (j < steps.length && steps[j].symbol === EPS) {
                j++;
            }
            endIdx = j - 1;
            break;
        }
    }

    return endIdx >= 0 ? steps.slice(0, endIdx + 1) : [];
};

/**
 * Возвращает список уникальных веток для шага `consumed`.
 * Ветки с разной длиной цепочек показываются независимо: завершённые успешные
 * ветки остаются видимыми, активные ветки показываются своим префиксом.
 */
export const getVisibleTraces = (
    traces: Trace[],
    consumed: number,
): Trace[] => {
    if (traces.length === 0) return [];

    if (consumed <= 0) {
        const uniqueMap = new Map<string, Trace>();
        for (const trace of traces) {
            const key = (trace.steps ?? [])
                .map((s) => `${s.from}->${s.to}:${s.symbol}`)
                .join("|") + `|${trace.isFinal ? "F" : "N"}`;
            if (!uniqueMap.has(key)) {
                uniqueMap.set(key, trace);
            }
        }
        return Array.from(uniqueMap.values());
    }

    const activeOrDone: { trace: Trace; key: string }[] = [];
    const failed: { trace: Trace; key: string }[] = [];

    for (const trace of traces) {
        const steps = trace.steps ?? [];
        const realCount = countRealSteps(trace);
        const completed = consumed >= realCount;
        const prefix = tracePrefix(steps, consumed);
        const prefixKey = prefix.map((s) => `${s.from}->${s.to}:${s.symbol}`).join("|");
        const key = `${prefixKey}|${trace.isFinal ? "F" : "N"}|${realCount}`;

        if (!completed || trace.isFinal) {
            activeOrDone.push({ trace, key });
        } else {
            failed.push({ trace, key });
        }
    }

    const pool = activeOrDone.length > 0 ? activeOrDone : failed;
    const uniqueMap = new Map<string, Trace>();

    for (const item of pool) {
        if (!uniqueMap.has(item.key)) {
            uniqueMap.set(item.key, item.trace);
        }
    }

    return Array.from(uniqueMap.values());
};


/**
 * Рассчитывает подсветку состояний и переходов для `consumed` поглощённых цепочек.
 * Корректно обрабатывает eps-переходы (`EPS`) и ветки разной длины.
 */
const buildTraceHighlights = (
    activeTraces: { steps: RunStep[]; isFinal: boolean }[],
    consumed: number,
    transitions: TransitionModel[],
    initialStateId?: number,
    highlightInitial = false,
): { states: TraceHighlight[] | null; transitions: TraceHighlight[] | null } => {
    if (consumed <= 0) {
        const states: TraceHighlight[] | null = highlightInitial && activeTraces.length && initialStateId !== undefined
            ? [ { id: initialStateId, status: "success" } ]
            : null;
        return { states, transitions: null };
    }

    const stateMap = new Map<number, "success" | "error">();
    const transitionMap = new Map<number, "success" | "error">();

    for (const trace of activeTraces) {
        const steps = trace.steps ?? [];
        const realCount = countRealSteps(trace);
        const prefix = tracePrefix(steps, consumed);
        const activeStep = prefix[prefix.length - 1];
        const stateId = activeStep ? activeStep.to : initialStateId;
        const inProgress = consumed < realCount;
        const status: "success" | "error" =
            inProgress || trace.isFinal ? "success" : "error";

        if (stateId !== undefined && stateMap.get(stateId) !== "success") {
            stateMap.set(stateId, status);
        }

        if (activeStep) {
            for (const id of findMatchingTransitionIds(transitions, activeStep)) {
                if (transitionMap.get(id) !== "error") {
                    transitionMap.set(id, status);
                }
            }
        }
    }

    const toArray = (map: Map<number, "success" | "error">): TraceHighlight[] | null =>
        map.size > 0
            ? Array.from(map, ([ id, status ]) => ({ id, status }))
            : null;

    return {
        states: toArray(stateMap),
        transitions: toArray(transitionMap),
    };
};

/**
 * Хук управления пошаговым тестированием строки на активном автомате.
 */
export function useTesting () {
    const currentTab = useCurrentTab();
    const { updateTab } = useTabs();

    const { showSnackbar } = useSnackbar();
    const [ testLine, setTestLine ] = useState<string>("");
    const [ isPlay, setIsPlay ] = useState(false);
    const [ traces, setTraces ] = useState<Trace[]>([]);
    const [ currentIndex, setCurrentIndex ] = useState<number>(0);
    const initializedTabIdRef = useRef<number | null>(null);

    const stepCount = currentTab.type === "PDA" ? Math.max(0, (traces[0]?.pda?.path.length ?? 1) - 1) : currentTab.type === "TURING" ? traces[0]?.steps.length ?? 0 : traces.length > 0
        ? Math.max(splitTestInput(testLine).length, ...traces.map(countRealSteps))
        : splitTestInput(testLine).length;
    const service = modelServiceRegistry.getService(currentTab.type);

    const applyHighlights = (consumed: number, activeTraces: Trace[], clearPending = false) => {
        if (currentTab.type === "PDA") {
            const path = activeTraces[0]?.pda?.path ?? [];
            const config = path[Math.min(consumed, path.length - 1)];
            updateTab({
                ...currentTab,
                ...(clearPending && { pendingTestLine: null, pendingTraces: null }),
                selectedState: config ? [ { id: config.stateId, status: "success" } ] : null,
                selectedTransition: config?.transitionId != null ? [ { id: config.transitionId, status: "success" } ] : null,
                selectedNodeId: null,
            });
            return;
        }
        const initialId = currentTab.automaton.states.find((s) => s.isInitial)?.id;
        const { states, transitions } = buildTraceHighlights(
            activeTraces,
            consumed,
            currentTab.automaton.transitions,
            initialId,
            currentTab.type === "MOORE",
        );

        updateTab({
            ...currentTab,
            ...(clearPending && { pendingTestLine: null, pendingTraces: null }),
            selectedState: states,
            selectedTransition: transitions,
            selectedNodeId: null,
        });
    };

    useEffect(() => {
        if (initializedTabIdRef.current === currentTab.id) return;
        initializedTabIdRef.current = currentTab.id;

        if (currentTab.pendingTestLine != null && currentTab.pendingTraces && currentTab.pendingTraces.length > 0) {
            setTestLine(currentTab.pendingTestLine.split("\n")[0]);
            setTraces(currentTab.pendingTraces);
            setCurrentIndex(0);
            setIsPlay(true);
            applyHighlights(0, currentTab.pendingTraces, true);
        } else {
            setIsPlay(false);
            setCurrentIndex(0);
            setTraces([]);
            setTestLine(currentTab.testInput ? currentTab.testInput.split("\n")[0] : "");
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [ currentTab?.id ]);

    const handlePlay = async () => {
        if ((!testLine && currentTab.type !== "MOORE" && currentTab.type !== "TURING" && currentTab.type !== "PDA") || !service) return;

        try {
            const response = await service.runStr(currentTab.automaton.id, [ "TURING", "PDA" ].includes(currentTab.type) ? testLine : compactTestInput(testLine), { maxConfigs: currentTab.pdaMaxConfigs });
            const nextTraces = Array.isArray(response) ? response : [];
            setTraces(nextTraces);
            applyHighlights(0, nextTraces);
        } catch (error) {
            showSnackbar("error", typeof error === "object" && error !== null && "message" in error ? String(error.message) : String(error));
            setIsPlay(false);
            setTraces([]);
            applyHighlights(0, []);
            return;
        }
        setCurrentIndex(0);
        setIsPlay(true);
    };

    const handleStep = () => {
        if (currentIndex < stepCount) {
            const nextIndex = currentIndex + 1;
            setCurrentIndex(nextIndex);
            applyHighlights(nextIndex, traces);
        }
    };

    const handleStepBack = () => {
        if (currentIndex > 0) {
            const prevIndex = currentIndex - 1;
            setCurrentIndex(prevIndex);
            applyHighlights(prevIndex, traces);
        }
    };

    const handleFastForward = () => {
        setCurrentIndex(stepCount);
        applyHighlights(stepCount, traces);
    };

    const handleReset = () => {
        setIsPlay(false);
        setCurrentIndex(0);
        setTraces([]);
        updateTab({ ...currentTab, selectedState: null, selectedTransition: null, selectedNodeId: null });
    };
    const visibleTraces = new Set(getVisibleTraces(traces, currentIndex));

    return {
        testLine,
        setTestLine,
        isPlay,
        currentIndex,
        stepCount,
        branches: traces.flatMap((trace, index) => visibleTraces.has(trace) ? [ { trace, number: index + 1 } ] : []),
        currentTab,
        handlePlay,
        handleStep,
        handleStepBack,
        handleFastForward,
        handleReset,
    };
}
