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
                <div className={ styles.workspace }>
                    <div className={ styles.canvasViewport } key={ currentTab.id }>
                        <ModelCanvasWidget automaton={ currentTab.automaton } />
                    </div>
                    <div hidden={ currentTab.activePanel !== "play" }>
                        <ModelTestWidget key={ currentTab.id } />
                    </div>
                </div>
            </div>
        </CurrentTabContext.Provider>
    );
}
