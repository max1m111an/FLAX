import { pdaService } from "@/services/pdaService.ts";
import { IAutomatonService } from "./IAutomatonService";
import { faService } from "./faService";
import { AutomatonType } from "@/types/Payloads.ts";
import { mooreService } from "./mooreService";
import { turingService } from "@/services/turingService.ts";
import { mealyService } from "@/services/mealyService.ts";

export type AnyAutomatonService = IAutomatonService<any, any, any, any, any>;

const services: Partial<Record<AutomatonType, AnyAutomatonService>> = {
    PDA: pdaService,
    TURING: turingService,
    "FA": faService,
    "MEALY": mealyService,
    "MOORE": mooreService,
};

const isSupportedType = (type: string): type is AutomatonType => {
    return type === "PDA" || type === "FA" || type === "MEALY" || type === "MOORE" || type === "TURING";
};

export const modelServiceRegistry = {
    getService(type: string): AnyAutomatonService {
        const normalizedType = type.toUpperCase();

        if (!isSupportedType(normalizedType) || !services[normalizedType]) {
            throw new Error(`[ModelServiceRegistry] Сервис для типа автомата "${type}" не найден или не поддерживается.`);
        }

        return services[normalizedType]!;
    },
};