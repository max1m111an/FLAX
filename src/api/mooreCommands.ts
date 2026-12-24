import {
    AddStateMooreRequest,
    AddStateMooreResponse,
    AddTransitMooreRequest,
    AddTransitMooreResponse, CreateMooreRequest,
    CreateMooreResponse, DeleteMooreRequest,
    DeleteMooreResponse,
    MultiRunStrMooreRequest,
    MultiRunStrMooreResponse,
    RemoveStateMooreRequest,
    RemoveStateMooreResponse,
    RemoveTransitMooreRequest,
    RemoveTransitMooreResponse,
    RunStrMooreRequest,
    RunStrMooreResponse,
    UpdateStateMooreRequest,
    UpdateStateMooreResponse,
    UpdateTransitMooreRequest,
    UpdateTransitMooreResponse,
} from "@/types/api/moore.ts";
import { GenerateInputsRequest, GenerateInputsResponse } from "@/types/api/fa.ts";

export interface MooreCommands {
    "moore_create_new": { req: CreateMooreRequest; res: CreateMooreResponse };
    "moore_remove_automaton": { req: DeleteMooreRequest; res: DeleteMooreResponse };
    "moore_add_state": { req: AddStateMooreRequest; res: AddStateMooreResponse };
    "moore_update_state": { req: UpdateStateMooreRequest; res: UpdateStateMooreResponse };
    "moore_remove_state": { req: RemoveStateMooreRequest; res: RemoveStateMooreResponse };
    "moore_add_transition": { req: AddTransitMooreRequest; res: AddTransitMooreResponse };
    "moore_update_transition": { req: UpdateTransitMooreRequest; res: UpdateTransitMooreResponse };
    "moore_remove_transition": { req: RemoveTransitMooreRequest; res: RemoveTransitMooreResponse };
    "moore_run_str": { req: RunStrMooreRequest; res: RunStrMooreResponse };
    "moore_multi_run": { req: MultiRunStrMooreRequest; res: MultiRunStrMooreResponse };
    "moore_generate_inputs": { req: GenerateInputsRequest; res: GenerateInputsResponse };
}