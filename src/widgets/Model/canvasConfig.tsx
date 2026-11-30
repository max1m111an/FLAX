export interface TableConfig {
    separator: string;
}

export const TABLE_CONFIGS: Record<string, TableConfig> = {
    FA: {
        separator: " ",
    },
    MEALY: {
        separator: ", ",
    },
};