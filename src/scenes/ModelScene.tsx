import ModelControlWidget from "@/widgets/Model/ModelControlWidget.tsx";
import ModelCanvasWidget from "@/widgets/Model/ModelCanvasWidget.tsx";
import ModelTestWidget from "@/widgets/Model/ModelTesting/ModelTestWidget.tsx";
import styles from "./ModelScene.module.scss";
import { useParams } from "react-router-dom";
import { CurrentTabContext, useTabs } from "@/context/TabsContext.tsx";

export default function ModelScene() {
    const { tabs } = useTabs();
    const { id } = useParams();
    const currentTab = tabs.find((tab) => String(tab.id) === id);
    if (!currentTab || currentTab.type === "SETTINGS") {
        return <div className={ styles.modelContainer }>Вкладка не найдена</div>;
    }
    return (
        <CurrentTabContext.Provider value={ currentTab }>
            <div className={ styles.modelContainer }>
                <ModelControlWidget />
                <ModelCanvasWidget key={ currentTab.id } automaton={ currentTab.automaton } />
                <div className={ currentTab.activePanel != "play" ? styles.hidden : undefined }>
                    <ModelTestWidget key={ currentTab.id } />
                </div>
            </div>
        </CurrentTabContext.Provider>
    );
}