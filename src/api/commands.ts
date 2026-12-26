import type { PdaCommands } from "@/types/api/pda.ts";
import { MooreCommands } from "@/api/mooreCommands.ts";
import type { TuringCommands } from "@/types/api/turing.ts";
import { FaCommands } from "@/api/faCommands.ts";
import { MealyCommands } from "@/api/mealyCommands.ts";
import { LoadJFFRequest, LoadJFFResponse, SaveJFFRequest, SaveJFFResponse } from "@/types/api/jff.ts";

export interface ApiCommands extends PdaCommands, FaCommands, MealyCommands, MooreCommands, TuringCommands {
    load_file: { req: LoadJFFRequest; res: LoadJFFResponse };
    save_file: { req: SaveJFFRequest; res: SaveJFFResponse };
}