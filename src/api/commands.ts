import { MooreCommands } from "@/api/mooreCommands.ts";
import { FaCommands } from "@/api/faCommands.ts";
import { MealyCommands } from "@/api/mealyCommands.ts";
import { LoadJFFRequest, LoadJFFResponse, SaveJFFRequest, SaveJFFResponse } from "@/types/api/jff.ts";

export interface ApiCommands extends FaCommands, MealyCommands, MooreCommands {
    load_file: { req: LoadJFFRequest; res: LoadJFFResponse };
    save_file: { req: SaveJFFRequest; res: SaveJFFResponse };
}