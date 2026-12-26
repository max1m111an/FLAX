import Stack from "@/assets/svg/ListVideo.svg?react";
import Processor from "@/assets/svg/Processor.svg?react";
import CircleDot from "@/assets/svg/CircleDot.svg?react";
import Mealy from "@/assets/svg/Mealy.svg?react";
import Moore from "@/assets/svg/Cat.svg?react";
import { Model } from "@/types/Automaton.ts";


export const models: Model[] = [
    {
        type: "PDA",
        title: "Магазинный автомат",
        icon: Stack,
        description: "Недетерминированный автомат с магазинной памятью",
    },
    {
        type: "FA",
        title: "Конечный автомат",
        icon: CircleDot,
        description: "Моделирование НКА, ДКА",
    },
    {
        type: "TURING",
        title: "Машина Тьюринга",
        icon: Processor,
        description: "Одноленточная машина с пошаговым просмотром ленты",
    },
    {
        type: "MEALY",
        title: "Автомат Мили",
        icon: Mealy,
        description: "Моделирование автомата-преобразователя с генерацией сигналов на переходах",
    },
    {
        type: "MOORE",
        title: "Автомат Мура",
        icon: Moore,
        description: "Моделирование автомата-преобразователя с генерацией сигналов в состояниях",
    },
    /*{
        type: "GRAMMAR",
        title: "КС-грамматика",
        icon: ArrowUp,
        description: "Работа с магазинными автоматами для КС-языков",
    },*/
];