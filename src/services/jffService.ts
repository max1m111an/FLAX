import { markDirty } from "@/services/dirtyState.ts";
import { LoadJFFRequest, LoadJFFResponse, SaveJFFRequest } from "@/types/api/jff.ts";
import { jffAPI } from "@/api/jffAPI.ts";


export const jffService = {
    async loadJff(params: LoadJFFRequest): Promise<LoadJFFResponse> {
        return await jffAPI.loadJFF(params);
    },
    async saveJff (params: SaveJFFRequest): Promise<void> {
        await jffAPI.saveJFF(params);
        markDirty(params.automatonId, false);
    },
};