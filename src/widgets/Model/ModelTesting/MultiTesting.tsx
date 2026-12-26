import Play from "@/assets/svg/Play.svg?react";
import ListVideo from "@/assets/svg/ListVideo.svg?react";
import FileDown from "@/assets/svg/FileDown.svg?react";
import Uploud from "@/assets/svg/Uploud.svg?react";
import { Button } from "@/components/ui/Button/Button.tsx";
import { TextArea, Textfield } from "@/components/ui/Textfield/Textfield.tsx";
import { Typography } from "@/components/ui/Typography/Typography.tsx";
import styles from "./ModelTestWidget.module.scss";
import { useCurrentTab, useTabs } from "@/context/TabsContext.tsx";
import Steps from "@/assets/svg/Steps.svg?react";
import clsx from "clsx";
import React, { useState } from "react";
import Reset from "@/assets/svg/Reset.svg?react";
import { open, save } from "@tauri-apps/plugin-dialog";
import { writeTextFile, readTextFile } from "@tauri-apps/plugin-fs";
import { modelServiceRegistry } from "@/services/ModelServiceRegistry.ts";
import { LineTest } from "@/types/Testing.ts";
import { TABLE_CONFIGS } from "@/widgets/Model/ModelTesting/multiTestingConfig.tsx";
import { compactTestInput } from "@/utils/testTokens.ts";
import { useSnackbar } from "@/context/SnackbarContext.tsx";

export default function MultiTesting() {
    const { showSnackbar } = useSnackbar();
    const currentTab = useCurrentTab();
    const { updateTab } = useTabs();
    const [ isPlay, setIsPlay ] = useState(false);
    const [ traces, setTraces ] = useState<LineTest[]>([]);
    const [ isLoading, setIsLoading ] = useState<boolean>(false);

    const setTestInput = (value: string) => {
        updateTab({ ...currentTab, testInput: value });
    };

    const testLine = currentTab.testInput ?? "";
    const service = modelServiceRegistry.getService(currentTab.type);
    const tableConfig = TABLE_CONFIGS[currentTab.type] || TABLE_CONFIGS.FA;

    const handleOpenStep = async (line: string) => {
        try {
            const response = await service.runStr(currentTab.id, [ "TURING", "PDA" ].includes(currentTab.type) ? line : compactTestInput(line), { maxConfigs: currentTab.pdaMaxConfigs });
            updateTab({
                ...currentTab,
                testMode: "solo",
                pendingTestLine: line,
                pendingTraces: response,
            });
        } catch (error) {
            showSnackbar("error", typeof error === "object" && error !== null && "message" in error ? String(error.message) : String(error));
        }
    };

    const handleMultiRun = async () => {
        setIsLoading(true);
        try {
            const lines = testLine?.split(/\r?\n/) || [];
            const response = await service.runMultipleStr(
                currentTab.id,
                [ "TURING", "PDA" ].includes(currentTab.type) ? lines : lines.map(compactTestInput),
                { maxConfigs: currentTab.pdaMaxConfigs },
            );
            setTraces(response.map((trace: LineTest, index: number) => ({
                ...trace,
                line: lines[index] ?? trace.line,
            })));
            setIsPlay(true);
        } catch (error) {
            showSnackbar("error", typeof error === "object" && error !== null && "message" in error ? String(error.message) : String(error));
        }
        setIsLoading(false);
    };

    const handleReset = () => setIsPlay(false);

    const handleGenerate = async () => {
        try {
            const response = await service.generateTestInputs(currentTab.id);
            setTestInput(response.join("\n"));
        } catch (error) {
            showSnackbar("error", typeof error === "object" && error !== null && "message" in error ? String(error.message) : String(error));
        }
    };

    const handleExport = async () => {
        try {
            const filePath = await save({
                title: "Экспорт тестовых строк",
                defaultPath: "test_inputs.txt",
                filters: [ { name: "Текстовые файлы", extensions: [ "txt" ] } ],
            });

            if (!filePath || typeof filePath !== "string") return;

            await writeTextFile(filePath, testLine || "");
        } catch (error) {
            console.error("Ошибка при экспорте:", error);
        }
    };

    const handleImport = async () => {
        try {
            const filePath = await open({
                multiple: false,
                directory: false,
                title: "Импорт тестовых строк",
                filters: [ { name: "Текстовые файлы", extensions: [ "txt" ] } ],
            });

            if (!filePath || typeof filePath !== "string") return;

            const content = await readTextFile(filePath);
            setTestInput(content);
        } catch (error) {
            console.error("Ошибка при импорте:", error);
        }
    };

    return (
        <div className={ styles.multiLayout }>
            <div className={ styles.multiInput }>
                <Typography variant="pretitle" id="multi-input-label">Входные строки</Typography>
                <TextArea
                    aria-labelledby="multi-input-label"
                    rows={ 4 }
                    value={ testLine }
                    disabled={ isPlay }
                    onChange={ (e: React.ChangeEvent<HTMLTextAreaElement>) => setTestInput(e.target.value) }
                />
            </div>
            <div className={ styles.multiOutput }>
                <div className={ styles.traceControls }>
                    { currentTab.type === "PDA" && <label>Лимит конфигураций
                        <Textfield type="number" min={ 1 } max={ 10000 } step={ 1 } disabled={ isPlay || isLoading }
                            value={ currentTab.pdaMaxConfigs ?? 10000 }
                            onChange={ (e) => updateTab({ ...currentTab, pdaMaxConfigs: Number(e.target.value) }) } />
                    </label> }
                    {isPlay ? (
                        <Button variant="control" onClick={ handleReset }>
                            <Reset /> Сброс
                        </Button>
                    ) : (
                        <>
                            <Button variant="main" onClick={ handleMultiRun }>
                                <Play /> Запустить все
                            </Button>
                            <Button variant="control" onClick={ handleExport }>
                                <FileDown /> Экспорт
                            </Button>
                            <Button variant="control" onClick={ handleImport }>
                                <Uploud /> Импорт
                            </Button>
                            <Button variant="control" onClick={ handleGenerate }>
                                <ListVideo /> Сгенерировать
                            </Button>
                        </>
                    )}
                </div>
                { isLoading && <Typography variant="label">Прогоняем...</Typography> }
                { isPlay && (
                    <div className={ styles.multiResults }>
                        <table className={ styles.multiTable }>
                            <thead className={ styles.tableHead }>
                                <tr>
                                    <th className={ styles.tableHeaderCell }>Строка</th>
                                    <th className={ styles.tableHeaderCell }>{tableConfig.header}</th>
                                    <th className={ clsx(styles.tableHeaderCell, styles.stepHeaderCell) }><Steps /></th>
                                </tr>
                            </thead>
                            <tbody className={ styles.tableBody }>
                                {traces.map((trace, idx) => (
                                    <tr key={ idx } className={ clsx(styles.tableRow, tableConfig.getRowClass(trace)) }>
                                        <td className={ styles.tableCell }>
                                            {tableConfig.renderInputCell(trace)}
                                        </td>
                                        {tableConfig.renderResultCell(trace)}
                                        <td className={ styles.stepCell }>
                                            <button className={ styles.openSoloBtn } onClick={ () => handleOpenStep(trace.line) }>
                                                <Steps />
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
